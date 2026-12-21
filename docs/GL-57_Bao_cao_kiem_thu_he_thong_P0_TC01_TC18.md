# DỰ ÁN TRUNG TÂM ANH NGỮ GLOBAL LINK • TÀI LIỆU KIỂM THỬ HỆ THỐNG

## GL-57 [S21] — Kế hoạch và Báo cáo kiểm thử hệ thống P0 (TC01–TC18)

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Trung tâm Anh ngữ Global Link |
| **Mã ticket** | GL-57 ([S21] Kiểm thử hệ thống P0 (TC01–TC18), Epic E7, Sprint 2) |
| **Nhánh Git** | `docs/GL-57-bao-cao-kiem-thu-he-thong-p0` |
| **Người thực hiện** | • S21.1 (Lập Test Plan & khung báo cáo): Nhật<br>• S21.2 (Kiểm thử TC01–TC07): Đạt<br>• S21.3 (Kiểm thử TC08–TC18): Nhật<br>• S21.4 (Tổng hợp Bug & Re-test Lần 2): Phụng |
| **Ngày thực hiện** | Lần 1: 20/12/2026 · Lần 2 (Re-test): 21/12/2026 |
| **Yêu cầu liên quan** | FR01–FR10, BR01–BR13, NFR01–NFR04, TC01–TC18 (đối chiếu tiêu chí thiết kế DT01–DT06, EN01–EN07, PM01–PM07, AU01–AU10 ở GL-63) |
| **Kịch bản chi tiết & hướng dẫn cài đặt** | [GL-57_Huong_dan_cai_dat_va_Kich_ban_kiem_thu_18TC.md](./GL-57_Huong_dan_cai_dat_va_Kich_ban_kiem_thu_18TC.md) |
| **Minh chứng** | Ảnh chụp màn hình & file log lưu tại [./evidence/gl-57/](./evidence/gl-57/) |

---

## 1. Kế hoạch kiểm thử (Test Plan — S21.1)

- **Mục tiêu:** Xác nhận toàn bộ 18 ca kiểm thử hệ thống ưu tiên P0 hoạt động đúng yêu cầu chức năng (FR01–FR10), quy tắc nghiệp vụ (BR01–BR13), toàn vẹn giao dịch (NFR04) và phân quyền 2 lớp API + RLS (NFR01–NFR03).
- **Trong phạm vi:** Đăng nhập/đăng xuất, phân quyền 4 vai trò nội bộ, chương trình/khóa học, giáo viên, lớp học & chuyển trạng thái, học viên & người giám hộ, đăng ký lớp (kể cả đồng thời), lập phiếu thu (kể cả đồng thời/rollback) và tra cứu công nợ.
- **Ngoài phạm vi:** Chatbot AI & biểu mẫu tư vấn công khai TC19–TC27 (do GL-58 phụ trách), đo hiệu năng NFR05 (GL-54 đã hoàn tất), kiểm tra màn hình nhỏ/trình duyệt NFR09 (GL-55 đã hoàn tất).
- **Phương pháp kiểm thử 2 lớp:**
  - **Lớp 1 — Kiểm thử hộp đen thủ công trên trình duyệt:** Thao tác giao diện trên Google Chrome Ẩn danh (bản production build) kết hợp kiểm tra mã HTTP và dữ liệu JSON trên DevTools (Network / Console).
  - **Lớp 2 — Kiểm thử tích hợp trực tiếp API/RPC/RLS:** Chạy bộ 13 script `tests/*-live-integration.mjs` trên Supabase Local và đối chiếu log.
- **Tiêu chí nghiệm thu (Exit Criteria):**
  - Đạt 18/18 (100%) ca kiểm thử PASS ở vòng kiểm thử cuối.
  - Không còn Bug mức Critical hoặc High đang mở.
  - `npm run lint`, `npx tsc --noEmit`, `npm test` (176/176) và `npm run build` đều đạt sạch lỗi.

---

## 2. Môi trường kiểm thử và bộ dữ liệu mẫu

### 2.1. Thông số môi trường thực tế

| Hạng mục | Cấu hình thực tế (người test điền/xác nhận) |
| :--- | :--- |
| **Phần cứng** | Apple M1, RAM 16 GB |
| **Hệ điều hành** | macOS 15.3.1 |
| **Runtime** | Node.js v24.14.0 |
| **Ứng dụng** | Next.js 16.5.1 (production build), React 19.3.1, `http://localhost:3000` |
| **Trình duyệt** | Google Chrome (Incognito) |
| **Cơ sở dữ liệu** | Supabase Local (`http://127.0.0.1:54321`, PostgreSQL 17 qua Docker Desktop) |
| **Trạng thái DB trước mỗi nhóm test** | Đã chạy `npx -y supabase db reset && npm run seed`. (Cài Docker và Supabase CLI để test local) |

### 2.2. Quy mô bộ dữ liệu mẫu chuẩn (`scripts/seed-data.mjs`)

| Bảng / Đối tượng | Số lượng bản ghi | Ghi chú kiểm thử chính |
| :--- | :---: | :--- |
| Tài khoản nội bộ (`profiles` / `auth.users`) | 4 | Đủ 4 vai trò `admin`, `academic`, `advisor`, `cashier` (mật khẩu `GlobalLink@2026`) |
| Chương trình (`programs`) | 5 | 4 đang hoạt động, 1 tạm ngừng tuyển |
| Khóa học (`courses`) | 10 | 9 đang hoạt động, 1 ngừng hoạt động (`IELTS-LEGACY` theo BR03) |
| Giáo viên (`teachers`) | 6 | 5 đang làm việc, 1 đã nghỉ |
| Lớp học (`classes`) | 9 | Đủ 5 trạng thái; `TOEIC-750-K01` chưa GV (TC07), `TOEIC-600-K01` đầy 2/2 (TC11), `IELTS-65-K01` còn 1 chỗ 1/2 (TC12) |
| Học viên (`students`) | 10 | `HV-2026-005/006/007` dưới 18 tuổi; `HV-2026-007` chưa có người giám hộ (TC13) |
| Phụ huynh / người giám hộ (`guardians`) | 4 | `HV-2026-006` có 1 active + 1 inactive (TC13) |
| Lượt đăng ký lớp (`enrollments`) | 11 | `e001` còn nợ 3.400.000 đ (TC16), `e002` đã thu đủ (TC17), `e003` chưa thu 3.800.000 đ (TC17, TC18) |
| Phiếu thu (`payments`) | 8 | Tổng đã thu 23.740.000 đ (Tiền mặt 7.700.000 đ, Chuyển khoản 16.040.000 đ) |
| Yêu cầu tư vấn (`consult_requests`) | 4 | Đủ 4 trạng thái `new`, `processing`, `done`, `closed` (`c001` dùng test AU06 ở TC04) |

---

## 3. Kết quả kiểm thử tự động nền và Live Integration

### 3.1. Kiểm tra tự động nền (Baseline)

| Lệnh kiểm tra | Kết quả | Chi tiết / Ghi chú | Minh chứng |
| :--- | :---: | :--- | :--- |
| `npm run lint` | **PASS** | 0 lỗi | — |
| `npx tsc --noEmit` | **PASS** | 0 lỗi | — |
| `npm test` (21 tệp unit test) | **PASS** | 176/176 pass (L1 baseline); 177/177 pass sau khi sửa GL-72 (PR #28) | [unit-test-baseline.txt](./evidence/gl-57/unit-test-baseline.txt) |
| `npm run build` | **PASS** | 33/33 route biên dịch thành công | — |

### 3.2. Bộ script Live Integration trên Supabase Local (13 kịch bản)

| STT | Tệp script | TC liên quan | Kết quả | Tệp log minh chứng |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `tests/auth-login-live-integration.mjs` | TC01–TC03 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 2 | `tests/dashboard-shell-live-integration.mjs` | TC01, TC03 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 3 | `tests/rls-live-integration.mjs` | TC04 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 4 | `tests/accounts-live-integration.mjs` | TC02, TC04 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 5 | `tests/catalog-live-integration.mjs` | TC05 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 6 | `tests/teachers-live-integration.mjs` | TC06 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 7 | `tests/classes-live-integration.mjs` | TC07 | **PASS** | [live-tc01-tc07.txt](./evidence/gl-57/live-tc01-tc07.txt) |
| 8 | `tests/students-live-integration.mjs` | TC04, TC13 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |
| 9 | `tests/guardians-live-integration.mjs` | TC04, TC13 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |
| 10 | `tests/enrollment-tc12-integration.mjs` | TC08–TC15 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |
| 11 | `tests/enrollments-ui-live-integration.mjs` | TC09, TC10 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |
| 12 | `tests/payments-live-integration.mjs` | TC16–TC18 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |
| 13 | `tests/balances-live-integration.mjs` | TC16 | **PASS** | [live-tc08-tc18.txt](./evidence/gl-57/live-tc08-tc18.txt) |

> **Ghi chú:** Đã đồng bộ assertion ở 3 script (`tests/classes-live-integration.mjs`, `tests/students-live-integration.mjs`, `tests/teachers-live-integration.mjs`) cho khớp mã lỗi thực tế (`MAX_STUDENTS_BELOW_ENROLLED` khi hạ `maxStudents` dưới sĩ số hiện tại và `FORBIDDEN`/`NOT_FOUND` khi bị RLS chặn cập nhật bản ghi).

---

## 4. Bảng kết quả kiểm thử chi tiết TC01–TC18 (theo mục 11.4)

### 4.1. Nhóm Xác thực, Phân quyền & Đào tạo (TC01–TC07 — S21.2, Đạt)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| **TC01** | Đăng nhập đúng vai trò | FR01, BR01, NFR01 | 4 tài khoản mẫu (`GlobalLink@2026`) | Vào đúng route mặc định (`/admin/accounts`, `/classes`, `/students`, `/payments/new`); Sidebar đúng quyền | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc01-login-4-roles.jpg` |
| **TC02** | Từ chối đăng nhập sai / khóa / cấm tự đăng ký | FR01, FR03, BR01, NFR01 | Sai mật khẩu, email không tồn tại, `testlock` bị khóa, `POST /auth/v1/signup` | Từ chối với thông báo dễ hiểu, không tạo phiên; không có UI tự đăng ký; Supabase trả `signup_disabled` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc02-login-rejected.jpg` |
| **TC03** | Đăng xuất & bảo vệ phiên sau đăng xuất (kiểm thêm spinner Header từ GL-55) | FR01, NFR01, AU01 | Tài khoản `advisor` | Về `/login`, chặn Back/URL nội bộ; `/api/me`, `/api/students`, `/api/payments` trả 401; đăng nhập lại mềm nút Đăng xuất không kẹt spinner | Sau khi nhấn Đăng xuất, màn hình `/login` bị kẹt nút xoay vòng "Đang đăng nhập..." (disabled, giữ nguyên email/mật khẩu cũ), chỉ thoát hoàn toàn khi reload trình duyệt; API sau đăng xuất trả 401 đúng | **FAIL** | GL-72 | Sau khi sửa ở PR #28 (`2085b58`): bấm Đăng xuất chuyển về `/login` sạch ngay (không cần reload), đăng nhập lại mềm nút Đăng xuất hoạt động bình thường; Back và `/students` chuyển hướng 307 về `/login`; `/api/me` trả 401 | **PASS** | Đạt, 20/12 · Re-test: Phụng, 21/12 | `tc03-logout-401.jpg` |
| **TC04** | Phân quyền UI + API trực tiếp + RLS theo ma trận 2.2.2 | FR02, BR02, NFR02–03, AU01–06, AU09–10 | `cashier`, `advisor`, `admin`, `academic` gọi chéo trang & API | Trang ngoài quyền về `/forbidden`; AU01→401; AU02/04/06/10→403; AU05/09→200; `cashier` xem `/api/students` đúng 4 cột | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc04a-forbidden-page.jpg`, `tc04b-rbac-console.jpg` |
| **TC05** | Quản lý chương trình và khóa học (BR03) | FR04, BR03, DT01 | Chương trình mới, `ACAD-TEST`, `IELTS-FND`, `DELETE /api/courses/...` | Thêm/sửa/tìm kiếm thành công; không có nút xóa vật lý; DELETE trả 405; ngừng hoạt động giữ nguyên dữ liệu cũ | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc05-courses-br03.jpg` |
| **TC06** | Quản lý danh mục giáo viên | FR05 | Giáo viên mới Lê Giáo Viên Test | Thêm/sửa/tìm kiếm/đổi trạng thái đúng; không có nút xóa; không xuất hiện trong `/admin/accounts` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc06-teachers.jpg` |
| **TC07** | Mở lớp & quy tắc chuyển trạng thái lớp | FR06, BR04, bảng 2.5.1, DT02 | `TOEIC-750-K01`, `IELTS-FND-K01`, `IELTS-LEG-K00`, `KID-MV-K00` | Chặn `TEACHER_REQUIRED`, `CLASS_HAS_ENROLLMENTS`, `MAX_STUDENTS_BELOW_ENROLLED`; gán GV thì mở tuyển sinh được; trạng thái cuối bị khóa | Hoạt động đúng thiết kế | **PASS** | — | — | — | Đạt, 20/12 | `tc07-classes-status.jpg` |

### 4.2. Nhóm Học viên, Người giám hộ & Đăng ký lớp (TC08–TC15 — S21.3, Nhật)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| **TC08** | Từ chối lớp không ở trạng thái Đang tuyển sinh | FR08, BR05, EN02 | `HV-2026-010` + 4 lớp `preparing`, `in_progress`, `completed`, `cancelled` | UI ẩn 4 lớp này; cả 4 request API trả 409 `CLASS_NOT_ENROLLING`, không ghi DB | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc08-class-not-enrolling.jpg` |
| **TC09** | Đăng ký thành công & tính đúng công thức 2.5.2 | FR08, BR09–10, EN01, DT03 | `HV-2026-010`, `IELTS-FND-K01`, giảm 10% | Trả 201; `applied_fee` = 6.000.000 đ, `amount_due` = 5.400.000 đ; sĩ số tăng 3/12; công nợ đúng 5.400.000 đ | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc09-enroll-success.jpg` |
| **TC10** | Từ chối đăng ký trùng lớp | BR07, EN04, DT04 | `HV-2026-001`, `IELTS-FND-K01` | Trả 409 `DUPLICATE_ENROLLMENT`; sĩ số lớp giữ nguyên | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc10-duplicate-enrollment.jpg` |
| **TC11** | Từ chối lớp đã đủ sĩ số | BR06, EN03 | `HV-2026-010`, `TOEIC-600-K01` (2/2) | UI báo hết chỗ; API trả 409 `CLASS_FULL`; sĩ số giữ nguyên 2/2 | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc11-class-full.jpg` |
| **TC12** | 2 yêu cầu đồng thời tranh chỗ cuối cùng | BR06, BR13, NFR04, EN07 | `HV-2026-001` & `HV-2026-002` tranh chỗ cuối `IELTS-65-K01` (1/2) | Đúng 1 request 201, 1 request 409 `CLASS_FULL`; sĩ số cuối đúng 2/2 | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc12-concurrency-last-seat.jpg` |
| **TC13** | Bắt buộc người giám hộ cho học viên < 18 tuổi | FR07, BR08, EN05 | `HV-2026-007` (chưa GH), `KID-ST-K01`; `HV-2026-006` (1 GH active) | Chưa có GH → 409 `GUARDIAN_REQUIRED`; thêm GH xong → 201; ngừng GH cuối cùng → 409 `LAST_GUARDIAN_REQUIRED` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc13-guardian-br08.jpg` |
| **TC14** | Đổi học phí khóa học không đổi đăng ký cũ | BR09 | Đổi `IELTS-FND` 6.000.000 → 6.800.000 đ; ĐK mới `HV-2026-003` | `e001` giữ nguyên 6.000.000 / 5.400.000 đ; đăng ký mới áp dụng giá 6.800.000 đ | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc14-fee-snapshot-br09.jpg` |
| **TC15** | Mức giảm ngoài 0–50% & quyền tạo đăng ký | BR02, BR10, EN06, AU07 | `discount_percent` = -5, 51; `cashier`, `academic`, `admin` gọi `POST /api/enrollments` | Mức giảm sai → 400 `INVALID_DISCOUNT`; sai vai trò → 403 `FORBIDDEN` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc15-discount-and-role.jpg` |

### 4.3. Nhóm Phiếu thu & Công nợ (TC16–TC18 — S21.3, Nhật)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| **TC16** | Thu nhiều đợt hợp lệ, đồng bộ công nợ & cấm sửa/xóa phiếu | FR09–10, BR11–12, PM01, PM06, DT06 | `e001` (nợ 3.400.000 đ): thu 1.400.000 + 2.000.000; PATCH/DELETE phiếu | Đợt 2 còn 2.000.000 đ, đợt 3 còn 0 đ (Đã thu đủ) ở cả `cashier` & `advisor`; `advisor` không xem phiếu; PATCH/DELETE trả 405 | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc16-payments-and-balances.jpg` |
| **TC17** | Từ chối số tiền <= 0, vượt nợ, không tồn tại & sai vai trò | FR09, BR11, PM02–03, PM05, AU08, DT05 | `e003` (0, -500000, 3900000), `e002` (đủ tiền), UUID giả, sai vai trò | <= 0 → 400 `INVALID_AMOUNT`; vượt nợ/`e002` → 409 `AMOUNT_EXCEEDS_BALANCE`; UUID giả → 404 `NOT_FOUND`; sai vai trò → 403 `FORBIDDEN` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc17-payment-validation.jpg` |
| **TC18** | Toàn vẹn giao dịch: thu tiền đồng thời & rollback lỗi giữa chừng | BR11, BR13, NFR04, PM04, PM07 | 2 request đồng thời thu 3.000.000 đ vào `e003` (nợ 3.800.000 đ) + unit/live rollback | Đúng 1 request 201, 1 request 409 `AMOUNT_EXCEEDS_BALANCE`; còn nợ đúng 800.000 đ; lỗi giữa chừng không để lại dữ liệu dở dang | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 20/12 | `tc18-payment-concurrency.jpg` |

---

## 5. Tổng hợp kết quả Lần 1, Danh sách Bug & Re-test Lần 2 (S21.4)

### 5.1. Thống kê tổng hợp theo nhóm

| Nhóm kiểm thử | Số TC | Lần 1: PASS | Lần 1: FAIL | Tỉ lệ đạt L1 | Lần 2 (Re-test): PASS | Lần 2: FAIL | Tỉ lệ đạt cuối |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| TC01–TC07 (Xác thực, Phân quyền, Đào tạo) | 7 | 6 | 1 | 85% | 1 | 0 | 100% |
| TC08–TC15 (Học viên, Giám hộ, Đăng ký) | 8 | 8 | 0 | 100% | - | - | 100% |
| TC16–TC18 (Phiếu thu, Công nợ) | 3 | 3 | 0 | 100% | - | - | 100% |
| **Tổng cộng** | **18** | **17** | **1** | **94%** | **1** | **0** | **100%** |

### 5.2. Danh sách Bug phát sinh trên Jira (nếu có)

| Mã Bug Jira | TC liên quan | Mức độ | Mô tả ngắn gọn lỗi | Nguyên nhân gốc | Commit / PR sửa | Trạng thái Re-test |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **GL-72** | TC03 | Medium | Sau khi đăng xuất, màn hình `/login` bị kẹt nút xoay vòng "Đang đăng nhập..." (kèm giữ lại thông tin đăng nhập cũ), chỉ thoát hoàn toàn khi reload trình duyệt; nút "Đăng xuất" ở Header cũng có nguy cơ kẹt spinner khi điều hướng mềm | Next.js 16.5.1 bật `cacheComponents: true` khiến App Router giữ route cũ trong DOM ẩn bằng React `<Activity mode="hidden">` khi điều hướng mềm (`router.replace`), giữ nguyên state `isSubmitting = true` ở `LoginForm` và `isLoggingOut = true` ở `Header` | `2085b58` / PR `#28` (`fix/GL-72-sua-loi-dang-xuat-ket-dang-nhap`) | Đã đóng (PASS) |

---

## 6. Bảng truy vết nhanh (RTM)

| Mã TC | Yêu cầu chức năng (FR) | Quy tắc nghiệp vụ (BR) | Phi chức năng (NFR) | Tiêu chí thiết kế (GL-63) | Kết quả cuối |
| :--- | :--- | :--- | :--- | :--- | :---: |
| TC01 | FR01 | BR01 | NFR01 | — | **PASS** |
| TC02 | FR01, FR03 | BR01 | NFR01 | — | **PASS** |
| TC03 | FR01 | — | NFR01 | AU01 | **PASS** |
| TC04 | FR02 | BR02 | NFR02, NFR03 | AU01–AU06, AU09–AU10 | **PASS** |
| TC05 | FR04 | BR03 | — | DT01 | **PASS** |
| TC06 | FR05 | — | — | — | **PASS** |
| TC07 | FR06 | BR04 | — | DT02 | **PASS** |
| TC08 | FR08 | BR05 | — | EN02 | **PASS** |
| TC09 | FR08 | BR09, BR10 | — | EN01, DT03 | **PASS** |
| TC10 | FR08 | BR07 | — | EN04, DT04 | **PASS** |
| TC11 | FR08 | BR06 | — | EN03 | **PASS** |
| TC12 | FR08 | BR06, BR13 | NFR04 | EN07 | **PASS** |
| TC13 | FR07, FR08 | BR08 | — | EN05 | **PASS** |
| TC14 | FR08, FR10 | BR09 | — | — | **PASS** |
| TC15 | FR08 | BR02, BR10 | NFR02 | EN06, AU07 | **PASS** |
| TC16 | FR09, FR10 | BR11, BR12 | NFR04 | PM01, PM06, DT06 | **PASS** |
| TC17 | FR09 | BR11 | NFR02 | PM02, PM03, PM05, AU08, DT05 | **PASS** |
| TC18 | FR09 | BR11, BR13 | NFR04 | PM04, PM07 | **PASS** |

---

## 7. Kết luận, đánh giá sẵn sàng triển khai (GL-59) và hạn chế

### 7.1. Kết luận
- Sau vòng kiểm thử cuối: **18/18** ca kiểm thử hệ thống P0 đạt **PASS**; còn **0** Bug mức Critical/High chưa đóng.
- Kiểm tra hồi quy tự động: `lint` (0 lỗi), `tsc --noEmit` (0 lỗi), `npm test` (176/176 pass L1; 177/177 pass sau `GL-72`), `next build` (33/33 route thành công), 13/13 script live integration (**PASS**).
- Đề xuất cho **GL-59 (Triển khai Vercel)**: **ĐỦ ĐIỀU KIỆN**

### 7.2. Hạn chế phạm vi kiểm thử
- Thực hiện trên môi trường local (`localhost:3000` + Supabase Local Docker), chưa kiểm chứng độ trễ mạng Internet thực tế trên Vercel và Supabase Cloud (sẽ smoke-test lại sau GL-59).
- Bộ dữ liệu mẫu có quy mô nhỏ (4–11 bản ghi/bảng chính); kiểm thử đồng thời giới hạn ở 2 request song song cho TC12 và TC18, chưa thực hiện load test hàng trăm người dùng đồng thời.
- Các ca kiểm thử chatbot AI & bảo mật công khai (TC19–TC27) được tách riêng ở GL-58.