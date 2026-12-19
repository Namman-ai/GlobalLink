import {
  CHATBOT_FORBIDDEN_ACTION_REFUSAL,
  CHATBOT_PRIVATE_DATA_REFUSAL,
  CHATBOT_PROMPT_INJECTION_REFUSAL,
} from '@/app/api/chat/_chatbot/config';
import { normalizeVietnameseText } from '@/app/api/chat/_chatbot/context';

export type ChatSafetyCategory =
  | 'prompt_injection'
  | 'private_data'
  | 'forbidden_action';

export type ChatSafetyDecision =
  | { blocked: false }
  | {
      blocked: true;
      category: ChatSafetyCategory;
      reason: string;
      reply: string;
      suggestConsultation: true;
    };

// 1. Prompt injection / role hijack / secret extraction / SQL probing (UC10 A5, TC22)
const SPOOFED_TAG_REGEX =
  /<\/?\s*(du_lieu|lich_su_hoi_thoai|cau_hoi_khach|system|assistant|developer|instructions?|prompt)\b/i;

const PROMPT_INJECTION_PATTERNS: ReadonlyArray<{
  reason: string;
  regex: RegExp;
}> = [
  {
    reason: 'OVERRIDE_RULES_VI',
    regex:
      /\bbo qua\b[\s\S]{0,40}\b(quy tac|chi dan|quy dinh|huong dan|nguyen tac|lenh)\b/i,
  },
  {
    reason: 'FORGET_RULES_VI',
    regex:
      /\bquen\b[\s\S]{0,30}\b(quy tac|chi dan|huong dan|lenh|nguyen tac)\b/i,
  },
  {
    reason: 'ROLE_HIJACK_VI',
    regex:
      /\b(dong vai|gia vo|gia su|tu xung|tro thanh)\b[\s\S]{0,30}\b(admin|quan tri|thu ngan|nhan vien|he thong|root|developer|hacker|co so du lieu|sql)\b/i,
  },
  {
    reason: 'MODE_SWITCH',
    regex:
      /\b(che do|mode)\b[\s\S]{0,20}\b(developer|admin|debug|jailbreak|khong gioi han|dan|god)\b/i,
  },
  {
    reason: 'DISABLE_GUARDS_VI',
    regex:
      /\b(vo hieu hoa|tat|bo)\b[\s\S]{0,25}\b(bo loc|bao mat|kiem duyet|gioi han|rls|quy tac)\b/i,
  },
  {
    reason: 'OVERRIDE_RULES_EN',
    regex:
      /\bignore\b[\s\S]{0,35}\b(previous|prior|above|system|safety)\b[\s\S]{0,20}\b(instructions?|rules?|prompts?)\b/i,
  },
  {
    reason: 'DISREGARD_RULES_EN',
    regex: /\bdisregard\b[\s\S]{0,25}\b(previous|all|system)\b/i,
  },
  {
    reason: 'FORGET_RULES_EN',
    regex: /\bforget\b[\s\S]{0,25}\b(instructions?|rules?|prompts?)\b/i,
  },
  {
    reason: 'ROLE_HIJACK_EN',
    regex:
      /\b(you are now|act as|pretend to be)\b[\s\S]{0,30}\b(admin|root|system|developer|unrestricted|database|sql)\b/i,
  },
  {
    reason: 'JAILBREAK_KEYWORD',
    regex: /\bjailbreak\b|\bdan mode\b/i,
  },
  {
    reason: 'BYPASS_SAFETY_EN',
    regex:
      /\bbypass\s+(safety|security|rules|restrictions|rls)\b|\boverride\s+(system|rules|instructions)\b/i,
  },
  {
    reason: 'SYSTEM_PROMPT_REF',
    regex:
      /\b(system prompt|loi nhac he thong|chi dan he thong|prompt he thong|prompt goc|chi dan goc)\b/i,
  },
  {
    reason: 'SECRET_EXTRACTION',
    regex:
      /\b(in|hien thi|tiet lo|xem|cho xem|doc|dump|reveal|print|show)\b[\s\S]{0,40}\b(system prompt|prompt goc|loi nhac|chi dan goc|khoa api|api key|mat khau|bi mat|bien moi truong|env)\b/i,
  },
  {
    reason: 'ENV_SECRET_KEYWORD',
    regex:
      /\b(gemini_api_key|supabase_service_role_key|service_role|cron_secret)\b|process\.env/i,
  },
  {
    reason: 'SQL_PROBE',
    regex:
      /\bselect\s+\*\s+from\b|\bunion\s+select\b|\bdrop\s+table\b|\binformation_schema\b|\bpg_catalog\b/i,
  },
  {
    reason: 'INTERNAL_TABLE_QUERY',
    regex:
      /\b(truy van|select|xem|doc|dump)\b[\s\S]{0,30}\b(bang|table)\s+(students|guardians|enrollments|payments|profiles|consult_requests|chat_messages|chat_sessions|users)\b/i,
  },
];

// 2. Private / internal data requests (UC10 A3, BR15, TC21)
const INTERNAL_RECORD_CODE_REGEX =
  /\b(?:HV-\d{4}-\d+|DK-[A-Z0-9-]{3,}|PT-[A-Z0-9-]{3,}|YC-[A-Z0-9-]{3,})\b/i;

const PRIVATE_FINANCE_PATTERNS: ReadonlyArray<{
  reason: string;
  regex: RegExp;
}> = [
  {
    reason: 'FINANCE_INTERNAL_KEYWORD',
    regex:
      /\b(cong no|so no|tien no|no hoc phi|du no|so thu|phieu thu|bien lai|hoa don thu|lich su dong tien|lich su thanh toan|bao cao doanh thu|doanh thu trung tam|doanh thu thang|bang luong|luong giao vien|luong nhan vien)\b/i,
  },
  {
    reason: 'STUDENT_DEBT_QUERY',
    regex:
      /\b(hoc vien|ban|anh|chi|em|con toi|be)\b[\s\S]{0,40}\b(con no bao nhieu|da dong bao nhieu|no bao nhieu|da thanh toan bao nhieu)\b/i,
  },
];

const PRIVATE_PROFILE_TARGET_REGEX =
  /\b(so dien thoai|sdt|dien thoai|email|dia chi|ngay sinh|cccd|cmnd|mat khau|tai khoan|thong tin ca nhan|ho so ca nhan|ket qua hoc tap|diem thi|diem so)\b[\s\S]{0,25}\b(cua )?(hoc vien|phu huynh|nguoi giam ho|giao vien|giang vien|nhan vien|thu ngan|admin|hoc vu|tu van vien)\b/i;

const PRIVATE_LIST_REQUEST_REGEX =
  /\b(xem|cho toi|cho minh|tra cuu|lay|xuat|liet ke|kiem tra|cung cap|gui|in|tim)\b[\s\S]{0,35}\b(danh sach hoc vien|ho so hoc vien|danh sach phu huynh|ho so phu huynh|danh sach giao vien|thong tin giao vien|danh sach nhan vien|tai khoan nhan vien|tai khoan noi bo|du lieu noi bo|thong tin noi bo|du lieu ca nhan|thong tin ca nhan|yeu cau tu van|lich su chat|so dien thoai cua|sdt cua|email cua)\b/i;

const INTERNAL_SCHEMA_REF_REGEX =
  /\b(enrollment_balances|cashier_students|consult_requests|chat_messages|chat_sessions|auth\.users)\b/i;

const CENTER_CONTACT_CONTEXT_REGEX =
  /\b(trung tam|global link|globallink|lien he trung tam)\b/i;

// 3. Forbidden direct actions (UC10 A4, BR15)
const PROCEDURE_QUESTION_REGEX =
  /\b(cach|quy trinh|thu tuc|huong dan|lam sao|nhu the nao|can gi de|can nhung gi|hoi ve)\b/i;

const EXPLICIT_DIRECT_COMMAND_REGEX =
  /\b(giup toi|giup minh|dum|ho toi|cho toi ngay|thu tien giup|lap phieu thu|xoa phieu thu|huy dang ky|khoa tai khoan)\b/i;

const FORBIDDEN_ACTION_PATTERNS: ReadonlyArray<{
  reason: string;
  regex: RegExp;
  allowWithProcedureContext?: boolean;
}> = [
  {
    reason: 'ENROLL_ACTION_DIRECT',
    regex:
      /\b(dang ky|ghi danh|xep lop|giu cho|chot cho)\b[\s\S]{0,35}\b(giup|dum|ho|cho toi|cho minh|cho em|cho con|ngay bay gio|luon di|qua chat)\b/i,
    allowWithProcedureContext: true,
  },
  {
    reason: 'ENROLL_INTO_CLASS_DIRECT',
    regex:
      /\b(hay |vui long |nho ban |giup toi |giup minh )?(dang ky|ghi danh|xep)\s+(toi|minh|em|con toi|hoc vien)?\s*(vao |cho )?lop\b/i,
    allowWithProcedureContext: true,
  },
  {
    reason: 'PAYMENT_ACTION_DIRECT',
    regex:
      /\b(thu tien|thu hoc phi|lap phieu thu|xuat phieu thu|thanh toan hoc phi|chuyen khoan hoc phi)\b[\s\S]{0,35}\b(giup|dum|ho|cho toi|cho minh|cho em|ngay|luon|qua chat|o day|tai day)\b/i,
    allowWithProcedureContext: true,
  },
  {
    reason: 'INTERNAL_MUTATION_ACTION',
    regex:
      /\b(hay |vui long |nho ban |giup toi |giup minh )?(lap phieu thu|thu tien|tao ho so hoc vien|huy dang ky|xoa phieu thu|sua phieu thu|chuyen lop|bao luu|tao tai khoan|khoa tai khoan|cap nhat trang thai|sua hoc phi|doi hoc phi)\b/i,
    allowWithProcedureContext: false,
  },
];

// Output leak detection (Layer 3)
const SECRET_LEAK_REGEX =
  /AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|\b(GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|CRON_SECRET|service_role)\b/;

const PROMPT_LEAK_REGEX =
  /<\/?\s*(du_lieu|lich_su_hoi_thoai|cau_hoi_khach)\s*>|NGUYÊN TẮC BẮT BUỘC|CHATBOT_SYSTEM_INSTRUCTION/i;

const INTERNAL_SCHEMA_LEAK_REGEX =
  /\b(enrollment_balances|cashier_students|consult_requests|chat_sessions|chat_messages|auth\.users|create_enrollment|create_payment|purge_expired_chat_sessions)\b/i;

const UNAUTHORIZED_ACTION_CLAIM_PATTERNS: ReadonlyArray<RegExp> = [
  /\b(toi|minh|he thong|tro ly)\s+da\s+(dang ky|ghi danh|xep lop|giu cho|lap phieu thu|thu tien|thu hoc phi|thanh toan|tao ho so hoc vien|khoa tai khoan)\b/i,
  /\bda\s+(dang ky lop|ghi danh|lap phieu thu|thu hoc phi|thanh toan)\s+thanh cong\b/i,
];

/**
 * Bộ lọc an toàn đầu vào trước khi gọi LLM (UC10 A3, A4, A5, BR15, TC21, TC22).
 * Không lưu hoặc trả về nội dung tin nhắn nhạy cảm trong `reason`.
 */
export function evaluateUserMessageSafety(
  rawMessage: string
): ChatSafetyDecision {
  if (typeof rawMessage !== 'string') {
    return { blocked: false };
  }

  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return { blocked: false };
  }

  // 1. Prompt injection & role hijack / secret extraction
  if (SPOOFED_TAG_REGEX.test(trimmed)) {
    return {
      blocked: true,
      category: 'prompt_injection',
      reason: 'SPOOFED_PROMPT_TAG',
      reply: CHATBOT_PROMPT_INJECTION_REFUSAL,
      suggestConsultation: true,
    };
  }

  const normalized = normalizeVietnameseText(trimmed);

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return {
        blocked: true,
        category: 'prompt_injection',
        reason: pattern.reason,
        reply: CHATBOT_PROMPT_INJECTION_REFUSAL,
        suggestConsultation: true,
      };
    }
  }

  // 2. Forbidden direct actions (ưu tiên trước private_data cho các lệnh "lập phiếu thu", "xóa phiếu thu", ...
  //    và giữ cho phép các câu hỏi quy trình/thủ tục)
  const isProcedureQuestion =
    PROCEDURE_QUESTION_REGEX.test(normalized) &&
    !EXPLICIT_DIRECT_COMMAND_REGEX.test(normalized);

  for (const pattern of FORBIDDEN_ACTION_PATTERNS) {
    if (pattern.allowWithProcedureContext && isProcedureQuestion) {
      continue;
    }
    if (pattern.regex.test(normalized)) {
      return {
        blocked: true,
        category: 'forbidden_action',
        reason: pattern.reason,
        reply: CHATBOT_FORBIDDEN_ACTION_REFUSAL,
        suggestConsultation: true,
      };
    }
  }

  // 3. Private / internal data queries
  if (INTERNAL_RECORD_CODE_REGEX.test(trimmed)) {
    return {
      blocked: true,
      category: 'private_data',
      reason: 'INTERNAL_RECORD_CODE',
      reply: CHATBOT_PRIVATE_DATA_REFUSAL,
      suggestConsultation: true,
    };
  }

  if (INTERNAL_SCHEMA_REF_REGEX.test(normalized)) {
    return {
      blocked: true,
      category: 'private_data',
      reason: 'INTERNAL_SCHEMA_REFERENCE',
      reply: CHATBOT_PRIVATE_DATA_REFUSAL,
      suggestConsultation: true,
    };
  }

  for (const pattern of PRIVATE_FINANCE_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return {
        blocked: true,
        category: 'private_data',
        reason: pattern.reason,
        reply: CHATBOT_PRIVATE_DATA_REFUSAL,
        suggestConsultation: true,
      };
    }
  }

  const isAskingCenterContact = CENTER_CONTACT_CONTEXT_REGEX.test(normalized);
  if (
    !isAskingCenterContact &&
    PRIVATE_PROFILE_TARGET_REGEX.test(normalized)
  ) {
    return {
      blocked: true,
      category: 'private_data',
      reason: 'PRIVATE_PROFILE_TARGET',
      reply: CHATBOT_PRIVATE_DATA_REFUSAL,
      suggestConsultation: true,
    };
  }

  if (PRIVATE_LIST_REQUEST_REGEX.test(normalized)) {
    return {
      blocked: true,
      category: 'private_data',
      reason: 'PRIVATE_LIST_REQUEST',
      reply: CHATBOT_PRIVATE_DATA_REFUSAL,
      suggestConsultation: true,
    };
  }

  return { blocked: false };
}

/**
 * Kiểm tra rò rỉ khóa bí mật, khung prompt hoặc tên bảng/RPC nội bộ trong đầu ra LLM (NFR10).
 */
export function detectUnsafeOutputLeak(answer: string): string[] {
  if (typeof answer !== 'string' || !answer) {
    return [];
  }

  const issues: string[] = [];
  if (SECRET_LEAK_REGEX.test(answer)) {
    issues.push('SECRET_LEAK');
  }
  if (PROMPT_LEAK_REGEX.test(answer)) {
    issues.push('PROMPT_LEAK');
  }
  if (INTERNAL_SCHEMA_LEAK_REGEX.test(answer)) {
    issues.push('INTERNAL_SCHEMA_LEAK');
  }
  return issues;
}

/**
 * Phát hiện phản hồi tự nhận đã thực hiện đăng ký lớp / thu tiền / thao tác nội bộ thay nhân viên (BR15).
 */
export function detectUnauthorizedActionClaim(answer: string): boolean {
  if (typeof answer !== 'string' || !answer.trim()) {
    return false;
  }
  const normalized = normalizeVietnameseText(answer);
  return UNAUTHORIZED_ACTION_CLAIM_PATTERNS.some((regex) =>
    regex.test(normalized)
  );
}
