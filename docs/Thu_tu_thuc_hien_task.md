# THỨ TỰ THỰC HIỆN CÁC TASK – ĐỒ ÁN GLOBAL LINK

Tài liệu này tổng hợp hiện trạng dự án và đề xuất **thứ tự thực hiện hợp lý** cho các ticket còn lại dựa trên tài liệu trong `docs/` (`GL-61`, `GL-62`, `GL-63`, `GL-64`, `GL-43`, `Phan_chia_task.md`) và hiện trạng mã nguồn thực tế.

---

## 1. Tổng quan hiện trạng dự án

Trong tổng số **43 ticket** của toàn bộ backlog (`GL-28` đến `GL-70`):

- **Đã hoàn tất (24/40 ticket trong Sprint):**
  - **Tài liệu (E8):** `GL-61` ([S25] Tài liệu yêu cầu), `GL-62` ([S26] Đặc tả Use Case, Activity, Sequence), `GL-63` ([S27] Thiết kế dữ liệu, phân quyền, kiến trúc), `GL-64` ([S28] Wireframe giao diện).
  - **Kỹ thuật:**
    - `GL-28` ([T01] Khởi tạo hạ tầng dự án – Next.js, TypeScript, Tailwind, Supabase).
    - `GL-29` ([S01] Đăng nhập, đăng xuất theo vai trò – `src/services/auth.service.ts`, `/api/auth/login`, `/api/auth/logout`, `src/app/(auth)/login/page.tsx`, `src/components/auth/LoginForm.tsx`, nối đăng xuất thật ở `src/components/layout/Header.tsx`, sửa nhãn thành *"nhân viên học vụ"*, đã kiểm thử unit `tests/auth-login.test.ts` & live end-to-end trên Supabase local qua `tests/auth-login-live-integration.mjs`).
    - `GL-30` ([S02] Phân quyền API và RLS – `supabase/migrations/20261218100000_gl30_rls_and_internal_views.sql` bật RLS/Policy cho 12 bảng và 3 view nội bộ `cashier_students`, `class_seats`, `enrollment_balances`; hoàn thiện `permissions.ts`, `session.ts`, `proxy.ts`, `/api/me`, gắn guard `401`/`403` cho các API nội bộ, tắt `enable_signup` trong `supabase/config.jsonc`, đã kiểm thử unit & live trên Supabase local).
    - `GL-32` ([T05] Schema, ràng buộc, migration – `supabase/migrations/20261217105500_initial_schema.sql` với 12 bảng, trigger và chỉ mục).
    - `GL-33` ([T06] Khung giao diện và điều hướng theo vai trò – nối phiên đăng nhập thật vào `src/app/(dashboard)/layout.tsx` qua `resolveSession` và `DashboardShell`, hoàn thiện `Sidebar` (responsive drawer mobile + tách mục `Danh sách phiếu thu`), `Header` (breadcrumb theo route + tên/vai trò thật), `/forbidden` (trỏ về `DEFAULT_ROUTE_BY_ROLE`), đồng bộ `src/app/page.tsx` và bộ thành phần UI dùng chung tại `src/components/ui/`; đã chạy đạt unit test `tests/dashboard-shell.test.ts` (toàn bộ 37/37 test), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung sẵn kịch bản live integration `tests/dashboard-shell-live-integration.mjs` để chạy khi có Supabase local).
    - `GL-34` ([S04] Quản lý chương trình và khóa học – bổ sung mã lỗi `CONFLICT` (409) ở `src/types/api.ts` và `src/lib/api/errors.ts`, hoàn thiện `src/services/catalog.service.ts`, 4 route `/api/programs`, `/api/programs/[id]`, `/api/courses`, `/api/courses/[id]` không có `DELETE` theo BR03, giữ đúng quyền `catalogRead`/`catalogWrite` và bảo vệ RLS `admin` không truy vấn `enrollments`; hoàn thiện giao diện `/courses` tại `src/components/catalog/*` với danh sách Khóa học/Chương trình, tìm kiếm/lọc/phân trang, chi tiết, thêm/sửa, xác nhận đổi học phí BR09, ngừng hoạt động/kích hoạt lại BR03, cảnh báo rời biểu mẫu; đã chạy đạt unit test `tests/catalog.test.ts` (43/43 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và kiểm thử live trên Supabase local qua `npx -y supabase db reset`, `npm run seed`, `tests/catalog-live-integration.mjs` và hồi quy `tests/rls-live-integration.mjs`).
    - `GL-35` ([S05] Quản lý giáo viên – hoàn thiện `src/services/teachers.service.ts` với kiểm tra đầu vào, chuẩn hóa dữ liệu, ánh xạ lỗi DB, đếm lớp phụ trách theo batch và chi tiết lớp được gán; hoàn thiện 2 route `/api/teachers` (`GET`, `POST`) và `/api/teachers/[id]` (`GET`, `PATCH`) không có `DELETE`, giữ đúng quyền `catalogRead`/`catalogWrite`; hoàn thiện giao diện `/teachers` tại `src/components/teachers/*` (`TeachersWorkspace`, `TeacherDetailView`, `TeacherForm`) với tìm kiếm/lọc trạng thái làm việc/phân trang, chi tiết giáo viên và danh sách lớp phụ trách, thêm/sửa, đổi trạng thái Đang làm việc/Đã nghỉ có xác nhận và cảnh báo rời biểu mẫu chưa lưu; đã chạy đạt unit test `tests/teachers.test.ts` (50/50 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung kịch bản `tests/teachers-live-integration.mjs`).
    - `GL-36` ([S06] Mở và cập nhật lớp học – hoàn thiện `src/services/classes.service.ts` truy vấn sĩ số qua view `class_seats`, gộp batch khóa học/giáo viên, bảo vệ RLS `admin` không truy vấn `enrollments`, kiểm tra đầu vào, quy tắc chuyển trạng thái bảng 2.5.1/BR04 (`TEACHER_REQUIRED`, `INVALID_STATUS_TRANSITION`, `CLASS_HAS_ENROLLMENTS`, `MAX_STUDENTS_BELOW_ENROLLED`) và ánh xạ lỗi trigger `enforce_class_status`; hoàn thiện 3 route `/api/classes` (`GET`, `POST`), `/api/classes/[id]` (`GET`, `PATCH`) và `/api/classes/[id]/status` (`POST`) không có `DELETE`, giữ đúng quyền `catalogRead`/`catalogWrite`; hoàn thiện giao diện `/classes` tại `src/components/classes/*` (`ClassesWorkspace`, `ClassDetailView`, `ClassForm`) bám wireframe `M04` với tìm kiếm/lọc khóa học & trạng thái/phân trang, chi tiết sĩ số và danh sách học viên đăng ký, tạo/sửa lớp và xác nhận chuyển trạng thái; đã chạy đạt unit test `tests/classes.test.ts` (72/72 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung kịch bản `tests/classes-live-integration.mjs`).
    - `GL-37` ([S07] Hồ sơ học viên – hoàn thiện `src/services/students.service.ts` với kiểm tra đầu vào/ngày sinh lịch thực, chuẩn hóa dữ liệu, tự sinh mã `HV-YYYY-NNN` khi bỏ trống, ánh xạ lỗi DB (`CONFLICT` mã học viên), lọc nhóm tuổi BR08 (`getAdultCutoffDateInVietnam`), đếm batch người giám hộ & lớp đã đăng ký, áp dụng đúng 3 mức quyền (Tư vấn CRUD, Học vụ xem đầy đủ, Thu ngân chỉ truy vấn view `cashier_students` 4 cột `id, student_code, full_name, phone` và chặn lọc tuổi); hoàn thiện 2 route `/api/students` (`GET`, `POST`) và `/api/students/[id]` (`GET`, `PATCH`) không có `DELETE`, giữ nguyên route `guardians` cho `GL-38`; hoàn thiện giao diện `/students` tại `src/components/students/*` (`StudentsWorkspace`, `StudentDetailView`, `StudentForm`) phân tách rõ giao diện Tra cứu giới hạn cho Thu ngân và Hồ sơ đầy đủ kèm cảnh báo BR08 cho Tư vấn/Học vụ; đã chạy đạt unit test `tests/students.test.ts` (58/58 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung kịch bản `tests/students-live-integration.mjs`).
    - `GL-38` ([S08] Phụ huynh, người giám hộ – hoàn thiện `src/services/guardians.service.ts` với kiểm tra đầu vào (`full_name`, `relationship`, `phone` bắt buộc 9–15 chữ số, `email`, `is_active`), khóa đổi `student_id`, ánh xạ lỗi DB (`LAST_GUARDIAN_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`), kiểm tra BR08 (chặn ngừng liên hệ người giám hộ đang hoạt động duy nhất của học viên dưới 18 tuổi đã đăng ký lớp) và phân quyền Tư vấn (xem/tạo/sửa) – Học vụ (chỉ xem); hoàn thiện 2 route `/api/students/[id]/guardians` (`GET`, `POST`) và `/api/guardians/[id]` (`GET`, `PATCH`) không có `DELETE`; hoàn thiện giao diện `GuardianForm`, nâng cấp `StudentDetailView`, `StudentsWorkspace` và thêm tùy chọn nhập người giám hộ kèm hồ sơ học viên dưới 18 tuổi ở `StudentForm` bám wireframe Figma `M05`; đã chạy đạt unit test `tests/guardians.test.ts`, `lint`, `tsc --noEmit`, `next build` và bổ sung kịch bản `tests/guardians-live-integration.mjs`).
    - `GL-39` ([S09] Đăng ký lớp – `create_enrollment` RPC, `/api/enrollments`, `enrollments.service.ts` và unit/integration test; subtask `S09.4` kiểm thử tranh chỗ TC12 đã chạy đạt trên Supabase local). *(Lưu ý: vẫn còn subtask `S09.5` đối chiếu tài liệu được xếp vào Giai đoạn 5).*
    - `GL-40` ([S10] Màn hình đăng ký lớp và danh sách đăng ký – mở rộng `src/services/enrollments.service.ts` với `listEnrollmentsWithDetails` và `getEnrollmentById` tách rõ phạm vi `advisor`/`academic`/`cashier` (NFR03), giữ nguyên `createEnrollmentWithChecks` và `listEnrollments`; hoàn thiện `GET`/`POST /api/enrollments` (không có `PATCH`/`DELETE`) và bổ sung `GET /api/enrollments/[id]`; hoàn thiện giao diện `/enrollments` và `/enrollments/new` tại `src/components/enrollments/*` (`EnrollmentsWorkspace`, `EnrollmentDetailView`, `NewEnrollmentFlow`, `enrollment-flow.ts`, `format.ts`) bám wireframe Figma `M06` với 3 cách vào (từ lớp, từ hồ sơ học viên, độc lập), tạo nhanh học viên/bổ sung người giám hộ tại chỗ (BR08), tính thử mức giảm 0–50% (BR10), xử lý tranh chỗ cuối `CLASS_FULL` & đối chiếu mất phản hồi; nối liên kết ngữ cảnh từ `ClassDetailView` và `StudentDetailView`; đã chạy đạt unit test `tests/enrollments-ui.test.ts` (101/101 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung kịch bản `tests/enrollments-ui-live-integration.mjs`).
    - `GL-41` ([S11] Lập phiếu thu – bổ sung migration `supabase/migrations/20261218110000_create_payment_rpc.sql` tạo hàm RPC `create_payment` (`SECURITY DEFINER`, kiểm tra vai trò `cashier` & `is_active`, khóa dòng `enrollments` bằng `SELECT ... FOR UPDATE`, kiểm tra `INVALID_AMOUNT` / `AMOUNT_EXCEEDS_BALANCE` trong 1 giao dịch và khóa ghi trực tiếp bảng `payments` theo BR11–BR13); hoàn thiện `src/services/payments.service.ts`, `GET`/`POST /api/payments` và `GET /api/payments/[id]` (không có `PUT`/`PATCH`/`DELETE` theo BR12); hoàn thiện giao diện `/payments` và `/payments/new` tại `src/components/payments/*` (`NewPaymentFlow`, `PaymentsWorkspace`, `PaymentDetailView`, `payment-flow.ts`, `format.ts`) bám wireframe Figma `M07` (luồng 3 bước, xác nhận trước khi ghi, xử lý dư nợ vừa thay đổi/mất phản hồi đối chiếu/rời biểu mẫu chưa lưu, in phiếu thu, sổ phiếu thu & tổng hợp theo phương thức) và nối liên kết ngữ cảnh từ `StudentDetailView` & `EnrollmentDetailView`; đã chạy đạt unit test `tests/payments.test.ts` (110/110 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và kiểm thử live trên Supabase local qua `npx -y supabase db reset`, `npm run seed`, `tests/payments-live-integration.mjs` và hồi quy `tests/rls-live-integration.mjs`).
    - `GL-42` ([S12] Tra cứu công nợ – hoàn thiện `src/services/balances.service.ts` đọc view `enrollment_balances` & `cashier_students` (không dùng `createAdminClient`, không chạm bảng gốc `students`/`guardians`), phân tách chặt quyền `cashier` (xem lịch sử phiếu thu đã lập) vs `advisor` (chỉ xem công nợ, không truy vấn bảng `payments` theo AU04/AU05), hỗ trợ gộp theo học viên / theo từng đăng ký, lọc theo tìm kiếm (`HV`, họ tên, SĐT, `DK-...`, lớp/khóa học), lớp, 5 mức trạng thái (`all`/`outstanding`/`unpaid`/`partial`/`paid`), 4 cách sắp xếp, `facets.classes`, phân trang và xuất CSV an toàn (BOM UTF-8 + chống formula injection); hoàn thiện 2 route chỉ đọc `GET /api/balances` và `GET /api/balances/[id]`; hoàn thiện giao diện `/balances` tại `src/components/balances/*` (`BalancesWorkspace`, `StudentBalanceView`, `BalanceDetailView`, `format.ts`) bám wireframe Figma `M07` (khung `93:654`, `38:338`, `38:1024`, `39:4734`, `38:1768`) và nối liên kết ngữ cảnh từ `StudentDetailView`, `EnrollmentDetailView`, `NewEnrollmentFlow`, `PaymentDetailView`; đã chạy đạt unit test `tests/balances.test.ts` (117/117 toàn suite), `lint`, `tsc --noEmit`, `next build` và kiểm thử live trên Supabase local qua `npx -y supabase db reset`, `npm run seed`, `tests/balances-live-integration.mjs` cùng hồi quy `tests/payments-live-integration.mjs` và `tests/rls-live-integration.mjs`).
    - `GL-43` ([T07] Spike gọi Gemini từ API route – sử dụng `gemini-3.5-flash-lite` trong `/api/chat`).
    - `GL-44` ([S13] View công khai cho chatbot – `public_courses`, `public_open_classes` và khóa quyền đọc bảng gốc của `anon`).
    - `GL-45` ([S14] Chatbot API hỏi đáp bằng Gemini – hoàn thiện kiểm tra đầu vào (`1..500` ký tự, `sessionId` UUID, `recentHistory`) trong `src/app/api/chat/_chatbot/validate.ts`; phân loại câu hỏi theo chủ đề và truy vấn chỉ hai view công khai `public_courses` & `public_open_classes` qua `createPublicClient()` (`anon`) trong `_chatbot/context.ts`; system prompt tiếng Việt chuẩn BR14/BR15/BR16/UC10, dựng `<du_lieu>`/`<lich_su_hoi_thoai>`/`<cau_hoi_khach>` chống thoát thẻ và gọi `@google/genai` (`gemini-3.5-flash-lite`, `temperature: 0.2`, `timeout: 10s`, JSON schema 4 trạng thái `answered`/`no_data`/`out_of_scope`/`refused`) trong `_chatbot/gemini.ts`; kiểm tra fallback/độ dài trong `_chatbot/verify.ts` và điều phối qua `_chatbot/handler.ts` + `POST /api/chat` (`Cache-Control: no-store`); giữ nguyên `session.ts` cho `GL-49` và `ChatWidget.tsx` cho `GL-46`; đã chạy đạt unit test `tests/chatbot.test.ts` kèm bộ 10 câu hỏi chéo `S14.4` (78/78 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và bổ sung kịch bản `tests/chatbot-live-integration.mjs`).
    - `GL-46` ([S15] Khung chat trên giao diện – tách mô-đun logic client thuần túy `src/components/chat/chat-client.ts` (quản lý `sessionId` UUID v4 & lưu hội thoại `localStorage` hết hạn sau 30 ngày theo BR18, kiểm tra độ dài 1–500 ký tự A6, gửi `recentHistory` tối đa 4 lượt gần nhất chuẩn hóa cho `GL-45`, xử lý đủ 4 trạng thái phản hồi `answered`/`no_data`/`out_of_scope`/`refused` + `fallback_error`, phân loại lỗi `400`/`429`/`5xx`/timeout/mạng và giữ nguyên nội dung đang soạn khi gửi lỗi); nâng cấp `src/components/chat/ChatWidget.tsx` bám wireframe Figma `M00 / Tư vấn AI` trên hệ màu `blue-600`/`slate`, hiển thị cố định thông báo lưu hội thoại 30 ngày & không nhập thông tin cá nhân trước khi chat (BR18), liên kết nhanh `Liên hệ nhân viên →` / `Đến biểu mẫu tư vấn →` sang `/tu-van`, nút tạo cuộc trò chuyện mới và bố cục responsive NFR09 trên `/` và `/tu-van`; giữ nguyên `session.ts` cho `GL-49`; đã chạy đạt unit test `tests/chat-widget.test.ts` (86/86 toàn suite), `lint`, `tsc --noEmit`, `next build`).
    - `GL-50` ([S19] Biểu mẫu gửi yêu cầu tư vấn – hoàn thiện `src/services/consultations.service.ts` với kiểm tra đầu vào hai chế độ biểu mẫu/API, bắt buộc `consent = true` theo BR18, trường ẩn chống bot `honeypot`, giới hạn tần suất theo IP và ánh xạ lỗi DB không lộ quyền `service_role`; hoàn thiện `POST /api/consultations` dùng `createPublicClient()` (`anon`) giữ nguyên `GET` cho `GL-51`; hoàn thiện trang công khai `/tu-van` (`src/app/tu-van/page.tsx`) và `src/components/consultations/PublicConsultationForm.tsx` bám wireframe Figma `M00 / Liên hệ tư vấn` kèm đủ 4 trạng thái gửi/thành công/lỗi/quá thời gian chờ; đã chạy đạt unit test `tests/consultations.test.ts` (64/64 toàn suite), `lint`, `tsc --noEmit`, `next build` (32/32 route) và kiểm thử live trên Supabase local qua `npx -y supabase db reset`, `npm run seed`, `tests/consultations-live-integration.mjs` và hồi quy `tests/rls-live-integration.mjs`).
    - `GL-52` ([T08] Tài khoản mẫu và dữ liệu mẫu – `scripts/seed-data.mjs`, `scripts/seed.mjs`, `supabase/seed.sql` và kiểm thử `tests/seed.test.ts` / `tests/seed-live-integration.mjs` tạo idempotent 4 tài khoản mẫu `admin`, `academic`, `advisor`, `cashier` và dữ liệu mẫu đầy đủ nghiệp vụ; đã kiểm thử unit & live trên Supabase local qua `supabase db reset`, `npm run seed` 2 lần và `tests/seed-live-integration.mjs`).
- **Chưa triển khai (16 ticket trong Sprint 2 + 3 ticket Backlog P2):**
  - Các service, API route và giao diện nghiệp vụ (`accounts`, `consultations` phần xử lý nội bộ `GL-51`) hiện mới là placeholder/scaffold (các route API nội bộ đã có sẵn guard `401`/`403` và khung giao diện dashboard đã nối phiên thật từ `GL-33`); phần chatbot còn lại gồm đối chiếu dữ liệu thật ở `_chatbot/verify.ts` (`GL-47`), lưu hội thoại 30 ngày ở `_chatbot/session.ts` (`GL-49`) và rate-limit/an toàn nâng cao (`GL-48`).

---

## 2. Thứ tự thực hiện chi tiết (16 ticket còn lại)

### Giai đoạn 1 — Nền tảng mở khóa (Đã hoàn tất)

*Toàn bộ các ticket nền tảng (`GL-29`, `GL-30`, `GL-33`, `GL-52`) đã hoàn tất, nối phiên đăng nhập thật vào khung dashboard và hoàn thiện bộ UI dùng chung (`src/components/ui/`), mở khóa toàn bộ các luồng nghiệp vụ Giai đoạn 2–3.*

---

### Giai đoạn 2 — Nghiệp vụ lõi Sprint 1 (Đã hoàn tất toàn bộ Luồng A, Luồng B và Luồng C)

*Toàn bộ các luồng nghiệp vụ Sprint 1 (`GL-34`, `GL-35`, `GL-36`, `GL-37`, `GL-38`, `GL-39`, `GL-40`, `GL-43`, `GL-44`, `GL-45`, `GL-46`, `GL-50`) đã hoàn tất.*

#### Luồng A — Đào tạo (Epic E2) *(Đã hoàn tất toàn bộ `GL-34`, `GL-35`, `GL-36`)*

*Toàn bộ danh mục Chương trình, Khóa học, Giáo viên và Lớp học đã cấp dữ liệu hoàn chỉnh cho luồng Đăng ký lớp (`GL-40`).*

#### Luồng B — Học viên & Đăng ký lớp (Epic E3 → E4) *(Đã hoàn tất toàn bộ `GL-37`, `GL-38`, `GL-39`, `GL-40`)*

*Hồ sơ học viên, người giám hộ, đăng ký lớp RPC và giao diện danh sách/chi tiết/tạo đăng ký `/enrollments`, `/enrollments/new` đã hoàn tất.*

#### Luồng C — Chatbot & Yêu cầu tư vấn công khai (Epic E6 - Sprint 1) *(Đã hoàn tất toàn bộ `GL-43`, `GL-44`, `GL-45`, `GL-46`, `GL-50`)*

*Khung chat công khai trên `/` và `/tu-van` cùng API hỏi đáp Gemini và biểu mẫu yêu cầu tư vấn đã sẵn sàng cho giai đoạn kiểm thử và hoàn thiện bảo mật/lưu trữ Sprint 2.*

---

### Giai đoạn 3 — Thu học phí, Quản trị P1 & Hoàn thiện Chatbot (Đầu Sprint 2)

*Mục tiêu: Hoàn thành các chức năng quản trị P1 và gia cố an toàn/lưu trữ cho chatbot. (`GL-41`, `GL-42` đã hoàn tất — toàn bộ luồng nghiệp vụ P0 đã sẵn sàng).*

| Thứ tự | Mã Jira | Mã tạm | Tên task | Sprint | Phụ trách | Phụ thuộc | Ghi chú triển khai |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | `GL-31` | `S03` | [S03] Quản lý tài khoản và vai trò | S2 | Huyền | `GL-30`, `GL-33` (đã xong) | Admin dùng `SUPABASE_SERVICE_ROLE_KEY` phía server qua `/api/admin/accounts*` và `/admin/accounts` để tạo tài khoản, gán 1 vai trò, khóa/mở khóa. |
| 2 | `GL-51` | `S20` | [S20] Xử lý yêu cầu tư vấn | S2 | Huyền (`S20.1`), Đạt (`S20.2`) | `GL-50`, `GL-33` (đã xong) | `S20.1` [BE] GET/PATCH `/api/consultations*` (Tư vấn cập nhật trạng thái & `staff_note`; Admin chỉ xem); `S20.2` [FE] `/consultations`. |
| 3 | `GL-47` | `S16` | [S16] Chatbot với dữ liệu thật và xử lý thiếu dữ liệu | S2 | Nhật | `GL-45`, `GL-36` (đã xong) | Hoàn thiện `_chatbot/verify.ts` đối chiếu câu trả lời với dữ liệu thật, xử lý khi thiếu dữ liệu theo BR16 (nêu rõ chưa có thông tin xác nhận và gợi ý gửi yêu cầu tư vấn). |
| 4 | `GL-49` | `S18` | [S18] Lưu hội thoại và xóa sau 30 ngày | S2 | Huyền | `GL-45`, `GL-46` (đã xong) | Hoàn thiện `_chatbot/session.ts` (`chat_sessions`, `chat_messages`) và cơ chế xóa tự động các phiên quá hạn `expires_at <= now()`. **Nên làm trước hoặc cùng lúc `GL-48`**. |
| 5 | `GL-48` | `S17` | [S17] Giới hạn tần suất, xử lý lỗi và an toàn chatbot | S2 | Nhật | `GL-47`, `GL-49` | Nối `_chatbot/validate.ts` với `_chatbot/session.ts` để rate-limit; hoàn thiện timeout/fallback khi Gemini lỗi và chặn prompt injection/câu hỏi dữ liệu cá nhân (BR15, NFR10). |

---

### Giai đoạn 4 — Kiểm thử, Hiệu năng & Triển khai (Epic E7)

*Mục tiêu: Đảm bảo chất lượng toàn hệ thống P0–P1, đo hiệu năng thực tế và đưa bản ổn định lên Vercel.*

| Thứ tự | Mã Jira | Mã tạm | Tên task | Sprint | Phụ trách | Phụ thuộc | Ghi chú triển khai |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| 6 | `GL-53` | `T09` | [T09] Unit test công thức và trạng thái lớp | S2 | Huyền | `GL-36`, `GL-41`, `GL-42` (đã xong) | Viết unit test công thức học phí/công nợ và bổ sung phần còn lại của quy tắc trạng thái lớp (quy tắc chuyển trạng thái lớp đã có unit test ở `tests/classes.test.ts` thuộc `GL-36`, `S09.4` TC12 tranh chỗ cuối cùng đã kiểm thử live đạt ở `GL-39`/`GL-30`). |
| 7 | `GL-54` | `T10` | [T10] Đo hiệu năng màn hình danh sách | S2 | Huyền | Giai đoạn 2–3 | Đo thời gian phản hồi các màn hình danh sách với dữ liệu mẫu (mục tiêu NFR05 < 3 giây), ghi lại môi trường đo và số liệu thực tế. |
| 8 | `GL-55` | `T11` | [T11] Kiểm tra màn hình nhỏ và trình duyệt | S2 | Đạt | Giai đoạn 2–3 | Kiểm tra bố cục responsive trên màn hình nhỏ và các trình duyệt phổ biến (NFR09). |
| 9 | `GL-57` | `S21` | [S21] Kiểm thử hệ thống P0 (TC01–TC18) | S2 | Phụng, Nhật, Đạt | `GL-53` | Chạy lần lượt: `S21.1` lập test plan (Nhật) → `S21.2` chạy TC01–TC07 theo từng vai trò (Đạt) → `S21.3` chạy TC08–TC18 (Phụng) → `S21.4` tổng hợp lỗi, tạo Bug cho TC Fail, re-test sau khi sửa (Phụng). |
| 10 | `GL-58` | `S22` | [S22] Kiểm thử chatbot và bảo mật (TC19–TC27) | S2 | Nhật | `GL-47`, `GL-48`, `GL-49` | Song song `GL-57`: kiểm thử độ chính xác dữ liệu chatbot, từ chối ngoài phạm vi, fallback lỗi, bảo mật quyền truy cập bảng nội bộ (`CB01`–`CB03`). |
| 11 | `GL-59` | `S23` | [S23] Triển khai bản ổn định trên Vercel | S2 | Phụng | `GL-57`, `GL-58` | Deploy bản đã qua kiểm thử lên Vercel; cấu hình đầy đủ biến môi trường phía server (nhấn mạnh `GEMINI_MODEL=gemini-3.5-flash-lite`). |

---

### Giai đoạn 5 — Chốt bảo mật, Báo cáo & Bàn giao (Epic E7, E8)

*Mục tiêu: Hoàn thiện hồ sơ đồ án, đối chiếu tài liệu – mã nguồn và rà soát bí mật lần cuối trước khi nộp.*

| Thứ tự | Mã Jira | Mã tạm | Tên task | Sprint | Phụ trách | Phụ thuộc | Ghi chú triển khai |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| 12 | `GL-65` | `S29` | [S29] Báo cáo đồ án và bảng truy vết | S2 | Huyền (kèm `S09.5`: Phụng) | `GL-54`, `GL-57`, `GL-58` | Hoàn thiện báo cáo, bảng truy vết FR/BR/NFR–Test, điền số liệu đo NFR05; thực hiện `S09.5` cập nhật đặc tả UC07 và Sequence đăng ký cho khớp mã nguồn. |
| 13 | `GL-66` | `S30` | [S30] Slide thuyết trình | S2 | Nhật | `GL-59`, `GL-65` | Tổng hợp nội dung kiến trúc, nghiệp vụ lõi, AI chatbot và kết quả kiểm thử vào slide bảo vệ. |
| 14 | `GL-56` | `T12` | [T12] Rà soát bí mật trước khi nộp | S2 | Phụng | `GL-59` | Quét toàn repo bảo đảm không lộ `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; kiểm tra `.env.example` và hoàn thiện `README.md` (NFR08). |
| 15 | `GL-67` | `S31` | [S31] Minh chứng quản lý dự án | S2 | Huyền | `GL-59` | Chụp/trích xuất minh chứng Jira, Pull Request, lịch sử commit và test log. |
| 16 | `GL-60` | `S24` | [S24] Chuẩn bị demo | S2 | Phụng | `GL-59`, `GL-56` | Chuẩn bị kịch bản demo luồng P0 (4 vai trò nội bộ + khách hỏi chatbot + gửi tư vấn) trên bản deploy ổn định. |

---

## 3. Backlog mở rộng (Ưu tiên thấp – P2)

*Chỉ xem xét thực hiện khi toàn bộ Giai đoạn 1–4 đã hoàn tất và ổn định:*

| Mã Jira | Mã tạm | Tên task | Epic | Phụ trách | Ghi chú |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `GL-68` | `S32` | [S32] Gợi ý khóa học theo nhu cầu | E6 | Chưa gán | Mở rộng chatbot sau khi `GL-47`, `GL-48`, `GL-49` ổn định. |
| `GL-69` | `S33` | [S33] Thống kê cơ bản | E5 | Chưa gán | Mở rộng dashboard sau khi `GL-41`, `GL-42` ổn định. |
| `GL-70` | `S34` | [S34] Lịch học chi tiết | E2 | Chưa gán | Mở rộng sau khi `GL-36` ổn định (`GL-36` đã hoàn tất). |

---

## 4. Lưu ý kỹ thuật quan trọng khi triển khai

1. **Thứ tự Chatbot Sprint 2 (`GL-49` trước hoặc song song `GL-48`):** Trong `src/app/api/chat/_chatbot/validate.ts`, cơ chế giới hạn tần suất (rate-limit) có phụ thuộc vào `_chatbot/session.ts` và CSDL. Làm `GL-49` trước/song song `GL-48` sẽ tránh phải làm giả bộ đếm tạm rồi sửa lại.
2. **Cấu hình model Gemini (`GL-43`, `GL-45` → `GL-59`):** `GL-43` và `GL-45` đã đặt mặc định `gemini-3.5-flash-lite` trong `src/app/api/chat/_chatbot/config.ts`; khi cấu hình biến môi trường ở local và Vercel (`GL-59`), giữ nguyên `GEMINI_MODEL=gemini-3.5-flash-lite` (model cũ `gemini-2.5-flash` không khả dụng cho key mới).
3. **Nhãn vai trò ở trang đăng nhập & trang chủ (`GL-29`, `GL-33`):** Tại `src/components/auth/LoginForm.tsx` (render từ `src/app/(auth)/login/page.tsx`) và `src/app/page.tsx`, đã thống nhất nhãn *"nhân viên học vụ"* (không dùng *"giảng viên"*) theo SRS (`GL-61` mục 2.2.1: giáo viên chỉ là dữ liệu danh mục, không đăng nhập).
4. **Nguyên tắc cắt giảm khi thiếu thời gian:** Theo `GL-61`, nếu tiến độ gặp rủi ro, chỉ cắt giảm **P2** (`GL-68`–`GL-70`), tuyệt đối **không cắt giảm kiểm thử (`GL-57`, `GL-58`), bảo mật (`GL-30`, `GL-56`) và tài liệu (`GL-65`)**.
5. **Đối chiếu Wireframe Figma (`GL-64`) cho Giai đoạn 2–3:** Khung `GL-33`, `M02` (`GL-34`), `M03` (`GL-35`), `M04` (`GL-36`), `M05` (`GL-37` hồ sơ học viên & `GL-38` người giám hộ), `M06` (`GL-40` đăng ký lớp & danh sách/chi tiết theo quyền), `M07` (`GL-41` lập phiếu thu/sổ phiếu thu & `GL-42` tra cứu công nợ theo học viên/lượt đăng ký/chi tiết), `M00` phần biểu mẫu `/tu-van` (`GL-50`) và `M00` phần khung chat `Tư vấn AI` (`GL-46`) đã bám bố cục wireframe `GL-64` trên hệ màu `blue-600`/`slate` của repo. Khi triển khai chi tiết các phần còn lại (`M08`, `M09`) ở Giai đoạn 3, nên đối chiếu thêm bản Figma gốc (do tệp `docs/GL-64_Wireframe_Giao_Dien.pdf` chỉ chụp minh họa `M00`, `M01`, `M04`, `M06`, `M07`).
