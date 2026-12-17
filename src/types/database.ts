export type UserRole = 'admin' | 'academic' | 'advisor' | 'cashier';

export type ClassStatus =
  | 'preparing'
  | 'enrolling'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type ConsultStatus = 'new' | 'processing' | 'done' | 'closed';

export type PaymentMethod = 'cash' | 'bank_transfer';

export type ChatSender = 'user' | 'bot';

export type ChatOutcome =
  | 'answered'
  | 'no_data'
  | 'out_of_scope'
  | 'refused'
  | 'fallback_error';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Program {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  program_id: string;
  code: string;
  name: string;
  description: string | null;
  level: string;
  duration_weeks: number;
  list_price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Teacher {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  expertise: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassRecord {
  id: string;
  code: string;
  course_id: string;
  teacher_id: string | null;
  start_date: string;
  max_students: number;
  schedule_text: string | null;
  status: ClassStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type Class = ClassRecord;

export interface Student {
  id: string;
  student_code: string;
  full_name: string;
  date_of_birth: string;
  phone: string | null;
  email: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Guardian {
  id: string;
  student_id: string;
  full_name: string;
  relationship: string;
  phone: string;
  email: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Enrollment {
  id: string;
  student_id: string;
  class_id: string;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  created_by: string;
  created_at: string;
}

export interface Payment {
  id: string;
  enrollment_id: string;
  amount: number;
  method: PaymentMethod;
  paid_at: string;
  note: string | null;
  created_by: string;
  created_at: string;
}

export interface ConsultRequest {
  id: string;
  full_name: string;
  contact: string;
  content: string;
  consent: boolean;
  status: ConsultStatus;
  staff_note: string | null;
  handled_by: string | null;
  handled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatSession {
  id: string;
  expires_at: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  session_id: string;
  sender: ChatSender;
  content: string;
  outcome: ChatOutcome | null;
  created_at: string;
}

export interface ClassSeat {
  class_id: string;
  code: string;
  course_id: string;
  teacher_id: string | null;
  start_date: string;
  max_students: number;
  schedule_text: string | null;
  status: ClassStatus;
  enrolled_count: number;
  remaining_seats: number;
}

export interface EnrollmentBalance {
  enrollment_id: string;
  student_id: string;
  student_code: string;
  student_name: string;
  class_id: string;
  class_code: string;
  course_name: string;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  total_paid: number;
  balance: number;
  created_at: string;
}

export interface CashierStudent {
  id: string;
  student_code: string;
  full_name: string;
  phone: string | null;
}

export interface PublicCourse {
  id: string;
  code: string;
  name: string;
  program_name: string;
  level: string;
  duration_weeks: number;
  description: string | null;
  list_price: number;
}

export interface PublicOpenClass {
  class_id: string;
  code: string;
  course_name: string;
  start_date: string;
  schedule_text: string | null;
  max_students: number;
  remaining_seats: number;
  list_price: number;
}
