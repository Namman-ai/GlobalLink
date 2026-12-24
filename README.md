# Global Link — Hệ thống Quản lý Trung tâm Anh ngữ & Tư vấn AI

Ứng dụng web quản lý vận hành cho **Trung tâm Anh ngữ Global Link** (đồ án môn Kỹ thuật phần mềm – HUTECH), tích hợp phân quyền hai lớp (**API + PostgreSQL RLS**), nghiệp vụ đăng ký lớp & thu học phí an toàn bằng giao dịch (**RPC**) và **Chatbot AI** tư vấn công khai dựa trên dữ liệu khóa học/lớp học thực tế.

---

## 1. Đối tượng sử dụng & Chức năng chính

### Cổng công khai (không cần đăng nhập)
* **Trang chủ (`/`):** Giới thiệu trung tâm, chương trình học và khung **Chatbot AI (`Tư vấn AI`)**.
* **Chatbot AI (`POST /api/chat`):**
  * Chỉ truy vấn dữ liệu công khai qua 2 view `public_courses` và `public_open_classes` (`anon`, không đọc bảng gốc nội bộ).
  * Áp dụng cơ chế chống bịa thông tin, đối chiếu giá/ngày/sĩ số/SĐT/email, chặn prompt injection và giới hạn tần suất (`BR14`–`BR17`).
  * Thông báo rõ thời hạn lưu hội thoại **30 ngày** và tự động xóa phiên hết hạn (`BR18`) qua hàm `purge_expired_chat_sessions` và Vercel Cron `/api/cron/chat-cleanup`.
* **Biểu mẫu yêu cầu tư vấn (`/tu-van`, `POST /api/consultations`):** Thu thập nhu cầu tư vấn kèm đồng ý xử lý thông tin (`consent = true`), trường chống bot (`honeypot`) và giới hạn tần suất theo IP.

### Hệ thống nội bộ (đăng nhập theo vai trò)
Hệ thống hỗ trợ **4 vai trò nội bộ** (không có tự đăng ký công khai; giáo viên chỉ là dữ liệu danh mục, không đăng nhập):

| Vai trò | Mã (`role`) | Phạm vi chính |
| :--- | :--- | :--- |
| **Quản trị** | `admin` | Quản lý tài khoản nhân viên, vai trò, khóa/mở khóa, xem danh mục & yêu cầu tư vấn (chỉ xem) |
| **Nhân viên học vụ** | `academic` | Quản lý chương trình, khóa học, giáo viên, mở/cập nhật lớp học; xem hồ sơ học viên, người giám hộ và lượt đăng ký |
| **Nhân viên tư vấn** | `advisor` | Xem danh mục/lớp, quản lý hồ sơ học viên & người giám hộ, thực hiện đăng ký lớp, tra cứu công nợ và xử lý yêu cầu tư vấn |
| **Thu ngân** | `cashier` | Tra cứu giới hạn học viên (`cashier_students`), lập phiếu thu học phí, xem sổ phiếu thu và công nợ |

Các phân hệ nội bộ chính:
* **`/admin/accounts`:** Tạo tài khoản nhân viên, đổi họ tên/vai trò, đặt lại mật khẩu, khóa/mở khóa đồng bộ Supabase Auth (chặn tự khóa/tự hạ quyền và khóa Admin cuối cùng).
* **`/courses`, `/teachers`, `/classes`:** Quản lý chương trình, khóa học, giáo viên, mở lớp học và chuyển trạng thái vòng đời lớp theo quy tắc `BR03`–`BR05`.
* **`/students`:** Quản lý hồ sơ học viên & người giám hộ, ràng buộc người giám hộ cho học viên dưới 18 tuổi (`BR08`), tách biệt góc nhìn giới hạn cho Thu ngân.
* **`/enrollments`, `/enrollments/new`:** Đăng ký lớp chống tranh chỗ cuối bằng RPC `create_enrollment` (khóa dòng `SELECT ... FOR UPDATE`), áp dụng giảm học phí `0–50%` (`BR09`–`BR10`).
* **`/payments`, `/payments/new`, `/balances`:** Lập phiếu thu bất biến qua RPC `create_payment` (`BR11`–`BR13`, không có sửa/xóa), in phiếu thu, tra cứu công nợ và xuất CSV an toàn.
* **`/consultations`:** Tiếp nhận và cập nhật trạng thái/ghi chú yêu cầu tư vấn kèm khóa lạc quan (`409 CONFLICT`) tránh ghi đè đồng thời.

---

## 2. Công nghệ sử dụng

| Lớp / Hạng mục | Công nghệ | Phiên bản (`package.json`) |
| :--- | :--- | :--- |
| **Framework & UI** | Next.js (App Router), React, TypeScript | `next 16.5.1`, `react 19.3.1`, `typescript ^5` |
| **Styling & Icons** | Tailwind CSS, `lucide-react` | `tailwindcss ^4`, `@tailwindcss/turbopack 4.3.3`, `lucide-react ^1.91.0` |
| **CSDL & Xác thực** | Supabase (PostgreSQL, Auth, RLS, RPC) | `@supabase/supabase-js ^2.120.0`, `@supabase/ssr ^0.12.7` |
| **AI Chatbot** | Google Gemini API (mặc định `gemini-3.5-flash-lite`) | `@google/genai ^3.9.0` |
| **Linting** | ESLint (`eslint-config-next`) | `eslint ^10`, `eslint-config-next 16.5.1` |
| **Triển khai & Cron** | Vercel + Vercel Cron (`vercel.json`) | `/api/cron/chat-cleanup` chạy `0 19 * * *` UTC (`02:00` giờ Việt Nam) |

---

## 3. Kiến trúc & Cấu trúc thư mục (`NFR08`, `NFR10`)

Mã nguồn được phân tách rõ theo 3 tầng: **Giao diện / Route Handlers** → **Nghiệp vụ (`services`)** → **Truy cập dữ liệu & tiện ích (`lib` / `supabase`)**.

```text
GlobalLink/
├── src/
│   ├── app/                     # App Router: trang công khai, (auth), (dashboard), API Route Handlers
│   │   ├── (auth)/login/        # Đăng nhập nội bộ
│   │   ├── (dashboard)/         # Các phân hệ quản trị, học vụ, tư vấn, thu ngân, /forbidden
│   │   ├── api/                 # API endpoints (bao gồm /api/chat và /api/cron/chat-cleanup)
│   │   ├── tu-van/              # Biểu mẫu yêu cầu tư vấn công khai
│   │   └── page.tsx             # Trang chủ công khai
│   ├── components/              # UI dùng chung (ui/, layout/) và module giao diện theo phân hệ
│   ├── services/                # Tầng nghiệp vụ (11 service): accounts, auth, balances, catalog,
│   │                            #   classes, consultations, enrollments, guardians, payments,
│   │                            #   students, teachers
│   ├── lib/                     # Tầng truy cập dữ liệu & hạ tầng dùng chung
│   │   ├── supabase/            # client.ts, server.ts, public.ts, admin.ts
│   │   ├── auth/                # permissions.ts, session.ts
│   │   └── api/                 # errors.ts, response.ts, validators.ts
│   ├── types/                   # Kiểu dữ liệu API và cơ sở dữ liệu (api.ts, database.ts)
│   └── proxy.ts                 # Middleware kiểm tra phiên và điều hướng bảo vệ route
├── supabase/
│   ├── migrations/              # 6 file migration SQL (schema, RLS, views, RPC, retention cleanup)
│   └── seed.sql                 # Dữ liệu mẫu đối chiếu SQL
├── scripts/                     # seed.mjs, seed-data.mjs (nạp dữ liệu & 4 tài khoản mẫu idempotent)
├── tests/                       # 21 file unit test + các kịch bản live integration test
├── docs/                        # Tài liệu SRS, thiết kế, wireframe, kiểm thử, hiệu năng, deploy
├── vercel.json                  # Cấu hình Vercel Cron dọn phiên chat quá hạn
└── .env.example                 # Mẫu 9 biến môi trường (không chứa bí mật)
```

> **Ranh giới bảo mật (`NFR10`):** Khóa quyền cao `SUPABASE_SERVICE_ROLE_KEY` (thông qua `createAdminClient()`) **chỉ** được sử dụng ở phía máy chủ tại đúng 2 tệp trong `src/`:
> 1. `src/services/accounts.service.ts` (quản lý tài khoản nhân viên).
> 2. `src/app/api/chat/_chatbot/session.ts` (lưu trữ và dọn phiên hội thoại 30 ngày).
>
> Ngoài `src/`, chỉ `scripts/seed.mjs` đọc `SUPABASE_SERVICE_ROLE_KEY` để khởi tạo dữ liệu mẫu. Không có biến bí mật nào mang tiền tố `NEXT_PUBLIC_`.

---

## 4. Yêu cầu môi trường & Cài đặt chạy cục bộ (Local)

### Yêu cầu
* **Node.js `>= 20`** và **npm**.
* **Docker Desktop** (để chạy Supabase Local).
* **Khóa `GEMINI_API_KEY`** từ Google AI Studio (chỉ bắt buộc khi kiểm thử Chatbot AI gọi Gemini thật).

### Các bước khởi chạy

1. **Clone kho mã và cài đặt thư viện:**
   ```bash
   git clone https://github.com/Namman-ai/GlobalLink.git
   cd GlobalLink
   npm install
   ```

2. **Tạo tệp biến môi trường cục bộ:**
   ```bash
   cp .env.example .env.local
   ```

3. **Khởi động Supabase Local và lấy khóa kết nối:**
   ```bash
   npx -y supabase start
   npx -y supabase status
   ```
   Điền các giá trị từ `supabase status` vào `.env.local`:
   * `NEXT_PUBLIC_SUPABASE_URL` (thường là `http://127.0.0.1:54321`, **không** thêm `/rest/v1/`)
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   * `SUPABASE_SERVICE_ROLE_KEY`
   * *(Bổ sung `GEMINI_API_KEY`, giữ `GEMINI_MODEL=gemini-3.5-flash-lite`, và `CRON_SECRET` nếu test cron cleanup.)*

4. **Áp dụng toàn bộ 6 migration và nạp dữ liệu mẫu:**
   ```bash
   npx -y supabase db reset
   npm run seed
   ```

5. **Khởi chạy ứng dụng:**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại `http://localhost:3000`.

### Tài khoản mẫu sau khi chạy `npm run seed`

| Vai trò | Email | Họ tên |
| :--- | :--- | :--- |
| Quản trị (`admin`) | `admin@globallink.edu.vn` | Nguyễn Quản Trị |
| Nhân viên học vụ (`academic`) | `academic@globallink.edu.vn` | Trần Học Vụ |
| Nhân viên tư vấn (`advisor`) | `advisor@globallink.edu.vn` | Lê Tư Vấn |
| Thu ngân (`cashier`) | `cashier@globallink.edu.vn` | Phạm Thu Ngân |

> **Lưu ý mật khẩu seed:** `scripts/seed.mjs` lấy mật khẩu từ biến `SEED_DEFAULT_PASSWORD` trong `.env.local`; nếu để trống, script sẽ dùng giá trị dev mặc định khai báo tại `scripts/seed-data.mjs`. **Tuyệt đối không dùng mật khẩu mặc định này cho môi trường production.**

---

## 5. Biến môi trường

Đối chiếu đầy đủ **9 biến** trong [`.env.example`](./.env.example):

| STT | Tên biến | Phạm vi | Bí mật? | Mô tả & lưu ý |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Không | URL dự án Supabase (ví dụ `https://your-project-ref.supabase.co`, **không** kèm `/rest/v1/`) |
| 2 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Không *(bảo vệ bởi RLS)* | Khóa `anon` công khai của Supabase |
| 3 | `SUPABASE_SERVICE_ROLE_KEY` | **Chỉ Server / Seed** | **Có (Cao)** | Khóa quyền cao vượt RLS; tuyệt đối không lộ xuống client hay commit lên Git |
| 4 | `GEMINI_API_KEY` | **Chỉ Server** | **Có (Cao)** | Khóa gọi Google Gemini API |
| 5 | `GEMINI_MODEL` | Chỉ Server | Không | Model Gemini sử dụng (mặc định `gemini-3.5-flash-lite`) |
| 6 | `CENTER_CONTACT_PHONE` | Chỉ Server | Không | Số điện thoại chính thức đưa vào allowlist xác thực câu trả lời chatbot |
| 7 | `CENTER_CONTACT_EMAIL` | Chỉ Server | Không | Email chính thức đưa vào allowlist xác thực câu trả lời chatbot |
| 8 | `SEED_DEFAULT_PASSWORD` | Dev / Test (`seed.mjs`) | Không *(local)* | Mật khẩu gán cho 4 tài khoản mẫu khi chạy `npm run seed` (không dùng cho production) |
| 9 | `CRON_SECRET` | **Chỉ Server** | **Có (Cao)** | Khóa bearer xác thực endpoint dọn phiên chat `/api/cron/chat-cleanup` |

---

## 6. Các lệnh thường dùng (`npm scripts`)

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run dev` | Chạy Next.js ở chế độ phát triển (`http://localhost:3000`) |
| `npm run build` | Đóng gói bản production build |
| `npm run start` | Chạy bản production build cục bộ |
| `npm run lint` | Kiểm tra mã nguồn bằng ESLint |
| `npx tsc --noEmit` | Kiểm tra kiểu dữ liệu TypeScript toàn dự án |
| `npm test` | Chạy toàn bộ bộ **21 tệp unit test** (**177 test cases**) |
| `npm run seed` | Nạp idempotent 4 tài khoản mẫu và dữ liệu mẫu nghiệp vụ |

---

## 7. Triển khai Production (Vercel + Supabase Cloud)

* Ứng dụng được triển khai trên **Vercel**, kết nối **Supabase Cloud** (đã đẩy đủ 6 file migration trong `supabase/migrations/`).
* Cấu hình biến môi trường phía server trên Vercel Dashboard (đặc biệt `GEMINI_MODEL=gemini-3.5-flash-lite` và `CRON_SECRET` chuỗi ngẫu nhiên mạnh cho job dọn hội thoại `/api/cron/chat-cleanup` khai báo tại `vercel.json`).
* **Hướng dẫn chi tiết từng bước:** [`docs/GL-59_Huong_dan_deploy_vercel.md`](./docs/GL-59_Huong_dan_deploy_vercel.md).

---

## 8. Tài liệu dự án liên quan

Xem mục lục đầy đủ tại [`docs/README.md`](./docs/README.md). Các tài liệu chính:

| Mã | Tài liệu | Nội dung |
| :--- | :--- | :--- |
| `GL-61` | [`docs/GL-61_Tai_lieu_yeu_cau_SRS.md`](./docs/GL-61_Tai_lieu_yeu_cau_SRS.md) | Tài liệu đặc tả yêu cầu (FR, BR, NFR) |
| `GL-62` | [`docs/GL-62_S26_Dac_ta_Use_Case_Activity_Sequence.docx`](./docs/GL-62_S26_Dac_ta_Use_Case_Activity_Sequence.docx) | Đặc tả Use Case, Activity và Sequence |
| `GL-63` | [`docs/GL-63_Thiet_ke_du_lieu_phan_quyen_kien_truc.md`](./docs/GL-63_Thiet_ke_du_lieu_phan_quyen_kien_truc.md) | Thiết kế dữ liệu, phân quyền và kiến trúc |
| `GL-64` | [`docs/GL-64_Wireframe_Giao_Dien.pdf`](./docs/GL-64_Wireframe_Giao_Dien.pdf) | Wireframe giao diện Figma |
| `GL-43` | [`docs/GL-43_Bao_cao_spike_Gemini_API.md`](./docs/GL-43_Bao_cao_spike_Gemini_API.md) | Báo cáo spike tích hợp Gemini API |
| `GL-54` | [`docs/GL-54_Bao_cao_do_hieu_nang_NFR05.md`](./docs/GL-54_Bao_cao_do_hieu_nang_NFR05.md) | Báo cáo đo hiệu năng màn hình danh sách (`NFR05`) |
| `GL-55` | [`docs/GL-55_Bao_cao_kiem_tra_man_hinh_nho_va_trinh_duyet_NFR09.md`](./docs/GL-55_Bao_cao_kiem_tra_man_hinh_nho_va_trinh_duyet_NFR09.md) | Báo cáo kiểm tra responsive & trình duyệt (`NFR09`) |
| `GL-56` | [`docs/GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md`](./docs/GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md) | Báo cáo rà soát bí mật & hoàn thiện README (`NFR08`, `NFR10`) |
| `GL-57` | [`docs/GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md`](./docs/GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md) | Báo cáo kiểm thử hệ thống P0 (`TC01–TC18`) |
| `GL-58` | [`docs/GL-58_Bao_cao_kiem_thu_chatbot_va_bao_mat_TC19_TC27.md`](./docs/GL-58_Bao_cao_kiem_thu_chatbot_va_bao_mat_TC19_TC27.md) | Báo cáo kiểm thử chatbot và bảo mật (`TC19–TC27`) |
| `GL-59` | [`docs/GL-59_Huong_dan_deploy_vercel.md`](./docs/GL-59_Huong_dan_deploy_vercel.md) | Hướng dẫn triển khai lên Vercel & Supabase Cloud |
| — | [`docs/Phan_chia_task.md`](./docs/Phan_chia_task.md) | Kế hoạch Jira, Epic, Sprint và phân công thành viên |
| — | [`docs/Thu_tu_thuc_hien_task.md`](./docs/Thu_tu_thuc_hien_task.md) | Tổng hợp tiến độ và thứ tự thực hiện các task |
