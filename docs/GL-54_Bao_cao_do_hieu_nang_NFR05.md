# GL-54 [T10] - Báo cáo đo hiệu năng màn hình danh sách (`NFR05`)

- **Dự án:** Trung tâm Anh ngữ Global Link
- **Mã ticket:** `GL-54` (`[T10] Đo hiệu năng màn hình danh sách`, Epic `E7`, Sprint 2)
- **Ngày đo:** 19/12/2026
- **Yêu cầu liên quan:** `NFR05` (mục tiêu phản hồi dưới `3 giây` / `3000 ms` với bộ dữ liệu mẫu; phân biệt rõ mục tiêu, môi trường đo và kết quả thực tế cho Chương 5 của báo cáo `GL-65`)
- **Minh chứng:** 11 ảnh chụp Chrome DevTools Network lưu tại [`./evidence/gl-54/`](./evidence/gl-54/) (phủ đủ **9/9 màn hình danh sách nội bộ** và **10/10 API danh sách**)

## 1. Mục tiêu và phương pháp đo (`NFR05`)

- **Mục tiêu kiểm thử:** Các màn hình danh sách phản hồi **dưới 3 giây (`< 3000 ms`)** với bộ dữ liệu mẫu chuẩn.
- **Hai chỉ số chính được ghi nhận:**
  - **`Finish` (ms):** Tổng thời gian trình duyệt tải tài liệu HTML, CSS/JS và nhận phản hồi từ toàn bộ API danh sách (mốc người dùng thấy dữ liệu đầy đủ trên giao diện).
  - **`API Time` (ms):** Thời gian phản hồi của request API danh sách chính (`/api/...`).
- **Cách thực hiện:**
  - Mở Google Chrome ở chế độ **Ẩn danh (`Incognito`)** để loại bỏ ảnh hưởng của tiện ích mở rộng.
  - Mở **Chrome DevTools → Network**, bật **`Disable cache`**, giữ **`No throttling`**.
  - Chạy ứng dụng từ bản **production build** (`next build` + `next start`) tại `http://localhost:3000`.
  - Đăng nhập lần lượt 3 tài khoản mẫu (`admin`, `advisor`, `cashier`) và tải lại từng màn hình danh sách, ghi nhận mã HTTP, kích thước truyền tải, `Doc Time`, `API Time` và `Finish`.

## 2. Môi trường đo và quy mô dữ liệu mẫu

### 2.1. Thông số môi trường đo

| Hạng mục | Cấu hình thực tế |
| :--- | :--- |
| Phần cứng | Apple M1, RAM 16 GB (`17179869184` bytes) |
| Hệ điều hành | macOS `15.3.1` (`Build 24D70`) |
| Runtime | Node.js `v24.14.0` |
| Ứng dụng | Next.js `16.5.1` (production build), React `19.3.1`, `http://localhost:3000` |
| Trình duyệt | Google Chrome `159.0.8154.108` (`Incognito`) |
| Thiết lập DevTools Network | `Disable cache: ON`, `No throttling` |
| Cơ sở dữ liệu | Supabase Local (`http://127.0.0.1:54321`, PostgreSQL qua Docker) |

### 2.2. Quy mô bộ dữ liệu mẫu chuẩn

Dữ liệu nạp từ `scripts/seed-data.mjs` (`npm run seed`):

| Bảng / Đối tượng | Số lượng bản ghi |
| :--- | :---: |
| Tài khoản nội bộ (`profiles` / `auth.users`) | `4` |
| Chương trình (`programs`) | `5` |
| Khóa học (`courses`) | `10` |
| Giáo viên (`teachers`) | `6` |
| Lớp học (`classes`) | `9` |
| Học viên (`students`) | `10` |
| Phụ huynh / người giám hộ (`guardians`) | `4` |
| Lượt đăng ký lớp (`enrollments`) | `11` |
| Phiếu thu (`payments`) | `8` |
| Yêu cầu tư vấn (`consult_requests`) | `4` |

## 3. Kết quả đo thực tế trên trình duyệt (11 lượt đo)

### 3.1. Bảng kết quả chi tiết từng màn hình

| STT | Màn hình | Vai trò (Tài khoản) | Dữ liệu hiển thị | `Doc` (`Size` / `Time`) | API chính (`HTTP` / `Size` / `Time`) | API phụ kèm theo | Tổng req / Transfer | `Finish` | So với `3000 ms` | Ảnh minh chứng |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `/admin/accounts` | `admin` (Nguyễn Quản Trị) | `4 nhân viên` (`Đang hoạt động: 4 · Đã khóa: 0`) | `8.3 kB` / `70 ms` | `GET /api/admin/accounts` (`200` / `0.9 kB` / **`22 ms`**) | — | `13` / `184 kB` (`618 kB` res) | **`200 ms`** | Đạt | [01-admin-accounts.jpg](./evidence/gl-54/01-admin-accounts.jpg) |
| 2 | `/courses` | `advisor` (Lê Tư Vấn) | `10 khóa học` *(tab Khóa học / Chương trình)* | `8.3 kB` / `64 ms` | `GET /api/courses` (`200` / `1.6 kB` / **`37 ms`**) | `GET /api/programs` (`200` / `1.0 kB` / `52 ms` và `51 ms`) | `15` / `188 kB` (`637 kB` res) | **`188 ms`** | Đạt | [10-courses.jpg](./evidence/gl-54/10-courses.jpg) |
| 3 | `/teachers` | `advisor` (Lê Tư Vấn) | `6 giáo viên` | `8.2 kB` / `64 ms` | `GET /api/teachers` (`200` / `0.9 kB` / **`27 ms`**) | — | `12` / `182 kB` (`611 kB` res) | **`161 ms`** | Đạt | [02-teachers.jpg](./evidence/gl-54/02-teachers.jpg) |
| 4 | `/classes` | `advisor` (Lê Tư Vấn) | `9 lớp học` | `8.3 kB` / `57 ms` | `GET /api/classes` (`200` / `1.4 kB` / **`29 ms`**) | `GET /api/courses` (`200` / `1.6 kB` / `21 ms`) | `14` / `187 kB` (`629 kB` res) | **`156 ms`** | Đạt | [03-classes.jpg](./evidence/gl-54/03-classes.jpg) |
| 5 | `/students` (lần 1) | `advisor` (Lê Tư Vấn) | `10 học viên` | `8.2 kB` / `69 ms` | `GET /api/students` (`200` / `1.1 kB` / **`25 ms`**) | — | `12` / `186 kB` (`638 kB` res) | **`171 ms`** | Đạt | [04-students-run1.jpg](./evidence/gl-54/04-students-run1.jpg) |
| 6 | `/students` (lần 2) | `advisor` (Lê Tư Vấn) | `10 học viên` | `8.2 kB` / `50 ms` | `GET /api/students` (`200` / `1.1 kB` / **`23 ms`**) | — | `12` / `186 kB` (`638 kB` res) | **`144 ms`** *(DCL: `51 ms`)* | Đạt | [05-students-run2.jpg](./evidence/gl-54/05-students-run2.jpg) |
| 7 | `/enrollments` | `advisor` (Lê Tư Vấn) | `11 lượt đăng ký` | `8.1 kB` / `72 ms` | `GET /api/enrollments` (`200` / `1.6 kB` / **`79 ms`**) | `GET /api/classes` (`200` / `1.4 kB` / `51 ms`) | `15` / `185 kB` (`627 kB` res) | **`251 ms`** | Đạt | [06-enrollments.jpg](./evidence/gl-54/06-enrollments.jpg) |
| 8 | `/payments` | `cashier` (Phạm Thu Ngân) | `8 phiếu thu` (`23.740.000 đ`: Tiền mặt `7.700.000 đ`, Chuyển khoản `16.040.000 đ`) | `8.2 kB` / `79 ms` | `GET /api/payments` (`200` / `1.5 kB` / **`48 ms`**) | — | `15` / `183 kB` (`617 kB` res) | **`198 ms`** | Đạt | [11-payments.jpg](./evidence/gl-54/11-payments.jpg) |
| 9 | `/balances` | `cashier` (Phạm Thu Ngân) | `11 lượt đăng ký` / `8 học viên` *(tab Theo học viên)* | `8.8 kB` / `65 ms` | `GET /api/balances` (`200` / `1.8 kB` / **`71 ms`**) | — | `17` / `192 kB` (`659 kB` res) | **`211 ms`** | Đạt | [08-balances.jpg](./evidence/gl-54/08-balances.jpg) |
| 10 | `/consultations` | `advisor` (Lê Tư Vấn) | `4 yêu cầu` (`1/1/1/1` theo trạng thái) | `8.2 kB` / `71 ms` | `GET /api/consultations` (`200` / `1.3 kB` / **`17 ms`**) | — | `12` / `182 kB` (`612 kB` res) | **`153 ms`** | Đạt | [07-consultations.jpg](./evidence/gl-54/07-consultations.jpg) |
| 11 | `/payments/new` | `cashier` (Phạm Thu Ngân) | Danh sách tra cứu giới hạn *(view `cashier_students`)* | `8.1 kB` / `69 ms` | `GET /api/students` (`200` / `0.7 kB` / **`30 ms`**) | — | `15` / `188 kB` (`626 kB` res) | **`183 ms`** | Đạt | [09-payments-new.jpg](./evidence/gl-54/09-payments-new.jpg) |

*Ghi chú: Toàn bộ request trên cả 11 lượt đo đều trả mã HTTP **`200`**. Các request prefetch `?_rsc=...` phát sinh tự động từ Next.js App Router ở các trang `/balances`, `/enrollments`, `/payments`, `/payments/new` đều hoàn tất trong khoảng `17–33 ms`.*

### 3.2. Tổng hợp thống kê (11 lượt đo)

| Chỉ số | Thấp nhất (`Min`) | Trung bình (`Avg`) | Cao nhất (`Max`) | So với ngưỡng `3000 ms` |
| :--- | :---: | :---: | :---: | :--- |
| Thời gian phản hồi API chính (`API Time`) | `17 ms` (`/consultations`) | **`37.1 ms`** (`~0.04 s`) | `79 ms` (`/enrollments`) | Rất thấp (`<= 2.6%` ngưỡng) |
| Thời gian tải tài liệu HTML (`Doc Time`) | `50 ms` (`/students` lần 2) | `66.4 ms` (`~0.07 s`) | `79 ms` (`/payments`) | Ổn định |
| Thời gian tải hoàn chỉnh (`Finish`) | `144 ms` (`/students` lần 2) | **`183.3 ms`** (`~0.18 s`) | `251 ms` (`/enrollments`) | **Đạt** (`<= 8.4%` ngưỡng) |
| Dung lượng truyền tải (không cache) | `182 kB` | — | `192 kB` (`12–17` req) | Nhẹ, ổn định |

- **Trung bình 2 lượt đo `/students` (`advisor`):** `API Time = 24.0 ms`, `Finish = 157.5 ms`.
- **Ba màn hình có thời gian tải cao nhất:**
  - `/enrollments`: `Finish = 251 ms` (`8.37%` ngưỡng `3000 ms`, nhanh hơn mục tiêu `12.0` lần), `API Time = 79 ms`.
  - `/balances`: `Finish = 211 ms` (`7.03%` ngưỡng `3000 ms`, nhanh hơn mục tiêu `14.2` lần), `API Time = 71 ms`.
  - `/payments`: `Finish = 198 ms` (`6.60%` ngưỡng `3000 ms`, nhanh hơn mục tiêu `15.2` lần), `API Time = 48 ms`.

## 4. Độ phủ kiểm thử hiệu năng & ghi nhận kỹ thuật

- **Độ phủ màn hình:** Đã phủ đủ **9/9 màn hình danh sách nội bộ** (`/admin/accounts`, `/courses`, `/teachers`, `/classes`, `/students`, `/enrollments`, `/payments`, `/balances`, `/consultations`), kèm lượt đo lặp `/students` và góc nhìn tra cứu giới hạn `cashier_students` tại `/payments/new`.
- **Độ phủ API danh sách:** Đã phủ đủ **10/10 API danh sách** (`/api/admin/accounts`, `/api/programs`, `/api/courses`, `/api/teachers`, `/api/classes`, `/api/students`, `/api/enrollments`, `/api/payments`, `/api/balances`, `/api/consultations`).
- **Ghi nhận kỹ thuật nhỏ từ Waterfall `/courses`:** Khi mở trang `/courses`, `GET /api/programs` hiện được gọi **2 lần song song** (`52 ms` và `51 ms`, payload `1.0 kB` mỗi lần — phục vụ nạp danh mục chương trình cho bộ lọc và tab Chương trình). Ở quy mô hiện tại không ảnh hưởng `NFR05` (`Finish = 188 ms`), nhưng đây là điểm có thể gộp/chia sẻ dữ liệu nếu mở rộng về sau.

## 5. Đánh giá tầng cơ sở dữ liệu và chỉ mục (`db`)

Hệ thống hiện đã khai báo **18 chỉ mục (`CREATE INDEX`)** trong `supabase/migrations/20261217105500_initial_schema.sql`:

- **Danh mục & đào tạo:** `idx_courses_program_id`, `idx_courses_is_active`, `idx_classes_course_id`, `idx_classes_teacher_id`, `idx_classes_status`, `idx_classes_created_by`.
- **Học viên & người giám hộ:** `idx_students_created_by`, `idx_guardians_student_id`.
- **Đăng ký & thu học phí:** `idx_enrollments_student_id`, `idx_enrollments_class_id`, `idx_enrollments_created_by`, `idx_payments_enrollment_id`, `idx_payments_created_by`, `idx_payments_paid_at`.
- **Chatbot & tư vấn:** `idx_chat_sessions_expires_at`, `idx_chat_messages_session_created`, `idx_consult_requests_status_created` (`(status, created_at DESC)`), `idx_consult_requests_handled_by`.

**Nhận xét kỹ thuật:**

- Hai API có thời gian phản hồi cao nhất là `GET /api/enrollments` (`79 ms`) và `GET /api/balances` (`71 ms`) do cần tổng hợp thông tin liên kết từ nhiều bảng (học viên, lớp, khóa học) và đọc view tổng hợp công nợ `enrollment_balances`.
- `GET /api/classes` (`29 ms` tại `/classes`, `51 ms` khi chạy song song cùng `GET /api/enrollments` tại `/enrollments`) đọc từ view `class_seats` kết hợp khóa học/giáo viên.
- Mọi chỉ số đều rất xa ngưỡng `3000 ms`, do đó **chưa cần bổ sung chỉ mục hay chỉnh sửa truy vấn** ở giai đoạn hiện tại.

## 6. Kết luận và hạn chế (dùng cho Chương 5 của `GL-65`)

### 6.1. Kết luận

- **11/11 lượt đo thực tế trên đủ 9/9 màn hình danh sách nội bộ** đều **đạt yêu cầu `NFR05`** (`< 3000 ms`).
- Thời gian tải hoàn chỉnh (`Finish`) thực tế dao động trong khoảng **`144 ms – 251 ms`** (trung bình **`183.3 ms`**, chỉ bằng `6.11%` ngưỡng mục tiêu `3000 ms`); thời gian phản hồi API danh sách chính dao động **`17 ms – 79 ms`** (trung bình **`37.1 ms`**).
- Payload trang gọn (`182 kB – 192 kB` khi tắt cache), không phát sinh lỗi HTTP hay lỗi tải tài nguyên.

### 6.2. Hạn chế và đề xuất

- **Môi trường local:** Số liệu được đo trên `localhost` kết nối Supabase Local (Docker), chưa bao gồm độ trễ mạng Internet thực tế khi triển khai lên Vercel và Supabase Cloud.
- **Quy mô dữ liệu mẫu:** Bộ dữ liệu mẫu có quy mô nhỏ (`4–11` bản ghi/bảng chính), chưa phản ánh kịch bản hàng nghìn bản ghi hoặc tải đồng thời nhiều người dùng.
- **Số lượt lặp & kịch bản phụ:** Phần lớn màn hình đo `1` lượt (riêng `/students` đo `2` lượt); các thao tác tìm kiếm/lọc, tab **Theo đăng ký** trên `/balances` và góc nhìn vai trò `academic` chưa được tách ảnh đo riêng trong đợt này.
- **Đề xuất:** Khi triển khai bản ổn định lên Vercel ở `GL-59`, có thể kiểm tra lại nhanh thời gian phản hồi của `/enrollments` và `/balances` để bổ sung so sánh thực tế trên môi trường cloud; đồng thời cân nhắc gộp 2 lần gọi song song `GET /api/programs` ở `/courses` nếu sau này mở rộng dữ liệu danh mục.
