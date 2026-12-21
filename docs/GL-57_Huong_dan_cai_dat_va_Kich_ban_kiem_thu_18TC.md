# GL-57 [S21] — Hướng dẫn cài đặt môi trường và Kịch bản kiểm thử chi tiết 18 TC (`TC01–TC18`)

- **Dự án:** Trung tâm Anh ngữ Global Link
- **Mã ticket:** `GL-57` (`[S21] Kiểm thử hệ thống P0 (TC01–TC18)`, Epic `E7`, Sprint 2)
- **Phân công thực hiện (theo `docs/Phan_chia_task.md`):**
  - `S21.1` (Nhật): Lập Test Plan, chuẩn hóa danh sách `TC01–TC18` và mẫu báo cáo theo mục 11.4.
  - `S21.2` (Đạt): Thực hiện `TC01–TC07` (xác thực, phân quyền, danh mục đào tạo, lớp học).
  - `S21.3` (Phụng): Thực hiện `TC08–TC18` (học viên/người giám hộ, đăng ký lớp, phiếu thu, công nợ).
  - `S21.4` (Phụng): Tổng hợp kết quả Lần 1, tạo Bug trên Jira cho các TC Fail, kiểm tra lại (Re-test Lần 2) sau khi sửa.
- **Tài liệu báo cáo đi kèm:** [`./GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md`](./GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md)
- **Thư mục lưu minh chứng:** `./evidence/gl-57/`

---

## Phần 1 — Hướng dẫn cài đặt đầy đủ các ứng dụng cần thiết

Trước khi bắt đầu kiểm thử `GL-57`, mỗi thành viên tham gia chạy test (`Đạt`, `Phụng`, `Nhật`) cần cài đặt đủ các ứng dụng dưới đây.

### Bảng tổng hợp ứng dụng

| STT | Ứng dụng | Phiên bản khuyến nghị | Bắt buộc? | Mục đích |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **Git** | Mới nhất (`2.40+`) | Bắt buộc | Clone repo, tạo nhánh kiểm thử, commit & đẩy báo cáo/minh chứng |
| 2 | **Node.js & npm** | `v20 LTS` trở lên (khuyến nghị `v22`/`v24`) | Bắt buộc | Chạy Next.js, unit test (`npm test`), script seed và live integration |
| 3 | **Docker Desktop** | Mới nhất | Bắt buộc | Chạy container **Supabase Local** (PostgreSQL 17, Auth, PostgREST) |
| 4 | **Supabase CLI** | Dùng qua `npx -y supabase` | Bắt buộc | Khởi động, reset DB sạch (`db reset`) và lấy key kết nối local |
| 5 | **Google Chrome** | Mới nhất | Bắt buộc | Kiểm thử giao diện ở chế độ **Ẩn danh (`Incognito`)** & gọi API qua DevTools Console |
| 6 | **VS Code** | Mới nhất | Khuyến nghị | Mở dự án, chỉnh `.env.local` và điền file báo cáo Markdown |
| 7 | **Công cụ chụp màn hình** | Có sẵn trên HĐH | Khuyến nghị | Chụp ảnh minh chứng từng TC lưu vào `docs/evidence/gl-57/` |

> **Lưu ý:** Không cần cài Postman hay curl phức tạp — toàn bộ câu lệnh kiểm tra API trực tiếp và kiểm tra đồng thời (concurrency) trong tài liệu này đều được viết sẵn dạng **JavaScript `fetch()` copy-paste** chạy ngay trong **Chrome DevTools Console**.

### 1.1. Cài đặt Git

- **macOS:**
  - Cách 1 (Homebrew): `brew install git`
  - Cách 2: Chạy `xcode-select --install` trong Terminal.
- **Windows:**
  - Tải bộ cài tại https://git-scm.com/download/win (chọn các thiết lập mặc định khi cài).
- **Kiểm tra:**
  ```bash
  git --version
  ```

### 1.2. Cài đặt Node.js (LTS) và npm

- **macOS:**
  - Cách 1 (Homebrew): `brew install node`
  - Cách 2: Tải gói `.pkg` bản **LTS** tại https://nodejs.org/.
- **Windows:**
  - Cách 1 (`winget`): `winget install OpenJS.NodeJS.LTS`
  - Cách 2: Tải gói `.msi` bản **LTS** tại https://nodejs.org/.
- **Kiểm tra (đảm bảo Node >= v20):**
  ```bash
  node -v
  npm -v
  ```

### 1.3. Cài đặt Docker Desktop (bắt buộc cho Supabase Local)

- **macOS (Apple Silicon M1–M4 hoặc Intel):**
  - Tải tại https://www.docker.com/products/docker-desktop/ (chọn đúng bản **Apple Chip** hoặc **Intel Chip**).
  - Kéo vào thư mục `Applications`, mở **Docker Desktop** và chờ biểu tượng cá voi ở thanh menu chuyển sang trạng thái **Engine running**.
- **Windows 10/11:**
  - Bật **WSL 2** trước (mở PowerShell với quyền Administrator):
    ```powershell
    wsl --install
    ```
    Sau đó khởi động lại máy nếu được yêu cầu.
  - Tải và cài **Docker Desktop for Windows** tại https://www.docker.com/products/docker-desktop/ (đảm bảo tick **Use WSL 2 instead of Hyper-V**).
  - Mở Docker Desktop và chờ trạng thái **Engine running**.
- **Kiểm tra:**
  ```bash
  docker --version
  docker info
  ```
  Nếu `docker info` trả về thông tin server (không báo lỗi `Cannot connect to the Docker daemon`), Docker đã sẵn sàng.

### 1.4. Supabase CLI

- **Khuyến nghị (không cần cài global, tránh lệch phiên bản giữa các thành viên):** dùng trực tiếp lệnh `npx -y supabase ...` (cần kết nối mạng lần đầu để tải gói tạm).
- **Tùy chọn cài cố định trên máy:**
  - macOS: `brew install supabase/tap/supabase`
  - Windows (qua Scoop): `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git && scoop install supabase`
- **Kiểm tra:**
  ```bash
  npx -y supabase --version
  ```

### 1.5. Google Chrome & cách mở DevTools

- Tải tại https://www.google.com/chrome/ nếu chưa có.
- Khi kiểm thử:
  1. Mở cửa sổ **Ẩn danh (`Incognito`)** để không bị ảnh hưởng bởi cache cũ hoặc tiện ích mở rộng:
     - macOS: `Cmd + Shift + N`
     - Windows: `Ctrl + Shift + N`
  2. Mở **DevTools**:
     - macOS: `Cmd + Option + I`
     - Windows: `F12` (hoặc `Ctrl + Shift + I`)
  3. Dùng 2 tab chính:
     - **`Network`:** bật **Disable cache** để xem rõ mã HTTP (`200`, `201`, `400`, `401`, `403`, `405`, `409`) và payload trả về.
     - **`Console`:** kiểm tra **0 lỗi JS runtime ngoài dự kiến** và dán đoạn mã `fetch(...)` để test API/RLS/Concurrency.

### 1.6. VS Code & chụp ảnh minh chứng (tùy chọn)

- **VS Code:** Tải tại https://code.visualstudio.com/ (khuyến nghị mở xem trước Markdown bằng `Cmd + Shift + V` / `Ctrl + Shift + V`).
- **Chụp ảnh màn hình:**
  - macOS: `Cmd + Shift + 4` (kéo chọn vùng) hoặc `Cmd + Shift + 5` (tùy chọn lưu thẳng vào `docs/evidence/gl-57/`).
  - Windows: `Win + Shift + S` (Snipping Tool), sau đó lưu dạng `.jpg`/`.png` vào `docs/evidence/gl-57/`.

---

## Phần 2 — Cài đặt dự án, biến môi trường & khởi chạy môi trường kiểm thử chuẩn

### 2.1. Lấy mã nguồn, tạo nhánh kiểm thử và cài thư viện

```bash
git clone <URL_REPO_GLOBALLINK>
cd GlobalLink
git checkout main
git pull
git checkout -b test/GL-57-kiem-thu-he-thong-p0
npm install
```

### 2.2. Khởi động Supabase Local & lấy key cấu hình

Đảm bảo **Docker Desktop** đang mở, sau đó chạy:

```bash
npx -y supabase start
npx -y supabase status
```

Lần chạy đầu tiên có thể mất 2–5 phút để tải các Docker image (PostgreSQL 17, Auth, PostgREST, Studio). Sau khi `supabase status` in ra bảng thông tin, ghi lại 3 giá trị:

| Giá trị trong `supabase status` | Biến trong `.env.local` | Ghi chú |
| :--- | :--- | :--- |
| `API URL` (mặc định `http://127.0.0.1:54321`) | `NEXT_PUBLIC_SUPABASE_URL` | Địa chỉ API Supabase Local |
| `anon key` *(hoặc `Publishable key`)* | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Khóa công khai dùng cho trình duyệt và `anon` |
| `service_role key` *(hoặc `Secret key`)* | `SUPABASE_SERVICE_ROLE_KEY` | Khóa quản trị chỉ chạy phía server / script test |

### 2.3. Tạo tệp `.env.local` từ `.env.example`

- **macOS:** `cp .env.example .env.local`
- **Windows (PowerShell):** `Copy-Item .env.example .env.local`

Mở `.env.local` và điền các giá trị vừa lấy (đảm bảo **không bao giờ commit `.env.local`** lên Git):

```env
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<dan_anon_key_tu_supabase_status>
SUPABASE_SERVICE_ROLE_KEY=<dan_service_role_key_tu_supabase_status>

# GL-57 chỉ kiểm thử luồng P0 nội bộ (TC01–TC18), không bắt buộc GEMINI_API_KEY
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite

CENTER_CONTACT_PHONE=
CENTER_CONTACT_EMAIL=

# Tùy chọn — mặc định scripts/seed-data.mjs đã dùng GlobalLink@2026
SEED_DEFAULT_PASSWORD=GlobalLink@2026

CRON_SECRET=
```

### 2.4. Reset cơ sở dữ liệu sạch & nạp dữ liệu mẫu chuẩn

```bash
npx -y supabase db reset
npm run seed
```

> Lệnh `npm run seed` chạy idempotent (có thể chạy lặp lại nhiều lần không lỗi). Xem dữ liệu trực quan tại Supabase Studio: `http://127.0.0.1:54323` (nếu cần đối chiếu bảng).

### 2.5. Chạy kiểm thử tự động nền (Baseline) & lưu log

```bash
mkdir -p docs/evidence/gl-57
npm run lint
npx tsc --noEmit
npm test | tee docs/evidence/gl-57/unit-test-baseline.txt
```

Kỳ vọng: `lint` 0 lỗi, `tsc --noEmit` 0 lỗi, `npm test` đạt **`176/176` test** (`21` tệp test).

### 2.6. Build và chạy bản Production

Luôn kiểm thử hệ thống trên bản **production build** (đúng quy ước `GL-54`, `GL-55`):

```bash
npm run build
npm run start -- -p 3000
```

Mở Google Chrome Ẩn danh, truy cập: **`http://localhost:3000`**.

---

### 2.7. Bảng tra nhanh dữ liệu mẫu chuẩn (`scripts/seed-data.mjs`)

#### Tài khoản nội bộ (mật khẩu mặc định: `GlobalLink@2026`)

| Vai trò (`role`) | Email đăng nhập | Họ tên | Route mặc định sau đăng nhập |
| :--- | :--- | :--- | :--- |
| `admin` | `admin@globallink.edu.vn` | Nguyễn Quản Trị | `/admin/accounts` |
| `academic` | `academic@globallink.edu.vn` | Trần Học Vụ | `/classes` |
| `advisor` | `advisor@globallink.edu.vn` | Lê Tư Vấn | `/students` |
| `cashier` | `cashier@globallink.edu.vn` | Phạm Thu Ngân | `/payments/new` |

#### Dữ liệu nghiệp vụ chính dùng trong `TC01–TC18`

| Nhóm | Mã / Ký hiệu | UUID chính xác | Thông tin quan trọng để kiểm thử |
| :--- | :--- | :--- | :--- |
| Khóa học | `IELTS-FND` | `20000000-0000-4000-8000-000000000005` | Học phí niêm yết `6.000.000 đ`, đang hoạt động, đã có đăng ký (`TC05`, `TC14`) |
| Lớp học | `IELTS-FND-K01` | `40000000-0000-4000-8000-000000000001` | `enrolling`, sĩ số `2/12`, đã có `HV-2026-001` & `HV-2026-002` (`TC07`, `TC09`, `TC10`, `TC14`) |
| Lớp học | `KID-ST-K01` | `40000000-0000-4000-8000-000000000003` | `enrolling`, sĩ số `2/8`, khóa `KID-ST` (`3.200.000 đ`) (`TC13`) |
| Lớp học | `TOEIC-600-K01` | `40000000-0000-4000-8000-000000000004` | `enrolling`, **đã đầy `2/2`** (`TC11`) |
| Lớp học | `IELTS-65-K01` | `40000000-0000-4000-8000-000000000005` | `enrolling`, **còn đúng 1 chỗ cuối `1/2`** (`TC12`) |
| Lớp học | `TOEIC-750-K01` | `40000000-0000-4000-8000-000000000006` | `preparing`, **chưa có giáo viên** (`teacher_id = null`) (`TC07`, `TC08`) |
| Lớp học | `COM-INT-K01` | `40000000-0000-4000-8000-000000000007` | `in_progress` (`TC08`) |
| Lớp học | `IELTS-LEG-K00` | `40000000-0000-4000-8000-000000000008` | `completed` (`TC07`, `TC08`) |
| Lớp học | `KID-MV-K00` | `40000000-0000-4000-8000-000000000009` | `cancelled` (`TC07`, `TC08`) |
| Học viên | `HV-2026-001` | `50000000-0000-4000-8000-000000000001` | Nguyễn Văn An (`2001-05-14`), đã có `e001` ở `IELTS-FND-K01` (`TC10`, `TC12`, `TC14`, `TC16`) |
| Học viên | `HV-2026-002` | `50000000-0000-4000-8000-000000000002` | Trần Thị Bình (`1999-11-22`), đã có `e002` thu đủ (`TC12`, `TC17`) |
| Học viên | `HV-2026-003` | `50000000-0000-4000-8000-000000000003` | Lê Hoàng Cường (`2003-03-08`), đã có `e003` chưa thu (`TC14`, `TC17`, `TC18`) |
| Học viên | `HV-2026-005` | `50000000-0000-4000-8000-000000000005` | Võ Gia Em (`2015-06-18`, **< 18t**), có **2 người giám hộ active** (`TC04`) |
| Học viên | `HV-2026-006` | `50000000-0000-4000-8000-000000000006` | Đặng Ngọc Hân (`2014-08-25`, **< 18t**), đã đăng ký `KID-ST-K01`, chỉ có **1 người giám hộ active** là Đặng Thị Hương (`TC13`) |
| Học viên | `HV-2026-007` | `50000000-0000-4000-8000-000000000007` | Bùi Quốc Khánh (`2016-02-11`, **< 18t**), **chưa có người giám hộ** & chưa đăng ký (`TC13`) |
| Học viên | `HV-2026-010` | `50000000-0000-4000-8000-000000000010` | Hồ Thị Phương (`2004-04-28`, >= 18t), **chưa đăng ký lớp nào** (`TC08`, `TC09`, `TC11`, `TC15`) |
| Đăng ký | `e001` | `70000000-0000-4000-8000-000000000001` | `HV-2026-001` / `IELTS-FND-K01`: `6.000.000`, giảm `10%` → phải thu **`5.400.000`**, đã thu `2.000.000`, còn nợ **`3.400.000 đ`** |
| Đăng ký | `e002` | `70000000-0000-4000-8000-000000000002` | `HV-2026-002` / `IELTS-FND-K01`: phải thu `6.000.000`, đã thu `6.000.000`, còn nợ **`0 đ` (Đã thu đủ)** |
| Đăng ký | `e003` | `70000000-0000-4000-8000-000000000003` | `HV-2026-003` / `COM-BEG-K01`: phải thu `3.800.000`, đã thu `0`, còn nợ **`3.800.000 đ` (Chưa thu)** |
| Yêu cầu tư vấn | `c001` | `90000000-0000-4000-8000-000000000001` | Trần Minh Khôi, trạng thái `new` (`TC04`) |

---

## Phần 3 — Kịch bản kiểm thử chi tiết 18 TC (`TC01–TC18`)

> **Cách dùng:** Với mỗi TC, thực hiện lần lượt các bước, đối chiếu kết quả thực tế với phần **Kết quả mong đợi**, chụp ảnh lưu đúng tên file vào `docs/evidence/gl-57/`, sau đó điền kết quả vào tệp [`GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md`](./GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md).

---

### Nhóm A (`S21.2` — Đạt): Xác thực, Phân quyền & Đào tạo (`TC01–TC07`)

#### `TC01` — Đăng nhập đúng vai trò và điều hướng giao diện
- **Ánh xạ:** `FR01`, `BR01`, `NFR01`
- **Tiền điều kiện:** Chưa đăng nhập (cửa sổ Ẩn danh); DB đã reset và seed chuẩn.
- **Các bước thực hiện:**
  1. Truy cập `http://localhost:3000/login`.
  2. Lần lượt đăng nhập bằng 4 tài khoản mẫu (mật khẩu `GlobalLink@2026`), sau mỗi lần đăng nhập kiểm tra URL đích, tên/vai trò trên `Header`, danh sách mục trên `Sidebar`, rồi bấm **Đăng xuất** để thử vai trò tiếp theo:
     - `admin@globallink.edu.vn` → kiểm tra URL `/admin/accounts`.
     - `academic@globallink.edu.vn` → kiểm tra URL `/classes`.
     - `advisor@globallink.edu.vn` → kiểm tra URL `/students`.
     - `cashier@globallink.edu.vn` → kiểm tra URL `/payments/new`.
- **Kết quả mong đợi:**
  - Cả 4 tài khoản đăng nhập thành công (`POST /api/auth/login` trả `200`).
  - Điều hướng đúng route mặc định và Sidebar chỉ hiện các mục được phép theo ma trận quyền (ví dụ: `admin` thấy `Tài khoản`, `Yêu cầu tư vấn (xem)`, `Khóa học/Giáo viên/Lớp học (xem)`; `cashier` chỉ thấy `Tra cứu học viên`, `Lập phiếu thu`, `Danh sách phiếu thu`, `Công nợ`, `Danh sách đăng ký`).
- **Minh chứng:** `docs/evidence/gl-57/tc01-login-4-roles.jpg` (có thể ghép hoặc chụp `tc01a-admin.jpg`, `tc01b-academic.jpg`, `tc01c-advisor.jpg`, `tc01d-cashier.jpg`).

#### `TC02` — Từ chối đăng nhập sai, tài khoản bị khóa và cấm tự đăng ký công khai
- **Ánh xạ:** `FR01`, `FR03`, `BR01`, `NFR01`
- **Tiền điều kiện:** Đang ở `/login`.
- **Các bước thực hiện:**
  1. Nhập `advisor@globallink.edu.vn` với mật khẩu sai `SaiMatKhau@123` → bấm Đăng nhập.
  2. Nhập email không tồn tại `khongtontai@globallink.edu.vn` với mật khẩu `GlobalLink@2026` → bấm Đăng nhập.
  3. Quan sát trang `/login`: xác nhận **không có nút/link tự đăng ký**.
  4. Đăng nhập `admin@globallink.edu.vn` → vào `/admin/accounts` → tạo 1 tài khoản thử (`testlock@globallink.edu.vn`, vai trò `advisor`, mật khẩu `TestLock@2026`), sau đó mở chi tiết và **Khóa tài khoản** (`is_active = false`).
  5. Đăng xuất, thử đăng nhập lại bằng `testlock@globallink.edu.vn` / `TestLock@2026`.
  6. *(Kiểm tra tầng Supabase Auth)* Mở DevTools Console chạy đoạn mã sau (thay `<ANON_KEY>` bằng `NEXT_PUBLIC_SUPABASE_ANON_KEY`):
     ```js
     fetch('http://127.0.0.1:54321/auth/v1/signup', {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
         apikey: '<ANON_KEY>',
       },
       body: JSON.stringify({
         email: 'hacker-signup@example.com',
         password: 'Password@123',
       }),
     }).then(async (r) => console.log('Signup status:', r.status, await r.json()));
     ```
- **Kết quả mong đợi:**
  - Bước 1, 2, 5: Đều bị từ chối với thông báo tiếng Việt dễ hiểu (không tiết lộ stack trace / không phân biệt lộ thông tin nhạy cảm), không tạo phiên đăng nhập.
  - Bước 3: Không có chức năng tự đăng ký.
  - Bước 6: Supabase Auth từ chối tạo tài khoản (`422` / `signup_disabled` do `enable_signup = false` trong `supabase/config.jsonc`).
- **Minh chứng:** `docs/evidence/gl-57/tc02-login-rejected.jpg`.

#### `TC03` — Đăng xuất và bảo vệ phiên sau khi đăng xuất
- **Ánh xạ:** `FR01`, `NFR01`, `AU01`
- **Tiền điều kiện:** Đang đăng nhập bằng `advisor@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Bấm nút **Đăng xuất** ở góc phải `Header`.
  2. Sau khi chuyển về `/login`, bấm nút **Back** của trình duyệt và thử gõ trực tiếp URL `/students` và `/enrollments`.
  3. Mở DevTools Console, chạy:
     ```js
     Promise.all([
       fetch('/api/me'),
       fetch('/api/students'),
       fetch('/api/payments'),
     ]).then((rs) => rs.forEach(async (r) => console.log(r.url, r.status, await r.json())));
     ```
  4. **Kiểm tra đặc biệt (ghi nhận từ `GL-55`):** Từ `/login` (cùng tab, **không F5**), đăng nhập lại bằng `advisor@globallink.edu.vn` để thực hiện điều hướng mềm (`router.replace` + `router.refresh`). Quan sát nút **Đăng xuất** ở `Header`: có bị kẹt ở trạng thái spinner/disabled **`Đang đăng xuất...`** hay trở lại bình thường **`Đăng xuất`**?
- **Kết quả mong đợi:**
  - Bước 1: `POST /api/auth/logout` trả `200`, chuyển về `/login`.
  - Bước 2: Không truy cập lại được trang nội bộ, tự chuyển về `/login`.
  - Bước 3: Cả 3 API trả **`401`** với mã lỗi `UNAUTHORIZED`.
  - Bước 4: Nút **Đăng xuất** hiển thị bình thường, bấm được ngay (⚠️ nếu vẫn kẹt spinner `Đang đăng xuất...` ở `src/components/layout/Header.tsx`, **đánh FAIL và tạo Bug ở `S21.4`**!).
- **Minh chứng:** `docs/evidence/gl-57/tc03-logout-401.jpg` (và ảnh riêng nếu tái hiện lỗi nút Đăng xuất).

#### `TC04` — Phân quyền 2 lớp (UI + API trực tiếp + RLS) theo ma trận mục 2.2.2
- **Ánh xạ:** `FR02`, `BR02`, `NFR02`, `NFR03`, `AU01–AU06`, `AU09–AU10`
- **Tiền điều kiện:** Chạy ở từng phiên vai trò tương ứng.
- **Các bước thực hiện:**
  1. **Chưa đăng nhập (`AU01`):** Đã kiểm ở `TC03` (`GET /api/students`, `GET /api/payments` → `401`).
  2. **Đăng nhập `cashier@globallink.edu.vn` (`AU02`, `NFR03`):**
     - Thử gõ URL `/admin/accounts`, `/courses`, `/consultations` trên trình duyệt.
     - Mở DevTools Console kiểm tra API giới hạn 4 cột `cashier_students`:
       ```js
       fetch('/api/students')
         .then(async (r) => console.log('cashier /api/students:', r.status, await r.json()));
       fetch('/api/admin/accounts')
         .then(async (r) => console.log('cashier /api/admin/accounts:', r.status, await r.json()));
       ```
  3. **Đăng nhập `advisor@globallink.edu.vn` (`AU04`, `AU05`):**
     - Mở DevTools Console chạy:
       ```js
       fetch('/api/payments')
         .then(async (r) => console.log('advisor /api/payments:', r.status, await r.json()));
       fetch('/api/balances')
         .then(async (r) => console.log('advisor /api/balances:', r.status, await r.json()));
       ```
  4. **Đăng nhập `admin@globallink.edu.vn` (`AU06`):**
     - Mở DevTools Console chạy:
       ```js
       fetch('/api/consultations/90000000-0000-4000-8000-000000000001', {
         method: 'PATCH',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ status: 'processing', staff_note: 'test admin' }),
       }).then(async (r) => console.log('admin PATCH consultation:', r.status, await r.json()));
       ```
  5. **Đăng nhập `academic@globallink.edu.vn` (`AU09`, `AU10`):**
     - Mở DevTools Console chạy:
       ```js
       fetch('/api/students/50000000-0000-4000-8000-000000000005/guardians')
         .then(async (r) => console.log('academic GET guardians:', r.status, await r.json()));
       fetch('/api/students/50000000-0000-4000-8000-000000000005/guardians', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ full_name: 'Phụ huynh Test', relationship: 'Chú', phone: '0988999000' }),
       }).then(async (r) => console.log('academic POST guardian:', r.status, await r.json()));
       ```
- **Kết quả mong đợi:**
  - `cashier` vào trang ngoài quyền bị chuyển về **`/forbidden`**; `GET /api/admin/accounts` trả **`403 FORBIDDEN`**.
  - `cashier` gọi `GET /api/students` trả `200`, nhưng mỗi phần tử **chỉ có đúng 4 trường `id`, `student_code`, `full_name`, `phone`** (không có `date_of_birth`, `email`, `guardians`).
  - `advisor` gọi `GET /api/payments` trả **`403 FORBIDDEN`** (`AU04`); gọi `GET /api/balances` trả **`200`** (`AU05`).
  - `admin` gọi `PATCH /api/consultations/...` trả **`403 FORBIDDEN`** (`AU06`).
  - `academic` gọi `GET .../guardians` trả **`200`** (`AU09`); gọi `POST .../guardians` trả **`403 FORBIDDEN`** (`AU10`).
- **Minh chứng:** `docs/evidence/gl-57/tc04a-forbidden-page.jpg`, `docs/evidence/gl-57/tc04b-rbac-console.jpg`.

#### `TC05` — Quản lý chương trình và khóa học (không xóa vật lý)
- **Ánh xạ:** `FR04`, `BR03`, `DT01`
- **Tiền điều kiện:** Đăng nhập `academic@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/courses` → chuyển sang tab **Chương trình** → thêm chương trình mới `Tiếng Anh Học Thuật Test`.
  2. Chuyển sang tab **Khóa học** → thêm khóa học mới `ACAD-TEST` thuộc chương trình vừa tạo (trình độ `Intermediate`, `10` tuần, học phí `5.000.000 đ`). Tìm kiếm lại `ACAD-TEST` và sửa tên/mô tả.
  3. Mở chi tiết khóa học đã có đăng ký là **`IELTS-FND`** (`20000000-0000-4000-8000-000000000005`): xác nhận **không có nút xóa vật lý**, chỉ có nút **Ngừng hoạt động**.
  4. Thử gọi trực tiếp `DELETE` trên DevTools Console:
     ```js
     fetch('/api/courses/20000000-0000-4000-8000-000000000005', { method: 'DELETE' })
       .then((r) => console.log('DELETE course status:', r.status));
     ```
  5. Bấm **Ngừng hoạt động** cho khóa `ACAD-TEST` (tránh đổi `IELTS-FND` ngay để còn dùng cho các kiểm tra khác; nếu đã đổi thì bật lại).
  6. Đăng nhập `admin` và `advisor` vào `/courses`: xác nhận chỉ xem (không có nút thêm/sửa/ngừng hoạt động).
- **Kết quả mong đợi:**
  - Tạo, sửa, tìm kiếm chương trình và khóa học thành công (`DT01`).
  - Không có nút xóa vật lý; `DELETE /api/courses/...` trả **`405 Method Not Allowed`**.
  - Chuyển trạng thái ngừng hoạt động thành công; lịch sử đăng ký cũ không bị mất (`BR03`).
  - `admin` và `advisor` chỉ ở chế độ xem.
- **Minh chứng:** `docs/evidence/gl-57/tc05-courses-br03.jpg`.

#### `TC06` — Quản lý danh mục giáo viên
- **Ánh xạ:** `FR05`
- **Tiền điều kiện:** Đăng nhập `academic@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/teachers` → bấm **Thêm giáo viên**, nhập họ tên `Lê Giáo Viên Test`, SĐT `0909888777`, email `test.gv@globallink.edu.vn`, chuyên môn `IELTS Speaking`.
  2. Tìm kiếm lại `Lê Giáo Viên Test`, mở chi tiết và chỉnh sửa chuyên môn.
  3. Đổi trạng thái làm việc sang **Đã nghỉ** (xác nhận trong `ConfirmDialog`), sau đó kích hoạt lại **Đang làm việc**.
  4. Đăng nhập `admin` vào `/admin/accounts`: xác nhận **không có tài khoản** `test.gv@globallink.edu.vn` (giáo viên chỉ là dữ liệu danh mục, không đăng nhập).
  5. Kiểm tra `admin`/`advisor` vào `/teachers` chỉ xem; `cashier` bị chặn về `/forbidden`.
- **Kết quả mong đợi:**
  - Thêm, sửa, tìm kiếm và đổi trạng thái giáo viên hoạt động chính xác; không có nút xóa vật lý.
  - Giáo viên không có tài khoản trong `/admin/accounts`.
- **Minh chứng:** `docs/evidence/gl-57/tc06-teachers.jpg`.

#### `TC07` — Mở lớp và kiểm soát quy tắc chuyển trạng thái lớp
- **Ánh xạ:** `FR06`, `BR04`, bảng 2.5.1, `DT02`
- **Tiền điều kiện:** Đăng nhập `academic@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/classes` → mở lớp **`TOEIC-750-K01`** (đang ở **`Chuẩn bị`**, **chưa có giáo viên**) → thử chuyển trạng thái sang **`Đang tuyển sinh`**.
  2. Bấm chỉnh sửa lớp `TOEIC-750-K01`, gán giáo viên đang hoạt động (ví dụ `Phạm Đức Huy`), lưu lại → chuyển sang **`Đang tuyển sinh`**.
  3. Mở lớp **`IELTS-FND-K01`** (`Đang tuyển sinh`, sĩ số **`2/12`**):
     - Thử chuyển sang **`Đã hủy`**.
     - Thử sửa `Sĩ số tối đa` từ `12` xuống **`1`** (< `2` đã đăng ký).
  4. Mở lớp **`IELTS-LEG-K00`** (`Đã kết thúc`) và **`KID-MV-K00`** (`Đã hủy`): xác nhận không còn nút chuyển trạng thái nào.
  5. Đối chiếu sĩ số trên danh sách `/classes`: `IELTS-FND-K01` = `2/12`, `TOEIC-600-K01` = `2/2`, `IELTS-65-K01` = `1/2`.
- **Kết quả mong đợi:**
  - Bước 1: Bị chặn với **`409 TEACHER_REQUIRED`** (*"Cần gán giáo viên trước khi mở tuyển sinh"*).
  - Bước 2: Sau khi gán giáo viên thì chuyển sang `Đang tuyển sinh` thành công.
  - Bước 3: Hủy lớp đã có học viên bị chặn **`409 CLASS_HAS_ENROLLMENTS`**; hạ sĩ số dưới `2` bị chặn **`409 MAX_STUDENTS_BELOW_ENROLLED`**.
  - Bước 4: Trạng thái kết thúc không thể chuyển tiếp; sĩ số khớp chính xác CSDL.
- **Minh chứng:** `docs/evidence/gl-57/tc07-classes-status.jpg`.

---

### Chạy script Live Integration đối chiếu cho Nhóm A (`TC01–TC07`)

Sau khi hoàn tất kiểm thử thủ công `TC01–TC07`, chạy lệnh sau để lưu bằng chứng tự động tầng API/DB/RLS:

```bash
{
  node tests/auth-login-live-integration.mjs
  node tests/dashboard-shell-live-integration.mjs
  node tests/rls-live-integration.mjs
  node tests/accounts-live-integration.mjs
  node tests/catalog-live-integration.mjs
  node tests/teachers-live-integration.mjs
  node tests/classes-live-integration.mjs
} | tee docs/evidence/gl-57/live-tc01-tc07.txt
```

---

### Nhóm B (`S21.3` — Phụng): Học viên, Người giám hộ & Đăng ký lớp (`TC08–TC15`)

> **⚠️ Bắt buộc Reset DB trước khi bắt đầu Nhóm B** để đưa mọi lớp, học viên, sĩ số và công nợ về đúng dữ liệu mẫu chuẩn:
> ```bash
> npx -y supabase db reset && npm run seed
> ```

#### `TC08` — Từ chối đăng ký lớp không ở trạng thái `Đang tuyển sinh`
- **Ánh xạ:** `FR08`, `BR05`, `EN02`
- **Tiền điều kiện:** Đăng nhập `advisor@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/enrollments/new`, kiểm tra bước chọn lớp: chỉ hiển thị các lớp đang ở trạng thái **`Đang tuyển sinh`** (không xuất hiện `TOEIC-750-K01`, `COM-INT-K01`, `IELTS-LEG-K00`, `KID-MV-K00`).
  2. Mở DevTools Console, gọi trực tiếp `POST /api/enrollments` cho học viên `HV-2026-010` vào cả 4 lớp không tuyển sinh:
     ```js
     const nonEnrolling = [
       ['preparing', '40000000-0000-4000-8000-000000000006'],
       ['in_progress', '40000000-0000-4000-8000-000000000007'],
       ['completed', '40000000-0000-4000-8000-000000000008'],
       ['cancelled', '40000000-0000-4000-8000-000000000009'],
     ];
     for (const [label, class_id] of nonEnrolling) {
       const res = await fetch('/api/enrollments', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           student_id: '50000000-0000-4000-8000-000000000010',
           class_id,
           discount_percent: 0,
         }),
       });
       console.log(label, res.status, await res.json());
     }
     ```
- **Kết quả mong đợi:** Cả 4 request đều trả **`409`** với mã lỗi **`CLASS_NOT_ENROLLING`** (*"Lớp hiện không nhận đăng ký"*); không tạo thêm dòng nào trong `/enrollments`.
- **Minh chứng:** `docs/evidence/gl-57/tc08-class-not-enrolling.jpg`.

#### `TC09` — Đăng ký lớp thành công và tính đúng công thức mục 2.5.2
- **Ánh xạ:** `FR08`, `BR09`, `BR10`, `EN01`, `DT03`
- **Tiền điều kiện:** Đăng nhập `advisor@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/enrollments/new`.
  2. Chọn học viên **`HV-2026-010`** (Hồ Thị Phương, sinh `2004-04-28`, >= 18 tuổi).
  3. Chọn lớp **`IELTS-FND-K01`** (đang `2/12` chỗ, học phí niêm yết `6.000.000 đ`).
  4. Nhập mức giảm **`10`** (`10%`), kiểm tra số tiền tạm tính hiển thị **`5.400.000 đ`**, rồi xác nhận đăng ký.
  5. Kiểm tra lại `/classes` (sĩ số `IELTS-FND-K01`), `/enrollments` và `/balances`.
- **Kết quả mong đợi:**
  - `POST /api/enrollments` trả **`201 Created`**.
  - Bản ghi lưu đúng: `applied_fee = 6.000.000 đ`, `discount_percent = 10%`, `amount_due = 5.400.000 đ` (= `6.000.000 × (1 − 10/100)`).
  - Sĩ số `IELTS-FND-K01` tăng từ `2/12` lên **`3/12`**; công nợ của `HV-2026-010` hiện đúng **`5.400.000 đ`** (`Chưa thu`).
- **Minh chứng:** `docs/evidence/gl-57/tc09-enroll-success.jpg`.

#### `TC10` — Từ chối đăng ký trùng cùng một lớp
- **Ánh xạ:** `BR07`, `EN04`, `DT04`
- **Tiền điều kiện:** Đăng nhập `advisor@globallink.edu.vn`. Học viên `HV-2026-001` đã đăng ký `IELTS-FND-K01` (`e001`).
- **Các bước thực hiện:**
  1. Trên `/enrollments/new`, chọn **`HV-2026-001`** và lớp **`IELTS-FND-K01`**, bấm xác nhận đăng ký.
  2. (Tùy chọn đối chiếu API) Chạy trên Console:
     ```js
     fetch('/api/enrollments', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({
         student_id: '50000000-0000-4000-8000-000000000001',
         class_id: '40000000-0000-4000-8000-000000000001',
         discount_percent: 0,
       }),
     }).then(async (r) => console.log('TC10:', r.status, await r.json()));
     ```
- **Kết quả mong đợi:** Trả **`409 DUPLICATE_ENROLLMENT`** (*"Học viên đã đăng ký lớp này"*); sĩ số lớp không đổi.
- **Minh chứng:** `docs/evidence/gl-57/tc10-duplicate-enrollment.jpg`.

#### `TC11` — Từ chối đăng ký khi lớp đã đủ sĩ số
- **Ánh xạ:** `BR06`, `EN03`
- **Tiền điều kiện:** Lớp **`TOEIC-600-K01`** (`40000000-...-0004`) đang đầy **`2/2`** học viên trong seed.
- **Các bước thực hiện:**
  1. Trên `/enrollments/new`, thử chọn lớp **`TOEIC-600-K01`** cho **`HV-2026-010`** (quan sát trạng thái hết chỗ trên giao diện).
  2. Gọi trực tiếp `POST /api/enrollments` trên DevTools Console:
     ```js
     fetch('/api/enrollments', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({
         student_id: '50000000-0000-4000-8000-000000000010',
         class_id: '40000000-0000-4000-8000-000000000004',
         discount_percent: 0,
       }),
     }).then(async (r) => console.log('TC11:', r.status, await r.json()));
     ```
- **Kết quả mong đợi:** Giao diện cảnh báo lớp đã hết chỗ; API trả **`409 CLASS_FULL`** (*"Lớp đã hết chỗ"*); sĩ số giữ nguyên **`2/2`**.
- **Minh chứng:** `docs/evidence/gl-57/tc11-class-full.jpg`.

#### `TC12` — Hai yêu cầu đồng thời tranh chỗ cuối cùng (Concurrency)
- **Ánh xạ:** `BR06`, `BR13`, `NFR04`, `EN07`
- **Tiền điều kiện:** Lớp **`IELTS-65-K01`** (`40000000-...-0005`) còn đúng **1 chỗ cuối (`1/2`)** (mới có `HV-2026-009`).
- **Các bước thực hiện:**
  1. Đăng nhập `advisor@globallink.edu.vn`, mở DevTools Console và gửi **đồng thời 2 yêu cầu** cho `HV-2026-001` và `HV-2026-002` cùng tranh chỗ cuối của `IELTS-65-K01`:
     ```js
     const enroll = (student_id, label) =>
       fetch('/api/enrollments', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           student_id,
           class_id: '40000000-0000-4000-8000-000000000005',
           discount_percent: 0,
         }),
       }).then(async (r) => ({ label, status: r.status, body: await r.json() }));

     Promise.all([
       enroll('50000000-0000-4000-8000-000000000001', 'HV-2026-001'),
       enroll('50000000-0000-4000-8000-000000000002', 'HV-2026-002'),
     ]).then((results) => console.log('TC12 results:', results));
     ```
  2. Tải lại `/classes` kiểm tra sĩ số `IELTS-65-K01`.
  3. Đối chiếu thêm bằng script live DB chuẩn `node tests/enrollment-tc12-integration.mjs` (ở cuối Nhóm B).
- **Kết quả mong đợi:**
  - **Đúng 1 yêu cầu thành công (`201`)**, **đúng 1 yêu cầu bị từ chối (`409 CLASS_FULL`)** nhờ khóa dòng `SELECT ... FOR UPDATE` trong `create_enrollment`.
  - Sĩ số `IELTS-65-K01` là **`2/2`**, tuyệt đối không vượt lên `3/2`.
- **Minh chứng:** `docs/evidence/gl-57/tc12-concurrency-last-seat.jpg` + log trong `live-tc08-tc18.txt`.

#### `TC13` — Kiểm tra bắt buộc người giám hộ cho học viên dưới 18 tuổi (`BR08`)
- **Ánh xạ:** `FR07`, `BR08`, `EN05`
- **Tiền điều kiện:** Đăng nhập `advisor@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Trên `/enrollments/new`, chọn **`HV-2026-007`** (Bùi Quốc Khánh, sinh `2016-02-11`, **chưa có người giám hộ**) và thử đăng ký vào lớp **`KID-ST-K01`**.
  2. *(Kiểm tra API)* Chạy `POST /api/enrollments` cho `HV-2026-007` vào `KID-ST-K01`:
     ```js
     fetch('/api/enrollments', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({
         student_id: '50000000-0000-4000-8000-000000000007',
         class_id: '40000000-0000-4000-8000-000000000003',
         discount_percent: 0,
       }),
     }).then(async (r) => console.log('TC13 before guardian:', r.status, await r.json()));
     ```
  3. Bổ sung 1 người giám hộ đang hoạt động (`is_active = true`, ví dụ `Bùi Văn Minh`, quan hệ `Cha`, SĐT `0988777666`) cho `HV-2026-007` (ngay trên `/enrollments/new` hoặc trong `/students`), sau đó đăng ký lại **`KID-ST-K01`**.
  4. Mở hồ sơ **`HV-2026-006`** (Đặng Ngọc Hân, < 18t, đã đăng ký `KID-ST-K01`, chỉ có duy nhất 1 người giám hộ active là **`Đặng Thị Hương`**) → thử chuyển `Đặng Thị Hương` sang ngừng liên hệ (`is_active = false`).
- **Kết quả mong đợi:**
  - Bước 1–2: Bị chặn với **`409 GUARDIAN_REQUIRED`** (*"Học viên dưới 18 tuổi cần có người giám hộ trước khi đăng ký"*).
  - Bước 3: Sau khi thêm người giám hộ active thì đăng ký thành công (`201`), sĩ số `KID-ST-K01` tăng lên **`3/8`**.
  - Bước 4: Bị chặn **`409 LAST_GUARDIAN_REQUIRED`** (không cho ngừng liên hệ người giám hộ active duy nhất của học viên dưới 18t đã đăng ký lớp).
- **Minh chứng:** `docs/evidence/gl-57/tc13-guardian-br08.jpg`.

#### `TC14` — Đổi học phí khóa học không ảnh hưởng đăng ký cũ
- **Ánh xạ:** `BR09`
- **Tiền điều kiện:** `e001` của `HV-2026-001` ở `IELTS-FND-K01` đang có `applied_fee = 6.000.000 đ`, `discount = 10%`, `amount_due = 5.400.000 đ`.
- **Các bước thực hiện:**
  1. Đăng nhập `advisor`, vào `/enrollments` mở chi tiết đăng ký `e001` ghi nhận số `6.000.000 đ` / `5.400.000 đ`.
  2. Đăng nhập `academic`, vào `/courses` mở khóa **`IELTS-FND`**, sửa học phí niêm yết từ **`6.000.000 đ`** → **`6.800.000 đ`** (xác nhận cảnh báo BR09) và lưu.
  3. Đăng nhập lại `advisor`:
     - Kiểm tra lại `e001` của `HV-2026-001` ở `/enrollments` và `/balances`.
     - Đăng ký mới **`HV-2026-003`** vào lớp **`IELTS-FND-K01`** với mức giảm `0%`.
- **Kết quả mong đợi:**
  - Đăng ký cũ `e001` **giữ nguyên** `applied_fee = 6.000.000 đ`, `amount_due = 5.400.000 đ`.
  - Đăng ký mới của `HV-2026-003` áp dụng mức học phí mới **`6.800.000 đ`** (`amount_due = 6.800.000 đ`).
- **Minh chứng:** `docs/evidence/gl-57/tc14-fee-snapshot-br09.jpg`.

#### `TC15` — Kiểm soát mức giảm `0–50%` và phân quyền tạo đăng ký
- **Ánh xạ:** `BR02`, `BR10`, `EN06`, `AU07`
- **Tiền điều kiện:** Đăng nhập lần lượt `advisor`, rồi `cashier`, `academic`, `admin`.
- **Các bước thực hiện:**
  1. Với `advisor`: trên `/enrollments/new` thử nhập mức giảm `-5` và `51`; đồng thời chạy trên Console:
     ```js
     for (const d of [-5, 51]) {
       const res = await fetch('/api/enrollments', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           student_id: '50000000-0000-4000-8000-000000000010',
           class_id: '40000000-0000-4000-8000-000000000002',
           discount_percent: d,
         }),
       });
       console.log(`discount=${d}:`, res.status, await res.json());
     }
     ```
  2. Lần lượt đăng nhập `cashier`, `academic`, `admin` và gọi lại `POST /api/enrollments` hợp lệ (với `discount_percent: 0`) trên Console.
- **Kết quả mong đợi:**
  - Mức giảm `-5` và `51`: Trả **`400 INVALID_DISCOUNT`** (*"Mức giảm phải từ 0 đến 50%"*).
  - Cả 3 vai trò `cashier`, `academic`, `admin`: Trả **`403 FORBIDDEN`** ở cả API lẫn RPC `create_enrollment` (`AU07`).
- **Minh chứng:** `docs/evidence/gl-57/tc15-discount-and-role.jpg`.

---

### Nhóm C (`S21.3` — Phụng): Phiếu thu & Công nợ (`TC16–TC18`)

> **⚠️ Bắt buộc Reset DB trước khi bắt đầu Nhóm C** để `e001` có đúng số dư `3.400.000 đ` và `e003` còn nguyên `3.800.000 đ`:
> ```bash
> npx -y supabase db reset && npm run seed
> ```

#### `TC16` — Thu nhiều đợt hợp lệ, cập nhật công nợ tức thì và cấm sửa/xóa phiếu thu
- **Ánh xạ:** `FR09`, `FR10`, `BR11`, `BR12`, `PM01`, `PM06`, `DT06`
- **Tiền điều kiện:** Đăng nhập `cashier@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Vào `/balances`, kiểm tra **`HV-2026-001`** / đăng ký **`e001`** (`IELTS-FND-K01`): phải thu `5.400.000 đ`, đã thu `2.000.000 đ`, còn nợ **`3.400.000 đ`** (`Thu một phần`).
  2. Vào `/payments/new`, chọn `HV-2026-001` → đăng ký `e001` → nhập **`1.400.000`** (`Tiền mặt`, ghi chú `Thu đợt 2`) → xác nhận lập phiếu.
  3. Kiểm tra `/balances` và `/payments`.
  4. Lập tiếp phiếu thu đợt 3 cho `e001`: **`2.000.000`** (`Chuyển khoản`, ghi chú `Thu tất toán đợt 3`).
  5. Kiểm tra `/balances` bằng cả **`cashier`** lẫn **`advisor`** (kiểm tra thêm `advisor` có thấy lịch sử phiếu thu hay không).
  6. Mở chi tiết phiếu thu vừa lập: xác nhận **không có nút sửa/xóa**. Lấy `<PAYMENT_ID>` trên URL và chạy trên Console:
     ```js
     for (const method of ['PATCH', 'DELETE']) {
       const res = await fetch('/api/payments/<PAYMENT_ID>', { method });
       console.log(`payments ${method}:`, res.status);
     }
     ```
- **Kết quả mong đợi:**
  - Sau đợt 2: Đã thu **`3.400.000 đ`**, còn nợ **`2.000.000 đ`** (`Thu một phần`).
  - Sau đợt 3: Đã thu **`5.400.000 đ`**, còn nợ **`0 đ`** (`Đã thu đủ`), đồng bộ ngay lập tức cho cả `cashier` và `advisor`.
  - `advisor` chỉ thấy số phải thu/đã thu/còn nợ, **không** truy cập được danh sách/chi tiết phiếu thu.
  - `PATCH`/`DELETE /api/payments/<id>` trả **`405 Method Not Allowed`** (`BR12`, `PM06`).
- **Minh chứng:** `docs/evidence/gl-57/tc16-payments-and-balances.jpg`.

#### `TC17` — Từ chối số tiền `<= 0`, thu vượt nợ, đăng ký không tồn tại và sai vai trò
- **Ánh xạ:** `FR09`, `BR11`, `PM02`, `PM03`, `PM05`, `AU08`, `DT05`
- **Tiền điều kiện:** Đăng nhập `cashier@globallink.edu.vn`.
- **Các bước thực hiện:**
  1. Trên `/payments/new`, chọn đăng ký `e003` (`HV-2026-003`, còn nợ **`3.800.000 đ`**), thử nhập lần lượt `0`, `-500000`, `3900000`.
  2. Mở DevTools Console chạy kiểm tra API trực tiếp (kèm `e002` đã thu đủ và UUID giả không tồn tại):
     ```js
     const cases = [
       ['amount=0', '70000000-0000-4000-8000-000000000003', 0],
       ['amount=-500000', '70000000-0000-4000-8000-000000000003', -500000],
       ['exceeds_balance', '70000000-0000-4000-8000-000000000003', 3900000],
       ['already_paid_e002', '70000000-0000-4000-8000-000000000002', 100000],
       ['not_found', '00000000-0000-4000-8000-000000000999', 100000],
     ];
     for (const [label, enrollment_id, amount] of cases) {
       const res = await fetch('/api/payments', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           enrollment_id,
           amount,
           method: 'cash',
           note: `TC17 ${label}`,
         }),
       });
       console.log(label, res.status, await res.json());
     }
     ```
  3. Đăng nhập `advisor` (và `academic`/`admin`), gọi `POST /api/payments` hợp lệ cho `e003` (`100000`, `method: 'cash'`).
- **Kết quả mong đợi:**
  - `amount=0` và `amount=-500000`: **`400 INVALID_AMOUNT`** (*"Số tiền phải lớn hơn 0"*).
  - `exceeds_balance` và `already_paid_e002`: **`409 AMOUNT_EXCEEDS_BALANCE`** (*"Số tiền vượt số còn nợ"*).
  - `not_found`: **`404 NOT_FOUND`**.
  - Các vai trò khác `cashier`: **`403 FORBIDDEN`** (`AU08`, `PM05`).
- **Minh chứng:** `docs/evidence/gl-57/tc17-payment-validation.jpg`.

#### `TC18` — Toàn vẹn giao dịch: thu tiền đồng thời và rollback khi lỗi giữa chừng
- **Ánh xạ:** `BR11`, `BR13`, `NFR04`, `PM04`, `PM07`
- **Tiền điều kiện:** Đăng nhập `cashier@globallink.edu.vn`. Đăng ký `e003` (`HV-2026-003`) đang còn nợ đúng **`3.800.000 đ`**.
- **Các bước thực hiện:**
  1. **Kiểm tra thu tiền đồng thời (`PM04`/`PM07`):** Mở DevTools Console gửi **đồng thời 2 request `POST /api/payments`** cùng thu **`3.000.000 đ`** vào `e003` (tổng `6.000.000 đ > 3.800.000 đ`):
     ```js
     const pay = (label) =>
       fetch('/api/payments', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           enrollment_id: '70000000-0000-4000-8000-000000000003',
           amount: 3000000,
           method: 'bank_transfer',
           note: `TC18 concurrent ${label}`,
         }),
       }).then(async (r) => ({ label, status: r.status, body: await r.json() }));

     Promise.all([pay('req1'), pay('req2')]).then((results) =>
       console.log('TC18 results:', results)
     );
     ```
  2. Tải lại `/balances` và `/payments` kiểm tra số phiếu thu mới và số còn nợ của `e003`.
  3. **Kiểm tra rollback khi lỗi giữa chừng (`BR13`):** Đối chiếu kết quả tự động trong `unit-test-baseline.txt` (test `TC18 & BR13` của `tests/payments.test.ts`) và `live-tc08-tc18.txt` (`tests/payments-live-integration.mjs`).
- **Kết quả mong đợi:**
  - Nhờ `SELECT ... FOR UPDATE` trong `create_payment`, **đúng 1 request trả `201`** và **đúng 1 request trả `409 AMOUNT_EXCEEDS_BALANCE`**.
  - `e003` chỉ có **1 phiếu thu `3.000.000 đ`**, số còn nợ đúng **`800.000 đ`** (không bao giờ âm hoặc thu vượt).
  - Giao dịch lỗi không để lại dữ liệu dở dang (`BR13`).
- **Minh chứng:** `docs/evidence/gl-57/tc18-payment-concurrency.jpg` + log trong `live-tc08-tc18.txt`.

---

### Chạy script Live Integration đối chiếu cho Nhóm B & C (`TC08–TC18`)

```bash
npx -y supabase db reset && npm run seed
{
  node tests/students-live-integration.mjs
  node tests/guardians-live-integration.mjs
  node tests/enrollment-tc12-integration.mjs
  node tests/enrollments-ui-live-integration.mjs
  node tests/payments-live-integration.mjs
  node tests/balances-live-integration.mjs
} | tee docs/evidence/gl-57/live-tc08-tc18.txt
```

---

## Phần 4 — Quy trình xử lý Bug & Re-test Lần 2 (`S21.4` — Phụng)

1. Tổng hợp toàn bộ kết quả Lần 1 vào **Mục 4 & Mục 5** của [`GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md`](./GL-57_Bao_cao_kiem_thu_he_thong_P0_TC01_TC18.md).
2. Với **mỗi TC bị `FAIL`**: tạo 1 issue loại **`Bug`** trên Jira:
   - **Summary:** `[BUG][GL-57][TCxx] Mô tả ngắn gọn lỗi`
   - **Priority/Severity:** `Critical` (lỗ hổng phân quyền/sai tiền/vượt sĩ số) · `High` (chặn luồng P0) · `Medium` (lỗi trạng thái UI như spinner logout ở `TC03`) · `Low` (hiển thị nhỏ).
   - **Description:** Môi trường, bước tái hiện, kết quả mong đợi vs thực tế, đính kèm ảnh/log minh chứng và liên kết (`relates to`) với `GL-57`.
3. Sau khi sửa lỗi trên mã nguồn:
   ```bash
   npm run lint && npx tsc --noEmit && npm test && npm run build
   ```
4. Khởi động lại server bản production mới, chạy lại **toàn bộ các TC từng Fail** + kiểm tra hồi quy nhanh các luồng liên quan, chụp ảnh minh chứng đặt tên `retest-tcXX-*.jpg`, điền cột **Kết quả Re-test (Lần 2)** trong báo cáo và đóng các Bug trên Jira.
5. Hoàn tất báo cáo, push nhánh `test/GL-57-kiem-thu-he-thong-p0`, tạo Pull Request và chuyển `S21.1–S21.4` + `GL-57` sang `Done`.
