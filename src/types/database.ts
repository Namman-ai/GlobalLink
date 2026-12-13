export type UserRole = 'admin' | 'consultant' | 'cashier' | 'teacher';

export type CourseLevel =
  | 'beginner'
  | 'elementary'
  | 'intermediate'
  | 'upper_intermediate'
  | 'advanced'
  | 'ielts'
  | 'toeic';

export type ClassStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';

export type EnrollmentStatus = 'pending' | 'active' | 'completed' | 'dropped';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'partial'
  | 'refunded'
  | 'cancelled';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'ewallet';

export type ConsultationStatus =
  | 'new'
  | 'contacted'
  | 'scheduled'
  | 'converted'
  | 'closed';

export type ConsultationSource =
  | 'website_chat'
  | 'phone'
  | 'walk_in'
  | 'referral';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Teacher {
  id: string;
  user_id?: string | null;
  full_name: string;
  email: string;
  phone?: string | null;
  specialization?: string | null;
  bio?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  level: CourseLevel;
  duration_weeks: number;
  total_sessions: number;
  tuition_fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Class {
  id: string;
  course_id: string;
  teacher_id?: string | null;
  code: string;
  name: string;
  room?: string | null;
  schedule: string;
  start_date: string;
  end_date?: string | null;
  max_students: number;
  status: ClassStatus;
  created_at: string;
  updated_at: string;
}

export interface Student {
  id: string;
  student_code: string;
  full_name: string;
  date_of_birth?: string | null;
  phone: string;
  email?: string | null;
  parent_name?: string | null;
  parent_phone?: string | null;
  address?: string | null;
  english_level?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Enrollment {
  id: string;
  student_id: string;
  class_id: string;
  enrolled_by?: string | null;
  enrolled_at: string;
  status: EnrollmentStatus;
  tuition_fee: number;
  discount_amount: number;
  final_fee: number;
  notes?: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  enrollment_id: string;
  student_id: string;
  cashier_id?: string | null;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  receipt_number?: string | null;
  paid_at?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface Consultation {
  id: string;
  full_name: string;
  phone: string;
  email?: string | null;
  interested_course_id?: string | null;
  source: ConsultationSource;
  status: ConsultationStatus;
  assigned_to?: string | null;
  ai_summary?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}
