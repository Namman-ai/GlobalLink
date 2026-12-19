/**
 * GL-53 / T09 – Unit test công thức học phí, công nợ và quy tắc trạng thái lớp.
 *
 * Phạm vi:
 *  1. Công thức số phải thu (SRS mục 2.5.2, BR09, BR10) – đối chiếu với cài đặt tham chiếu
 *     BigInt mô phỏng `ROUND(numeric, 0)` của PostgreSQL trên lưới giá trị & dữ liệu ngẫu nhiên có seed.
 *  2. Công thức số còn nợ (SRS mục 2.5.2, BR11) – nhất quán giữa service, luồng lập phiếu thu,
 *     trạng thái thanh toán và tổng hợp theo học viên.
 *  3. Quy tắc trạng thái lớp (SRS mục 2.5.1, BR04, BR05, UC05) – ma trận đầy đủ 5×5, đồ thị
 *     trạng thái hữu hạn, và đồng bộ với trigger `enforce_class_status` của CSDL.
 *  4. Đồng bộ công thức TypeScript ↔ SQL (ràng buộc `enrollments_amount_due_formula`,
 *     RPC `create_enrollment`, RPC `create_payment`, view `enrollment_balances`).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  aggregateStudentBalances,
  computeBalanceSummary,
  computeDiscountAmount,
  deriveBalancePaymentStatus,
  matchesBalanceStatusFilter,
  type BalanceEnrollmentItem,
} from '@/services/balances.service';
import {
  ALL_CLASS_STATUSES,
  ALLOWED_CLASS_STATUS_TRANSITIONS,
  CLASS_STATUS_LABELS,
  canTransitionClassStatus,
  getAllowedNextClassStatuses,
  validateClassStatusTransition,
} from '@/services/classes.service';
import {
  EnrollmentServiceError,
  calculateAmountDue,
  normalizeDiscountPercent,
  validateCreateEnrollmentPayload,
} from '@/services/enrollments.service';
import {
  PaymentServiceError,
  calculateRemainingBalance,
  validateCreatePaymentPayload,
} from '@/services/payments.service';
import {
  calculateFeePreview,
  evaluateEnrollmentEligibility,
} from '@/components/enrollments/enrollment-flow';
import {
  evaluatePaymentDraft,
  getEnrollmentPaymentStatus,
} from '@/components/payments/payment-flow';
import type { ClassStatus } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');

const TEACHER_ID = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const STUDENT_ID = '11111111-2222-4333-8444-555555555555';
const CLASS_ID = '66666666-7777-4888-9999-000000000000';
const ENROLLMENT_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

// ---------------------------------------------------------------------------
// Tiện ích dùng chung
// ---------------------------------------------------------------------------

/** PRNG có seed (mulberry32) để dữ liệu ngẫu nhiên tái lập được giữa các lần chạy. */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Cài đặt tham chiếu độc lập của `ROUND((fee * (100 - discount)) / 100.0, 0)` trong PostgreSQL:
 * số học hữu tỉ chính xác bằng BigInt, làm tròn nửa xa số 0 (giá trị luôn ≥ 0 nên là nửa lên).
 * `discountBps` là mức giảm tính theo 1/100 phần trăm (NUMERIC(5,2)).
 */
function referenceAmountDue(fee: number, discountBps: number): number {
  const numerator = BigInt(fee) * BigInt(10_000 - discountBps);
  const denominator = BigInt(10_000);
  const two = BigInt(2);
  const rounded = (two * numerator + denominator) / (two * denominator);
  return Number(rounded);
}

function readMigrationsContaining(marker: string): string {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const matches = files.filter((name) =>
    fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8').includes(marker)
  );
  assert.ok(matches.length > 0, `Không tìm thấy migration chứa "${marker}"`);
  // Migration mới nhất là định nghĩa đang có hiệu lực.
  return fs.readFileSync(
    path.join(MIGRATIONS_DIR, matches[matches.length - 1]),
    'utf8'
  );
}

function extractFunctionBody(sql: string, functionName: string): string {
  const start = sql.search(
    new RegExp(`CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+public\\.${functionName}\\b`, 'i')
  );
  assert.ok(start >= 0, `Không tìm thấy hàm ${functionName}`);
  const bodyStart = sql.indexOf('$$', start);
  const bodyEnd = sql.indexOf('$$', bodyStart + 2);
  assert.ok(bodyStart > 0 && bodyEnd > bodyStart, `Thân hàm ${functionName} không hợp lệ`);
  return sql.slice(bodyStart + 2, bodyEnd);
}

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}

function makeBalanceItem(params: {
  enrollmentId: string;
  studentId: string;
  appliedFee: number;
  discountPercent: number;
  totalPaid: number;
  createdAt: string;
}): BalanceEnrollmentItem {
  const amountDue = calculateAmountDue(params.appliedFee, params.discountPercent);
  const balance = calculateRemainingBalance(amountDue, params.totalPaid);
  return {
    enrollment_id: params.enrollmentId,
    student_id: params.studentId,
    student_code: `HV-${params.studentId.slice(0, 4)}`,
    student_name: `Học viên ${params.studentId.slice(0, 4)}`,
    student_phone: null,
    class_id: CLASS_ID,
    class_code: 'IELTS-01',
    course_name: 'IELTS Foundation',
    applied_fee: params.appliedFee,
    discount_percent: params.discountPercent,
    discount_amount: computeDiscountAmount(params.appliedFee, amountDue),
    amount_due: amountDue,
    total_paid: params.totalPaid,
    balance,
    payment_status: deriveBalancePaymentStatus(amountDue, params.totalPaid, balance),
    created_at: params.createdAt,
  };
}

// ---------------------------------------------------------------------------
// 1. Công thức số phải thu (mục 2.5.2, BR09, BR10)
// ---------------------------------------------------------------------------

test('GL-53 học phí: ví dụ chuẩn SRS mục 2.5.2 (6.000.000đ, giảm 10%, đã thu 2.000.000đ)', () => {
  const amountDue = calculateAmountDue(6_000_000, 10);
  assert.equal(amountDue, 5_400_000);
  assert.equal(computeDiscountAmount(6_000_000, amountDue), 600_000);
  assert.equal(calculateRemainingBalance(amountDue, 2_000_000), 3_400_000);
  assert.equal(
    deriveBalancePaymentStatus(amountDue, 2_000_000, 3_400_000),
    'partial'
  );
});

test('GL-53 học phí: mức giảm mặc định 0% và hai biên 0% / 50% (BR10)', () => {
  assert.equal(calculateAmountDue(4_500_000), 4_500_000);
  assert.equal(calculateAmountDue(4_500_000, 0), 4_500_000);
  assert.equal(calculateAmountDue(4_500_000, 50), 2_250_000);
  assert.equal(calculateAmountDue(4_500_001, 50), 2_250_001); // 2.250.000,5 -> làm tròn lên
  assert.equal(calculateAmountDue(0, 0), 0);
  assert.equal(calculateAmountDue(0, 50), 0);

  for (const invalid of [-0.01, -1, 50.01, 51, 100, Number.NaN, Infinity, -Infinity]) {
    assert.throws(
      () => calculateAmountDue(1_000_000, invalid),
      (error: unknown) =>
        error instanceof EnrollmentServiceError &&
        error.code === 'INVALID_DISCOUNT' &&
        error.field === 'discount_percent',
      `Mức giảm ${invalid} phải bị từ chối`
    );
  }

  for (const invalidFee of [-1, -0.5, Number.NaN, Infinity]) {
    assert.throws(
      () => calculateAmountDue(invalidFee, 0),
      (error: unknown) =>
        error instanceof EnrollmentServiceError &&
        error.code === 'VALIDATION_ERROR' &&
        error.field === 'applied_fee'
    );
  }
});

test('GL-53 học phí: làm tròn đến đồng theo nửa lên, khớp ROUND(numeric, 0) của PostgreSQL', () => {
  const cases: Array<[fee: number, discount: number, expected: number]> = [
    [1_000, 33.33, 667], // 666,70
    [100, 33.5, 67], // 66,50 -> 67
    [100, 33.51, 66], // 66,49 -> 66
    [1, 50, 1], // 0,50 -> 1
    [3, 50, 2], // 1,50 -> 2
    [999, 12.5, 874], // 874,125 -> 874
    [1_999_999, 0.01, 1_999_799], // 1.999.799,0001
    [2_500_000, 15, 2_125_000],
    [7_350_000, 7.77, 6_778_905], // 6.778.905,0
    [12_345_678, 49.99, 6_174_074], // 6.174.073,5678 -> 6.174.074
  ];

  for (const [fee, discount, expected] of cases) {
    assert.equal(
      calculateAmountDue(fee, discount),
      expected,
      `fee=${fee}, discount=${discount}`
    );
    assert.equal(
      referenceAmountDue(fee, Math.round(discount * 100)),
      expected,
      `tham chiếu fee=${fee}, discount=${discount}`
    );
  }
});

test('GL-53 học phí: lưới học phí × toàn bộ mức giảm 0,00–50,00% khớp cài đặt tham chiếu', () => {
  const fees = [0, 1, 3, 7, 99, 101, 999, 1_001, 150_000, 999_999, 3_800_000, 6_000_000, 12_345_679];
  let checked = 0;
  for (const fee of fees) {
    for (let bps = 0; bps <= 5_000; bps += 1) {
      const discount = bps / 100;
      const actual = calculateAmountDue(fee, discount);
      const expected = referenceAmountDue(fee, bps);
      if (actual !== expected) {
        assert.fail(`Sai lệch: fee=${fee}, discount=${discount}, actual=${actual}, expected=${expected}`);
      }
      checked += 1;
    }
  }
  assert.equal(checked, fees.length * 5_001);
});

test('GL-53 học phí: thuộc tính bất biến trên 20.000 bộ dữ liệu ngẫu nhiên (seed cố định)', () => {
  const rng = createRng(0x6c5302);
  for (let i = 0; i < 20_000; i += 1) {
    const fee = randomInt(rng, 0, 200_000_000);
    const bps = randomInt(rng, 0, 5_000);
    const discount = bps / 100;
    const amountDue = calculateAmountDue(fee, discount);

    // Khớp tham chiếu PostgreSQL.
    assert.equal(amountDue, referenceAmountDue(fee, bps));
    // Kết quả là số nguyên đồng, không âm.
    assert.ok(Number.isSafeInteger(amountDue) && amountDue >= 0);
    // Không vượt học phí áp dụng và không thấp hơn một nửa (mức giảm tối đa 50%).
    assert.ok(amountDue <= fee, `amountDue > fee (${fee}, ${discount})`);
    assert.ok(amountDue >= Math.floor(fee / 2), `amountDue < fee/2 (${fee}, ${discount})`);
    // Sai số làm tròn không quá 0,5 đồng so với giá trị thực.
    const exact = (fee * (10_000 - bps)) / 10_000;
    assert.ok(Math.abs(amountDue - exact) <= 0.5 + 1e-6);
    // Tiền giảm + số phải thu = học phí áp dụng.
    assert.equal(computeDiscountAmount(fee, amountDue) + amountDue, fee);
  }
});

test('GL-53 học phí: đơn điệu – mức giảm tăng thì số phải thu không tăng, học phí tăng thì không giảm', () => {
  const rng = createRng(53);
  for (let i = 0; i < 300; i += 1) {
    const fee = randomInt(rng, 0, 50_000_000);
    let previous = Number.POSITIVE_INFINITY;
    for (let bps = 0; bps <= 5_000; bps += 25) {
      const current = calculateAmountDue(fee, bps / 100);
      assert.ok(current <= previous, `fee=${fee}, bps=${bps}`);
      previous = current;
    }
  }

  for (let bps = 0; bps <= 5_000; bps += 125) {
    let previous = -1;
    for (let fee = 0; fee <= 20_000; fee += 37) {
      const current = calculateAmountDue(fee, bps / 100);
      assert.ok(current >= previous, `fee=${fee}, bps=${bps}`);
      previous = current;
    }
  }
});

test('GL-53 học phí: chuẩn hóa mức giảm 2 chữ số thập phân nhất quán giữa API, service và màn hình tính thử', () => {
  const samples: Array<[input: number, normalized: number]> = [
    [0, 0],
    [10, 10],
    [12.345, 12.35],
    [12.344, 12.34],
    [33.333, 33.33],
    [49.994, 49.99],
    [49.996, 50],
    [50, 50],
  ];

  for (const [input, normalized] of samples) {
    assert.equal(normalizeDiscountPercent(input), normalized);

    const payload = validateCreateEnrollmentPayload({
      student_id: STUDENT_ID,
      class_id: CLASS_ID,
      discount_percent: input,
    });
    assert.equal(payload.ok, true);
    if (payload.ok) {
      assert.equal(payload.data.discountPercent, normalized);
      // Giá trị gửi xuống RPC đã chuẩn hóa nên số phải thu không phụ thuộc phía làm tròn.
      assert.equal(
        calculateAmountDue(6_000_000, payload.data.discountPercent),
        calculateAmountDue(6_000_000, input)
      );
    }

    const preview = calculateFeePreview(6_000_000, String(input));
    assert.equal(preview.valid, true);
    assert.equal(preview.discountPercent, normalized);
    assert.equal(preview.amountDue, calculateAmountDue(6_000_000, normalized));
  }

  // Mặc định 0% khi bỏ trống mức giảm (BR10).
  const defaultPayload = validateCreateEnrollmentPayload({
    student_id: STUDENT_ID,
    class_id: CLASS_ID,
  });
  assert.equal(defaultPayload.ok, true);
  if (defaultPayload.ok) {
    assert.equal(defaultPayload.data.discountPercent, 0);
  }

  for (const invalid of [-0.001, 50.001, 75, '10']) {
    const res = validateCreateEnrollmentPayload({
      student_id: STUDENT_ID,
      class_id: CLASS_ID,
      discount_percent: invalid,
    });
    assert.equal(res.ok, false, `discount=${String(invalid)}`);
    if (!res.ok) {
      assert.equal(res.code, 'INVALID_DISCOUNT');
      assert.equal(res.field, 'discount_percent');
    }
  }
});

test('GL-53 học phí: màn hình tính thử (calculateFeePreview) luôn trùng công thức service', () => {
  const rng = createRng(0x53f);
  for (let i = 0; i < 2_000; i += 1) {
    const fee = randomInt(rng, 0, 100_000_000);
    const bps = randomInt(rng, 0, 5_000);
    const discount = bps / 100;
    const useComma = rng() < 0.5;
    const raw = useComma ? String(discount).replace('.', ',') : String(discount);

    const preview = calculateFeePreview(fee, raw);
    const amountDue = calculateAmountDue(fee, discount);
    assert.equal(preview.valid, true, `raw=${raw}`);
    assert.equal(preview.amountDue, amountDue);
    assert.equal(preview.discountAmount, computeDiscountAmount(fee, amountDue));
    assert.equal((preview.discountAmount ?? 0) + (preview.amountDue ?? 0), fee);
  }

  const invalidInputs = ['50,01', '-1', 'abc', '10%', '1e3'];
  for (const raw of invalidInputs) {
    const preview = calculateFeePreview(1_000_000, raw);
    assert.equal(preview.valid, false, `raw=${raw}`);
    assert.equal(preview.amountDue, null);
    assert.ok(preview.error);
  }
});

test('GL-53 học phí: BR09 – số phải thu cố định theo học phí áp dụng tại thời điểm đăng ký', () => {
  const appliedFeeAtEnrollment = 6_000_000;
  const stored = calculateAmountDue(appliedFeeAtEnrollment, 10);

  // Học phí niêm yết thay đổi sau đó chỉ ảnh hưởng đăng ký mới.
  const newListPrice = 6_600_000;
  const newEnrollment = calculateAmountDue(newListPrice, 10);
  assert.equal(stored, 5_400_000);
  assert.equal(newEnrollment, 5_940_000);

  // Công nợ của đăng ký cũ vẫn tính trên số phải thu đã lưu.
  const item = makeBalanceItem({
    enrollmentId: ENROLLMENT_ID,
    studentId: STUDENT_ID,
    appliedFee: appliedFeeAtEnrollment,
    discountPercent: 10,
    totalPaid: 0,
    createdAt: '2026-12-15T02:00:00.000Z',
  });
  assert.equal(item.amount_due, 5_400_000);
  assert.equal(item.balance, 5_400_000);
});

// ---------------------------------------------------------------------------
// 2. Công thức số còn nợ (mục 2.5.2, BR11)
// ---------------------------------------------------------------------------

test('GL-53 công nợ: calculateRemainingBalance = số phải thu − tổng phiếu thu và từ chối dữ liệu sai', () => {
  assert.equal(calculateRemainingBalance(0, 0), 0);
  assert.equal(calculateRemainingBalance(5_400_000, 0), 5_400_000);
  assert.equal(calculateRemainingBalance(5_400_000, 5_399_999), 1);
  assert.equal(calculateRemainingBalance(5_400_000, 5_400_000), 0);
  // Dữ liệu bất thường (thu vượt) vẫn phản ánh đúng số âm để phát hiện, không bị kẹp về 0.
  assert.equal(calculateRemainingBalance(5_400_000, 5_400_001), -1);

  for (const [amountDue, totalPaid, field] of [
    [-1, 0, 'amount_due'],
    [Number.NaN, 0, 'amount_due'],
    [Infinity, 0, 'amount_due'],
    [100, -1, 'total_paid'],
    [100, Number.NaN, 'total_paid'],
  ] as Array<[number, number, string]>) {
    assert.throws(
      () => calculateRemainingBalance(amountDue, totalPaid),
      (error: unknown) =>
        error instanceof PaymentServiceError &&
        error.code === 'VALIDATION_ERROR' &&
        error.field === field
    );
  }
});

test('GL-53 công nợ: thu nhiều đợt – số còn nợ giảm dần đúng bằng tổng phiếu thu và về 0 khi thu đủ', () => {
  const rng = createRng(0x2026);
  for (let round = 0; round < 500; round += 1) {
    const fee = randomInt(rng, 1, 30_000_000);
    const discount = randomInt(rng, 0, 5_000) / 100;
    const amountDue = calculateAmountDue(fee, discount);
    if (amountDue === 0) continue;

    let totalPaid = 0;
    let installments = 0;
    while (true) {
      const balance = calculateRemainingBalance(amountDue, totalPaid);
      assert.equal(balance, amountDue - totalPaid);
      assert.ok(balance >= 0);

      const draftOver = evaluatePaymentDraft({
        rawAmount: String(balance + 1),
        currentBalance: balance,
        method: 'cash',
        note: '',
      });

      if (balance === 0) {
        assert.equal(draftOver.valid, false);
        if (!draftOver.valid) assert.equal(draftOver.reason, 'already_paid');
        break;
      }

      // BR11: không cho thu vượt số còn nợ.
      assert.equal(draftOver.valid, false);
      if (!draftOver.valid) assert.equal(draftOver.reason, 'exceeds_balance');

      const isLast = installments >= 4 || rng() < 0.3;
      const amount = isLast ? balance : randomInt(rng, 1, balance);
      const draft = evaluatePaymentDraft({
        rawAmount: String(amount),
        currentBalance: balance,
        method: rng() < 0.5 ? 'cash' : 'bank_transfer',
        note: '',
      });
      assert.equal(draft.valid, true);
      if (!draft.valid) break;

      assert.equal(draft.projectedBalance, calculateRemainingBalance(amountDue, totalPaid + amount));
      assert.equal(draft.isFullSettlement, draft.projectedBalance === 0);

      // Payload API cũng chấp nhận đúng số tiền này.
      const payload = validateCreatePaymentPayload({
        enrollment_id: ENROLLMENT_ID,
        amount,
        method: draft.method,
      });
      assert.equal(payload.ok, true);

      totalPaid += amount;
      installments += 1;
    }

    assert.equal(totalPaid, amountDue, 'Tổng các phiếu thu phải đúng bằng số phải thu');
  }
});

test('GL-53 công nợ: số tiền thu phải > 0 và là số nguyên đồng (BR11)', () => {
  for (const amount of [0, -1, -500_000, 0.5, 1_000.25, Number.NaN, '1000']) {
    const res = validateCreatePaymentPayload({
      enrollment_id: ENROLLMENT_ID,
      amount,
      method: 'cash',
    });
    assert.equal(res.ok, false, `amount=${String(amount)}`);
    if (!res.ok) {
      assert.equal(res.code, 'INVALID_AMOUNT');
      assert.equal(res.field, 'amount');
    }
  }

  for (const raw of ['0', '-100', '100,5', 'abc', '']) {
    const draft = evaluatePaymentDraft({
      rawAmount: raw,
      currentBalance: 1_000_000,
      method: 'cash',
      note: '',
    });
    assert.equal(draft.valid, false, `raw=${raw}`);
  }

  // Định dạng nhóm hàng nghìn được hiểu đúng giá trị.
  for (const raw of ['700000', '700.000', '700,000', '700 000']) {
    const draft = evaluatePaymentDraft({
      rawAmount: raw,
      currentBalance: 2_700_000,
      method: 'bank_transfer',
      note: '',
    });
    assert.equal(draft.valid, true, `raw=${raw}`);
    if (draft.valid) {
      assert.equal(draft.amount, 700_000);
      assert.equal(draft.projectedBalance, 2_000_000);
    }
  }
});

test('GL-53 công nợ: trạng thái thanh toán nhất quán giữa màn hình phiếu thu và màn hình công nợ', () => {
  const rng = createRng(0xbeef);
  for (let i = 0; i < 5_000; i += 1) {
    const amountDue = randomInt(rng, 0, 20_000_000);
    const roll = rng();
    const totalPaid =
      roll < 0.25 ? 0 : roll < 0.5 ? amountDue : randomInt(rng, 0, amountDue);
    const balance = calculateRemainingBalance(amountDue, totalPaid);

    const fromBalances = deriveBalancePaymentStatus(amountDue, totalPaid, balance);
    const fromPayments = getEnrollmentPaymentStatus(amountDue, totalPaid, balance).key;
    assert.equal(fromPayments, fromBalances, `due=${amountDue}, paid=${totalPaid}`);

    const expected =
      balance <= 0 ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid';
    assert.equal(fromBalances, expected);

    assert.equal(
      matchesBalanceStatusFilter(fromBalances, 'outstanding'),
      balance > 0
    );
    assert.equal(matchesBalanceStatusFilter(fromBalances, 'all'), true);
    assert.equal(matchesBalanceStatusFilter(fromBalances, fromBalances), true);
  }

  assert.deepEqual(getEnrollmentPaymentStatus(2_700_000, 0, 2_700_000), {
    key: 'unpaid',
    label: 'Chưa thu',
    variant: 'neutral',
  });
  assert.deepEqual(getEnrollmentPaymentStatus(2_700_000, 700_000, 2_000_000), {
    key: 'partial',
    label: 'Thu một phần',
    variant: 'warning',
  });
  assert.deepEqual(getEnrollmentPaymentStatus(2_700_000, 2_700_000, 0), {
    key: 'paid',
    label: 'Đã thu đủ',
    variant: 'success',
  });
});

test('GL-53 công nợ: tổng hợp theo học viên & toàn bộ giữ bất biến phải thu − đã thu = còn nợ', () => {
  const rng = createRng(0x1253);
  const studentIds = Array.from({ length: 12 }, (_, index) =>
    `${String(index).padStart(8, '0')}-0000-4000-8000-000000000000`
  );

  const items: BalanceEnrollmentItem[] = [];
  for (let i = 0; i < 80; i += 1) {
    const fee = randomInt(rng, 1_000_000, 15_000_000);
    const discount = randomInt(rng, 0, 5_000) / 100;
    const amountDue = calculateAmountDue(fee, discount);
    const roll = rng();
    const totalPaid =
      roll < 0.3 ? 0 : roll < 0.55 ? amountDue : randomInt(rng, 1, amountDue);
    items.push(
      makeBalanceItem({
        enrollmentId: `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`,
        studentId: studentIds[randomInt(rng, 0, studentIds.length - 1)],
        appliedFee: fee,
        discountPercent: discount,
        totalPaid,
        createdAt: new Date(Date.UTC(2026, 11, 1 + (i % 28), i % 24)).toISOString(),
      })
    );
  }

  const students = aggregateStudentBalances(items);
  const summary = computeBalanceSummary(items, students);

  assert.equal(
    students.reduce((sum, s) => sum + s.enrollment_count, 0),
    items.length
  );

  for (const stu of students) {
    const own = items.filter((item) => item.student_id === stu.student_id);
    assert.equal(stu.enrollment_count, own.length);
    assert.equal(stu.total_applied_fee, own.reduce((s, x) => s + x.applied_fee, 0));
    assert.equal(stu.total_discount_amount, own.reduce((s, x) => s + x.discount_amount, 0));
    assert.equal(stu.total_amount_due, own.reduce((s, x) => s + x.amount_due, 0));
    assert.equal(stu.total_paid, own.reduce((s, x) => s + x.total_paid, 0));
    assert.equal(stu.total_balance, stu.total_amount_due - stu.total_paid);
    assert.equal(stu.total_applied_fee - stu.total_discount_amount, stu.total_amount_due);
    assert.equal(stu.open_enrollment_count, own.filter((x) => x.balance > 0).length);
    assert.equal(
      stu.payment_status,
      deriveBalancePaymentStatus(stu.total_amount_due, stu.total_paid, stu.total_balance)
    );

    // Khoản đăng ký con sắp theo số còn nợ giảm dần.
    for (let k = 1; k < stu.enrollments.length; k += 1) {
      assert.ok(stu.enrollments[k - 1].balance >= stu.enrollments[k].balance);
    }
  }

  assert.equal(summary.enrollment_count, items.length);
  assert.equal(summary.student_count, students.length);
  assert.equal(summary.total_amount_due, items.reduce((s, x) => s + x.amount_due, 0));
  assert.equal(summary.total_paid, items.reduce((s, x) => s + x.total_paid, 0));
  assert.equal(summary.total_balance, summary.total_amount_due - summary.total_paid);
  assert.equal(summary.total_applied_fee - summary.total_discount_amount, summary.total_amount_due);
  assert.equal(summary.open_enrollment_count, items.filter((x) => x.balance > 0).length);
  assert.equal(
    summary.unpaid_student_count,
    students.filter((s) => s.total_balance > 0).length
  );
});

test('GL-53 công nợ: học viên có một khoản đã thu đủ và một khoản chưa thu được xem là "Thu một phần"', () => {
  const items = [
    makeBalanceItem({
      enrollmentId: ENROLLMENT_ID,
      studentId: STUDENT_ID,
      appliedFee: 6_000_000,
      discountPercent: 10,
      totalPaid: 5_400_000,
      createdAt: '2026-12-10T02:00:00.000Z',
    }),
    makeBalanceItem({
      enrollmentId: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',
      studentId: STUDENT_ID,
      appliedFee: 3_800_000,
      discountPercent: 0,
      totalPaid: 0,
      createdAt: '2026-12-12T02:00:00.000Z',
    }),
  ];
  assert.equal(items[0].payment_status, 'paid');
  assert.equal(items[1].payment_status, 'unpaid');

  const [student] = aggregateStudentBalances(items);
  assert.equal(student.total_amount_due, 9_200_000);
  assert.equal(student.total_paid, 5_400_000);
  assert.equal(student.total_balance, 3_800_000);
  assert.equal(student.open_enrollment_count, 1);
  assert.equal(student.payment_status, 'partial');
  assert.equal(student.enrollments[0].enrollment_id, 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff');
});

// ---------------------------------------------------------------------------
// 3. Quy tắc trạng thái lớp (mục 2.5.1, BR04, BR05, UC05)
// ---------------------------------------------------------------------------

const SRS_CLASS_STATUS_TABLE: Record<ClassStatus, readonly ClassStatus[]> = {
  preparing: ['enrolling', 'cancelled'],
  enrolling: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};

const TEACHER_REQUIRED_STATUSES: readonly ClassStatus[] = [
  'enrolling',
  'in_progress',
  'completed',
];

test('GL-53 trạng thái lớp: bảng chuyển trạng thái và nhãn khớp đúng SRS mục 2.5.1', () => {
  assert.deepEqual([...ALL_CLASS_STATUSES].sort(), Object.keys(SRS_CLASS_STATUS_TABLE).sort());
  assert.deepEqual(ALLOWED_CLASS_STATUS_TRANSITIONS, SRS_CLASS_STATUS_TABLE);
  assert.deepEqual(CLASS_STATUS_LABELS, {
    preparing: 'Chuẩn bị',
    enrolling: 'Đang tuyển sinh',
    in_progress: 'Đang học',
    completed: 'Đã kết thúc',
    cancelled: 'Đã hủy',
  });
});

test('GL-53 trạng thái lớp: ma trận đầy đủ 5×5 × (có/không giáo viên) × (có/không đăng ký)', () => {
  let validCount = 0;
  for (const from of ALL_CLASS_STATUSES) {
    for (const to of ALL_CLASS_STATUSES) {
      const allowedBySrs = SRS_CLASS_STATUS_TABLE[from].includes(to);
      assert.equal(canTransitionClassStatus(from, to), allowedBySrs, `${from} -> ${to}`);

      for (const teacherId of [TEACHER_ID, null]) {
        for (const enrolledCount of [0, 1, 25]) {
          const result = validateClassStatusTransition({
            currentStatus: from,
            targetStatus: to,
            teacherId,
            enrolledCount,
          });
          const label = `${from} -> ${to}, teacher=${teacherId ? 'có' : 'không'}, enrolled=${enrolledCount}`;

          let expectedCode: string | null = null;
          if (!allowedBySrs) {
            expectedCode = 'INVALID_STATUS_TRANSITION';
          } else if (TEACHER_REQUIRED_STATUSES.includes(to) && !teacherId) {
            expectedCode = 'TEACHER_REQUIRED';
          } else if (from === 'enrolling' && to === 'cancelled' && enrolledCount > 0) {
            expectedCode = 'CLASS_HAS_ENROLLMENTS';
          }

          if (expectedCode === null) {
            assert.deepEqual(result, { ok: true, data: to }, label);
            validCount += 1;
          } else {
            assert.equal(result.ok, false, label);
            if (!result.ok) {
              assert.equal(result.code, expectedCode, label);
              assert.equal(
                result.field,
                expectedCode === 'TEACHER_REQUIRED' ? 'teacher_id' : 'status',
                label
              );
              assert.ok(result.message && result.message.length > 0, label);
            }
          }
        }
      }
    }
  }
  // preparing->enrolling (3), preparing->cancelled (6), enrolling->in_progress (3),
  // enrolling->cancelled (2: có/không GV khi 0 đăng ký), in_progress->completed (3)
  assert.equal(validCount, 17);
});

test('GL-53 trạng thái lớp: không chuyển sang chính nó, trạng thái kết thúc là trạng thái cuối', () => {
  for (const status of ALL_CLASS_STATUSES) {
    assert.equal(canTransitionClassStatus(status, status), false, status);
    const res = validateClassStatusTransition({
      currentStatus: status,
      targetStatus: status,
      teacherId: TEACHER_ID,
      enrolledCount: 0,
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, 'INVALID_STATUS_TRANSITION');
  }

  for (const terminal of ['completed', 'cancelled'] as const) {
    assert.deepEqual(getAllowedNextClassStatuses(terminal), []);
    const res = validateClassStatusTransition({
      currentStatus: terminal,
      targetStatus: 'enrolling',
      teacherId: TEACHER_ID,
      enrolledCount: 0,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.message ?? '', /không thể chuyển sang trạng thái khác/);
      assert.match(res.message ?? '', new RegExp(CLASS_STATUS_LABELS[terminal]));
    }
  }

  // Thông báo sai bảng liệt kê đúng các trạng thái được phép.
  const res = validateClassStatusTransition({
    currentStatus: 'enrolling',
    targetStatus: 'completed',
    teacherId: TEACHER_ID,
    enrolledCount: 3,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.message ?? '', /Đang học/);
    assert.match(res.message ?? '', /Đã hủy/);
    assert.doesNotMatch(res.message ?? '', /Chuẩn bị, /);
  }
});

test('GL-53 trạng thái lớp: getAllowedNextClassStatuses trả bản sao, không làm hỏng bảng gốc', () => {
  const next = getAllowedNextClassStatuses('preparing');
  next.push('completed');
  next.length = 0;
  assert.deepEqual(getAllowedNextClassStatuses('preparing'), ['enrolling', 'cancelled']);
  assert.equal(canTransitionClassStatus('preparing', 'completed'), false);
});

test('GL-53 trạng thái lớp: đồ thị không có chu trình, mọi đường đi kết thúc ở Đã kết thúc hoặc Đã hủy', () => {
  const terminals = new Set<ClassStatus>(['completed', 'cancelled']);
  const paths: ClassStatus[][] = [];

  const walk = (pathSoFar: ClassStatus[]) => {
    const current = pathSoFar[pathSoFar.length - 1];
    const next = getAllowedNextClassStatuses(current);
    if (next.length === 0) {
      paths.push(pathSoFar);
      return;
    }
    for (const status of next) {
      assert.ok(!pathSoFar.includes(status), `Chu trình: ${[...pathSoFar, status].join(' -> ')}`);
      walk([...pathSoFar, status]);
    }
  };
  walk(['preparing']);

  assert.deepEqual(
    paths.map((p) => p.join(' -> ')).sort(),
    [
      'preparing -> cancelled',
      'preparing -> enrolling -> cancelled',
      'preparing -> enrolling -> in_progress -> completed',
    ]
  );
  for (const p of paths) {
    assert.ok(terminals.has(p[p.length - 1]));
    assert.ok(p.length <= 4);
  }

  // Mọi trạng thái đều đi tới được từ "Chuẩn bị" (lớp mới luôn tạo ở trạng thái này).
  const reachable = new Set(paths.flat());
  assert.deepEqual([...reachable].sort(), [...ALL_CLASS_STATUSES].sort());
});

test('GL-53 trạng thái lớp: mô phỏng vòng đời ngẫu nhiên chỉ đi qua chuyển trạng thái hợp lệ', () => {
  const rng = createRng(0xc1a55);
  for (let run = 0; run < 1_000; run += 1) {
    let status: ClassStatus = 'preparing';
    let teacherId: string | null = rng() < 0.5 ? TEACHER_ID : null;
    let enrolledCount = 0;
    let steps = 0;

    while (getAllowedNextClassStatuses(status).length > 0 && steps < 20) {
      steps += 1;
      const target = ALL_CLASS_STATUSES[randomInt(rng, 0, ALL_CLASS_STATUSES.length - 1)];
      const res = validateClassStatusTransition({
        currentStatus: status,
        targetStatus: target,
        teacherId,
        enrolledCount,
      });

      if (res.ok) {
        assert.ok(canTransitionClassStatus(status, target));
        if (TEACHER_REQUIRED_STATUSES.includes(target)) assert.ok(teacherId);
        if (status === 'enrolling' && target === 'cancelled') assert.equal(enrolledCount, 0);
        status = res.data;
      } else if (res.code === 'TEACHER_REQUIRED') {
        teacherId = TEACHER_ID; // UC05: gán giáo viên rồi thử lại
      }

      // BR05: chỉ lớp Đang tuyển sinh mới nhận thêm đăng ký.
      if (status === 'enrolling' && rng() < 0.4) {
        enrolledCount += 1;
      }
    }

    assert.ok(['completed', 'cancelled', 'preparing', 'enrolling', 'in_progress'].includes(status));
    assert.ok(steps <= 20);
  }
});

test('GL-53 trạng thái lớp: BR05 – chỉ lớp Đang tuyển sinh và còn chỗ mới nhận đăng ký', () => {
  const adult = {
    full_name: 'Nguyễn Văn A',
    date_of_birth: '1995-05-05',
    active_guardian_count: 0,
  };
  const referenceDate = new Date('2026-12-19T05:00:00.000Z');

  for (const status of ALL_CLASS_STATUSES) {
    for (const remaining of [0, 1, 10]) {
      const result = evaluateEnrollmentEligibility({
        student: adult,
        classItem: {
          code: 'IELTS-01',
          status,
          max_students: 20,
          remaining_seats: remaining,
        },
        referenceDate,
      });

      if (status !== 'enrolling') {
        assert.equal(result.eligible, false, `${status}/${remaining}`);
        if (!result.eligible) assert.equal(result.reason, 'CLASS_NOT_ENROLLING');
      } else if (remaining <= 0) {
        assert.equal(result.eligible, false);
        if (!result.eligible) {
          assert.equal(result.reason, 'CLASS_FULL');
          assert.match(result.title, /20 học viên/);
        }
      } else {
        assert.deepEqual(result, { eligible: true });
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 4. Đồng bộ công thức & quy tắc giữa TypeScript và CSDL
// ---------------------------------------------------------------------------

test('GL-53 SQL: trigger enforce_class_status khớp bảng chuyển trạng thái & BR04 của service', () => {
  const sql = readMigrationsContaining('FUNCTION public.enforce_class_status');
  const body = normalizeSql(extractFunctionBody(sql, 'enforce_class_status'));

  const sqlTransitions: Record<string, string[]> = Object.fromEntries(
    ALL_CLASS_STATUSES.map((status) => [status, [] as string[]])
  );
  const pattern =
    /OLD\.status = '(\w+)' AND NEW\.status (?:IN \(([^)]*)\)|= '(\w+)')/g;
  for (const match of body.matchAll(pattern)) {
    const from = match[1];
    const targets = match[2]
      ? [...match[2].matchAll(/'(\w+)'/g)].map((m) => m[1])
      : [match[3]];
    if (from === 'enrolling' && targets.length === 1 && targets[0] === 'cancelled') {
      continue; // Nhánh kiểm tra CLASS_HAS_ENROLLMENTS, không phải bảng chuyển trạng thái.
    }
    sqlTransitions[from].push(...targets);
  }

  for (const status of ALL_CLASS_STATUSES) {
    assert.deepEqual(
      [...sqlTransitions[status]].sort(),
      [...ALLOWED_CLASS_STATUS_TRANSITIONS[status]].sort(),
      `Trigger lệch service ở trạng thái ${status}`
    );
  }

  const teacherMatch = body.match(
    /NEW\.status IN \(([^)]*)\) AND NEW\.teacher_id IS NULL THEN RAISE EXCEPTION 'TEACHER_REQUIRED'/
  );
  assert.ok(teacherMatch, 'Trigger phải kiểm tra TEACHER_REQUIRED');
  assert.deepEqual(
    [...teacherMatch[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort(),
    [...TEACHER_REQUIRED_STATUSES].sort()
  );

  assert.match(
    body,
    /IF OLD\.status = 'enrolling' AND NEW\.status = 'cancelled' THEN IF EXISTS \(SELECT 1 FROM public\.enrollments WHERE class_id = OLD\.id\) THEN RAISE EXCEPTION 'CLASS_HAS_ENROLLMENTS'/
  );
  assert.match(body, /IF NEW\.max_students < v_enrolled_count THEN RAISE EXCEPTION 'MAX_STUDENTS_BELOW_ENROLLED'/);
  assert.match(sql, /BEFORE INSERT OR UPDATE ON public\.classes/);
});

test('GL-53 SQL: công thức số phải thu giống nhau ở ràng buộc bảng, RPC create_enrollment và service', () => {
  const schema = normalizeSql(
    readMigrationsContaining('CONSTRAINT enrollments_amount_due_formula')
  );
  assert.match(
    schema,
    /CONSTRAINT enrollments_amount_due_formula CHECK \( amount_due = ROUND\(\(applied_fee \* \(100 - discount_percent\)\) \/ 100\.0, 0\) \)/
  );
  assert.match(schema, /discount_percent NUMERIC\(5, 2\) NOT NULL DEFAULT 0 CHECK \( discount_percent >= 0 AND discount_percent <= 50 \)/);
  assert.match(schema, /amount_due NUMERIC\(14, 0\) NOT NULL CHECK \(amount_due >= 0\)/);

  const rpc = normalizeSql(
    extractFunctionBody(readMigrationsContaining('FUNCTION public.create_enrollment'), 'create_enrollment')
  );
  assert.match(rpc, /p_discount_percent < 0 OR p_discount_percent > 50/);
  assert.match(rpc, /v_discount_percent := ROUND\(p_discount_percent, 2\);/);
  assert.match(
    rpc,
    /v_amount_due := ROUND\(\(v_list_price \* \(100 - v_discount_percent\)\) \/ 100\.0, 0\);/
  );
});

test('GL-53 SQL: công thức số còn nợ giống nhau ở view enrollment_balances, RPC create_payment và service', () => {
  const view = normalizeSql(readMigrationsContaining('CREATE VIEW public.enrollment_balances'));
  assert.match(
    view,
    /COALESCE\(pay\.total_paid, 0\)::NUMERIC\(14, 0\) AS total_paid/
  );
  assert.match(
    view,
    /\(e\.amount_due - COALESCE\(pay\.total_paid, 0\)\)::NUMERIC\(14, 0\) AS balance/
  );
  assert.match(view, /SUM\(p\.amount\)::NUMERIC\(14, 0\) AS total_paid/);

  const rpc = normalizeSql(
    extractFunctionBody(readMigrationsContaining('FUNCTION public.create_payment'), 'create_payment')
  );
  assert.match(rpc, /v_balance := v_amount_due - v_total_paid;/);
  assert.match(rpc, /IF v_balance <= 0 OR v_amount > v_balance THEN/);
  assert.match(rpc, /FOR UPDATE/);
});
