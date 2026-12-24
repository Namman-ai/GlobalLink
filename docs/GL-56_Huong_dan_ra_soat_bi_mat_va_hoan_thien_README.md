# GL-56 [T12] — Hướng dẫn rà soát bí mật trước khi nộp và hoàn thiện README

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Trung tâm Anh ngữ Global Link |
| **Mã ticket** | `GL-56` (`[T12] Rà soát bí mật trước khi nộp`, Epic `E7`, Sprint 2) |
| **Nhánh Git** | `chore/GL-56-ra-soat-bi-mat-va-readme` |
| **Phụ trách (theo `docs/Phan_chia_task.md`)** | Phụng |
| **Yêu cầu liên quan** | `NFR08` (Bảo trì: cấu trúc phân lớp, `README.md`, `.env.example`), `NFR10` (An toàn AI: khóa API chỉ ở phía máy chủ), bổ trợ `TC27` của `GL-58` |
| **Tài liệu báo cáo đi kèm** | [`./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md`](./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md) |
| **Thư mục lưu minh chứng** | `./evidence/gl-56/` |

---

## Phần 1 — Chuẩn bị và quy ước làm việc

### 1.1. Kiểm tra nhánh Git và trạng thái kho mã

Mở **Terminal** tại thư mục gốc dự án (`/Users/looking/GlobalLink`) và kiểm tra nhánh hiện tại:

```bash
git branch --show-current
git status -s
```

* Kỳ vọng nhánh hiện tại là **`chore/GL-56-ra-soat-bi-mat-va-readme`**.
* **Lưu ý tách biệt thay đổi `GL-59`:** Nếu working tree đang còn các tệp chưa commit từ `GL-59` (`docs/GL-59_Huong_dan_deploy_vercel.md`, `docs/Thu_tu_thuc_hien_task.md`) hoặc chỉnh sửa cục bộ `.env.example`, nên quyết định rõ ràng trước khi commit để PR của `GL-56` chỉ gom đúng các thay đổi thuộc phạm vi rà soát bí mật, `.env.example`, `README.md`, báo cáo và minh chứng `GL-56`.

### 1.2. Tạo thư mục lưu minh chứng

```bash
mkdir -p docs/evidence/gl-56
```

### 1.3. Quy tắc bảo mật khi lưu minh chứng

* **Tuyệt đối không** lưu tệp log, ảnh chụp màn hình hoặc văn bản chứa **giá trị khóa thật** (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, mật khẩu DB Supabase Cloud, token JWT thật).
* Nếu chụp màn hình cấu hình **Vercel Environment Variables** hoặc **Supabase Dashboard**, đảm bảo giá trị khóa đang ở chế độ **ẩn (masked)** hoặc **che mờ** trước khi lưu vào `docs/evidence/gl-56/`.
* Khi lệnh quét không trả về kết quả (exit code sạch), có thể lưu ảnh chụp Terminal hoặc tệp `.txt` tóm tắt lệnh đã chạy và kết quả `0 phát hiện`.

---

## Phần 2 — Quy trình rà soát bí mật theo từng hạng mục (`SEC01`–`SEC08`)

Thực hiện tuần tự từng hạng mục bên dưới và ghi kết quả thực tế vào [`./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md`](./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md).

### `SEC01` — Kiểm tra tệp nhạy cảm có bị Git theo dõi (tracked)

* **Mục tiêu:** Đảm bảo không có tệp chứa bí mật (`.env`, `.env.local`, khóa riêng `.pem`/`.key`, thông tin đăng nhập) bị commit vào kho mã Git.
* **Lệnh kiểm tra:**
  ```bash
  git ls-files | grep -E '(^|/)\.env|\.pem$|\.key$|secret|credential'
  ```
* **Tiêu chí ĐẠT (`PASS`):**
  * Trong nhóm `.env*`, **chỉ** xuất hiện `.env.example`.
  * Không có tệp `.env`, `.env.local`, `.env.*.local`, `*.pem`, `*.key`.
  * *(Các ảnh minh chứng hợp lệ đã được kiểm tra từ `GL-58` như `docs/evidence/gl-58/tc27-retention-cron-and-secrets*.jpg` là bình thường, nhưng sẽ được rà soát trực quan thêm ở `SEC08`.)*
* **Tiêu chí KHÔNG ĐẠT (`FAIL`):** Xuất hiện bất kỳ tệp `.env` thật, khóa riêng tư hoặc tệp chứa credential.
* **Minh chứng:** Lưu ảnh chụp kết quả Terminal vào `docs/evidence/gl-56/sec01-tracked-files.png` (hoặc ghi log vào `docs/evidence/gl-56/sec01-tracked-files.txt`).
* **Cách xử lý nếu `FAIL`:**
  1. Gỡ tệp khỏi Git index nhưng giữ bản cục bộ: `git rm --cached <ten-file>`.
  2. Bổ sung mẫu tên tệp vào `.gitignore`.
  3. **Xoay/thu hồi (rotate)** toàn bộ khóa đã nằm trong tệp đó (xem thêm `SEC03`).

---

### `SEC02` — Quét chuỗi khóa/token bị ghi cứng (hardcode) trong mã nguồn hiện tại

* **Mục tiêu:** Phát hiện các khóa API Google Gemini (`AIza...`), khóa bí mật Supabase (`sb_secret_...`, `sbp_...`) hoặc JWT (`eyJhbGci...`) vô tình dán trực tiếp trong code, script, test hoặc tài liệu.
* **Lệnh kiểm tra:**
  ```bash
  git grep -nE 'AIza[0-9A-Za-z_-]{20,}|sb_secret_[0-9A-Za-z_-]+|sbp_[0-9A-Za-z_-]+|eyJhbGciOi[0-9A-Za-z._-]{20,}'
  ```
* **Tiêu chí ĐẠT (`PASS`):**
  * Không có kết quả khớp khóa Gemini thật, khóa Supabase Cloud thật hoặc token cá nhân.
  * *(Nếu có JWT demo cố định của Supabase Local mặc định trong tệp test/docs cục bộ, cần đối chiếu kỹ payload để chắc chắn đó chỉ là khóa mặc định local, không phải khóa project Cloud thật, và ghi chú rõ trong báo cáo.)*
* **Tiêu chí KHÔNG ĐẠT (`FAIL`):** Xuất hiện bất kỳ khóa API, token hay JWT thật của dự án Cloud hoặc tài khoản cá nhân.
* **Minh chứng:** Lưu kết quả lệnh (chỉ ghi `0 match` hoặc tên tệp + dòng **đã che khóa**, tuyệt đối không chép nguyên chuỗi khóa) vào `docs/evidence/gl-56/sec02-hardcoded-secrets.txt`.
* **Cách xử lý nếu `FAIL`:** Thay bằng biến môi trường `process.env.<TEN_BIEN>`, cập nhật `.env.example`, và xoay khóa ngay trên nhà cung cấp.

---

### `SEC03` — Quét bí mật trong toàn bộ lịch sử Git

* **Mục tiêu:** Đảm bảo không có tệp `.env` hoặc khóa thật từng bị commit rồi xóa ở các commit sau (vì lịch sử Git vẫn giữ lại dữ liệu).
* **Lệnh kiểm tra:**
  ```bash
  git log --all --stat -- '.env' '.env.local' '.env.*.local'
  git log --all -G 'AIza[0-9A-Za-z_-]{20,}|sb_secret_[0-9A-Za-z_-]+|sbp_[0-9A-Za-z_-]+' --oneline
  ```
* **Tiêu chí ĐẠT (`PASS`):** Cả 2 lệnh đều không trả về commit chứa tệp `.env` thật hoặc khóa thật.
* **Tiêu chí KHÔNG ĐẠT (`FAIL`):** Có bất kỳ commit nào trong lịch sử từng chứa tệp môi trường thật hoặc khóa bí mật thật.
* **Minh chứng:** Lưu đầu ra lệnh vào `docs/evidence/gl-56/sec03-git-history.txt` (nếu có match, **không** dán giá trị khóa).
* **Cách xử lý bắt buộc nếu `FAIL`:**
  1. **Xoay / thu hồi (rotate) khóa ngay lập tức** trên Google AI Studio (`GEMINI_API_KEY`), Supabase Dashboard (`service_role` / access token) hoặc Vercel (`CRON_SECRET`) — *việc chỉ xóa ở commit mới là **không đủ** vì lịch sử cũ vẫn truy cập được.*
  2. Cập nhật khóa mới vào `.env.local` và Vercel Environment Variables, sau đó redeploy.
  3. Ghi nhận sự cố, thời điểm xoay khóa và xác nhận khóa cũ đã vô hiệu hóa vào Mục 4 của báo cáo `GL-56`.

---

### `SEC04` — Kiểm tra ranh giới biến server-only và `createAdminClient()` (`NFR10`)

* **Mục tiêu:** Xác nhận khóa nhạy cảm chỉ được đọc phía máy chủ, không có tiền tố `NEXT_PUBLIC_`, không bị gọi trong Client Component (`'use client'`), và `createAdminClient()` chỉ xuất hiện đúng phạm vi thiết kế.
* **Lệnh kiểm tra:**
  ```bash
  git grep -nE 'GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|CRON_SECRET|createAdminClient' src/ scripts/
  git grep -n "NEXT_PUBLIC_" src/
  git grep -nE 'console\.(log|info|warn|error).*process\.env' src/ scripts/
  ```
* **Tiêu chí ĐẠT (`PASS`):**
  * Chỉ có **`NEXT_PUBLIC_SUPABASE_URL`** và **`NEXT_PUBLIC_SUPABASE_ANON_KEY`** mang tiền tố `NEXT_PUBLIC_`.
  * `createAdminClient()` trong `src/` chỉ được định nghĩa tại `src/lib/supabase/admin.ts` và chỉ được gọi ở đúng **2 nơi phía máy chủ**:
    1. `src/services/accounts.service.ts` (quản lý tài khoản nhân viên `GL-31`)
    2. `src/app/api/chat/_chatbot/session.ts` (lưu & dọn phiên hội thoại `GL-49`)
  * Ngoài `src/`, chỉ `scripts/seed.mjs` đọc `SUPABASE_SERVICE_ROLE_KEY` cho mục đích seed dữ liệu.
  * Không có tệp `'use client'` nào tham chiếu biến bí mật hoặc `createAdminClient`.
  * Không có lệnh `console.*` nào in trực tiếp `process.env` hoặc giá trị khóa.
* **Tiêu chí KHÔNG ĐẠT (`FAIL`):** Bất kỳ biến bí mật nào lộ sang client, gắn `NEXT_PUBLIC_`, xuất hiện ở nơi ngoài 2 file trên hoặc bị ghi ra log.
* **Minh chứng:** Lưu kết quả lệnh vào `docs/evidence/gl-56/sec04-server-boundary.txt`.
* **Cách xử lý nếu `FAIL`:** Chuyển đoạn xử lý về Route Handler / Server Service, bỏ tiền tố `NEXT_PUBLIC_` khỏi biến bí mật và loại bỏ mọi dòng log chứa dữ liệu nhạy cảm.

---

### `SEC05` — Kiểm tra bundle phía client sau production build (`NFR10`)

* **Mục tiêu:** Chứng minh quá trình build của Next.js không đóng gói tên/giá trị biến bí mật phía máy chủ vào mã JavaScript gửi xuống trình duyệt (`.next/static/`).
* **Lệnh kiểm tra:**
  ```bash
  npm run build
  grep -rnE 'SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|CRON_SECRET|AIza' .next/static/
  ```
* **Tiêu chí ĐẠT (`PASS`):**
  * `npm run build` hoàn tất sạch lỗi (`33/33` route).
  * Lệnh `grep` **không trả về bất kỳ dòng nào** (exit code `1`).
* **Tiêu chí KHÔNG ĐẠT (`FAIL`):** Có bất kỳ kết quả khớp nào trong `.next/static/`.
* **Minh chứng:** Lưu ảnh chụp/log Terminal (kèm xác nhận `0 match / exit code 1`) vào `docs/evidence/gl-56/sec05-client-bundle.png` hoặc `.txt`.
* **Cách xử lý nếu `FAIL`:** Truy ngược module import chéo giữa Client Component và Server Component/Service, tách phần server-only ra khỏi cây import client, build và quét lại.

---

### `SEC06` — Rà soát `.gitignore` và chuẩn hóa `.env.example` (`NFR08`)

* **Mục tiêu:** Đảm bảo `.gitignore` chặn đủ tệp nhạy cảm và `.env.example` chỉ chứa giá trị mẫu/rỗng, không chứa URL hay khóa dự án thật, đồng thời liệt kê đầy đủ toàn bộ biến môi trường đang được ứng dụng sử dụng.
* **Lệnh kiểm tra:**
  ```bash
  cat .gitignore
  cat .env.example
  ```
* **Điểm cần kiểm tra & sửa ngay trên `.env.example`:**
  * Hiện dòng 2 trong `.env.example` đang ghi:
    ```env
    NEXT_PUBLIC_SUPABASE_URL=https://tvj***vqd.supabase.co/rest/v1/
    ```
    Giá trị này vừa chứa **project ref thật** vừa bị dư hậu tố **`/rest/v1/`** (Supabase JS client tự nối path).
  * Cần sửa lại về placeholder sạch (hoặc để trống):
    ```env
    NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
    ```
* **Bảng đối chiếu đủ 9 biến môi trường đang sử dụng trong `src/` và `scripts/seed.mjs`:**

  | STT | Tên biến | Phạm vi | Bí mật? | Giá trị mẫu trong `.env.example` | Ghi chú |
  | :---: | :--- | :---: | :---: | :--- | :--- |
  | 1 | `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Không | `https://your-project-ref.supabase.co` | Không thêm đuôi `/rest/v1/` |
  | 2 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Không (phụ thuộc RLS) | *(để trống)* | Khóa `anon` công khai của Supabase |
  | 3 | `SUPABASE_SERVICE_ROLE_KEY` | **Chỉ Server / Seed** | **Có (Cao)** | *(để trống)* | Vượt RLS; không bao giờ đưa xuống client |
  | 4 | `GEMINI_API_KEY` | **Chỉ Server** | **Có (Cao)** | *(để trống)* | Khóa gọi Google Gemini API |
  | 5 | `GEMINI_MODEL` | Chỉ Server | Không | `gemini-3.5-flash-lite` | Mặc định theo `GL-43`/`GL-45` |
  | 6 | `CENTER_CONTACT_PHONE` | Chỉ Server | Không | *(để trống)* | SĐT chính thức cho allowlist chatbot |
  | 7 | `CENTER_CONTACT_EMAIL` | Chỉ Server | Không | *(để trống)* | Email chính thức cho allowlist chatbot |
  | 8 | `SEED_DEFAULT_PASSWORD` | Dev / Test (`seed.mjs`) | Không (local) | *(để trống)* | Không dùng mật khẩu yếu cho production |
  | 9 | `CRON_SECRET` | **Chỉ Server** | **Có (Cao)** | *(để trống)* | Xác thực route `/api/cron/chat-cleanup` |

* **Kiểm tra `.gitignore`:** Xác nhận đã chặn đủ `.env`, `.env*.local`, `.vercel`, `.next/`, `.DS_Store`, `*.pem`.
* **Tiêu chí ĐẠT (`PASS`):** `.gitignore` chặn đủ các mục trên; `.env.example` có đủ 9 biến, không còn project ref thật hay `/rest/v1/`, không có khóa thật nào.
* **Minh chứng:** Lưu diff `git diff .env.example` (hoặc nội dung sạch) vào `docs/evidence/gl-56/sec06-env-and-gitignore.txt`.

---

### `SEC07` — Rà soát cấu hình biến môi trường trên Vercel Production

* **Mục tiêu:** Đảm bảo môi trường Production trên Vercel (đã triển khai ở `GL-59`) được cấu hình an toàn và đúng chuẩn kỹ thuật.
* **Cách kiểm tra:** Đăng nhập Vercel Dashboard → dự án Global Link → **Settings → Environment Variables** và kiểm tra từng mục:
  1. Đã cấu hình đầy đủ biến server-side cho Production (`NEXT_PUBLIC_SUPABASE_URL` không có `/rest/v1/`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CRON_SECRET`, `CENTER_CONTACT_PHONE`, `CENTER_CONTACT_EMAIL`).
  2. `GEMINI_MODEL` đặt đúng **`gemini-3.5-flash-lite`**.
  3. `CRON_SECRET` là chuỗi ngẫu nhiên đủ mạnh (tối thiểu 32 ký tự), không dùng chuỗi ví dụ/mặc định.
  4. **Không** có biến bí mật nào mang tiền tố `NEXT_PUBLIC_`.
  5. Không cấu hình `SEED_DEFAULT_PASSWORD` yếu hoặc chạy `npm run seed` mặc định trên môi trường Production (nếu có tài khoản demo công khai, cân nhắc đổi mật khẩu mạnh trước hoặc sau buổi bảo vệ).
* **Tiêu chí ĐẠT (`PASS`):** Tất cả 5 kiểm tra trên đều đạt.
* **Minh chứng:** Ảnh chụp màn hình danh sách biến môi trường Vercel (ở trạng thái **ẩn giá trị**) lưu vào `docs/evidence/gl-56/sec07-vercel-env.png`. *(Nếu không có quyền truy cập Vercel tại thời điểm rà soát, ghi chú rõ `Pending` / chờ chủ dự án xác nhận.)*

---

### `SEC08` — Rà soát thủ công tài liệu `docs/` và ảnh minh chứng `docs/evidence/`

* **Mục tiêu:** Tránh rò rỉ khóa thật, mật khẩu thật, token hoặc thông tin nhạy cảm qua tệp Markdown, PDF/DOCX hoặc ảnh chụp màn hình trong `docs/`.
* **Cách kiểm tra:**
  1. Đọc rà lại [`./GL-59_Huong_dan_deploy_vercel.md`](./GL-59_Huong_dan_deploy_vercel.md) và các báo cáo mới (`GL-54`, `GL-55`, `GL-57`, `GL-58`).
  2. Tìm từ khóa nhạy cảm trong `docs/`:
     ```bash
     grep -rnE 'AIza|sb_secret_|sbp_|password\s*=|CRON_SECRET=.{10,}' docs/
     ```
  3. Mở kiểm tra nhanh các ảnh chụp màn hình liên quan đến cấu hình, API hoặc DevTools trong `docs/evidence/` (đặc biệt `docs/evidence/gl-58/tc27-retention-cron-and-secrets*.jpg`).
* **Tiêu chí ĐẠT (`PASS`):** Không có ảnh chụp hay tài liệu nào để lộ khóa API thật, `service_role` key thật, `CRON_SECRET` thật hoặc mật khẩu cơ sở dữ liệu Supabase Cloud.
* **Minh chứng:** Lưu ghi chú kiểm tra / danh sách thư mục đã rà soát vào `docs/evidence/gl-56/sec08-docs-evidence-review.txt`.
* **Cách xử lý nếu `FAIL`:** Che mờ ảnh hoặc xóa giá trị nhạy cảm trong tài liệu, xoay khóa ngay nếu đã push lên GitHub.

---

## Phần 3 — Hướng dẫn hoàn thiện `README.md` (`NFR08` — `SEC09`)

Hiện tại `/README.md` (và `/docs/README.md`) chỉ mới có 1 dòng tiêu đề. Hãy cập nhật `/README.md` theo khung 8 mục chuẩn bên dưới để giảng viên hoặc thành viên mới clone kho mã có thể nắm rõ kiến trúc và tự chạy lại dự án ngay.

### 3.1. Khung nội dung chuẩn cần có trong `/README.md`

1. **Giới thiệu dự án:**
   * Tên hệ thống: **Global Link — Hệ thống Quản lý Trung tâm Anh ngữ & Tư vấn AI**.
   * Mô tả ngắn 4 vai trò nội bộ (**Quản trị**, **Nhân viên học vụ**, **Nhân viên tư vấn**, **Thu ngân**) và cổng công khai (trang chủ `/`, **Chatbot AI** và biểu mẫu tư vấn `/tu-van`).
   * Link bản triển khai ổn định trên Vercel *(nếu muốn công khai)*.
2. **Công nghệ sử dụng (khớp `package.json`):**
   * Frontend / Full-stack: **Next.js `16.5.1`** (App Router), **React `19.3.1`**, **TypeScript `5`**, **Tailwind CSS `4`**, `lucide-react`.
   * Cơ sở dữ liệu & Xác thực: **Supabase** (Auth, PostgreSQL, Row Level Security, RPC), `@supabase/ssr`, `@supabase/supabase-js`.
   * AI Chatbot: **Google Gemini** (`@google/genai`, mặc định `gemini-3.5-flash-lite`).
   * Hạ tầng triển khai & Lịch dọn dữ liệu: **Vercel** + **Vercel Cron** (`vercel.json`, `/api/cron/chat-cleanup`).
3. **Cấu trúc thư mục (thể hiện rõ phân lớp 3 tầng đúng `NFR08`):**
   * `src/app/` & `src/components/`: **Tầng giao diện & Route Handlers** (App Router, các màn hình nội bộ/công khai, API routes).
   * `src/services/`: **Tầng nghiệp vụ** (xử lý logic, kiểm tra đầu vào, gọi RPC, ánh xạ lỗi).
   * `src/lib/`: **Tầng truy cập dữ liệu & tiện ích** (`supabase/client.ts`, `supabase/server.ts`, `supabase/public.ts`, `supabase/admin.ts`, phân quyền, session, errors).
   * `supabase/migrations/`: 6 file migration SQL (schema, RLS policies, views, RPC `create_enrollment`, `create_payment`, `purge_expired_chat_sessions`).
   * `scripts/`: Script nạp dữ liệu mẫu (`seed.mjs`, `seed-data.mjs`).
   * `tests/`: Unit test và kịch bản live integration test.
   * `docs/`: SRS, thiết kế kiến trúc, wireframe, báo cáo kiểm thử, đo hiệu năng, hướng dẫn deploy.
4. **Yêu cầu môi trường & Hướng dẫn cài đặt chạy cục bộ (Local):**
   * Yêu cầu: **Node.js >= 20**, **npm**, **Docker Desktop** (nếu chạy Supabase Local), khóa `GEMINI_API_KEY` (nếu test Chatbot AI thật).
   * Các bước:
     1. `npm install`
     2. Sao chép `.env.example` → `.env.local` và điền giá trị thực tế cục bộ.
     3. Khởi động Supabase Local & chạy lại 6 migration: `npx -y supabase start` → `npx -y supabase db reset`.
     4. Nạp 4 tài khoản mẫu & dữ liệu mẫu: `npm run seed` *(ghi chú rõ không dùng `SEED_DEFAULT_PASSWORD` mặc định cho môi trường production)*.
     5. Khởi chạy server phát triển: `npm run dev` (truy cập `http://localhost:3000`).
5. **Bảng biến môi trường:** Sao chép đầy đủ **9 biến** khớp `.env.example` (giống bảng ở `SEC06`), đánh dấu rõ các biến **Bí mật / chỉ chạy phía máy chủ**.
6. **Các lệnh thường dùng (`npm scripts`):**
   * `npm run dev`: chạy môi trường phát triển.
   * `npm run build`: đóng gói production build.
   * `npm run start`: chạy bản production cục bộ.
   * `npm run lint`: kiểm tra ESLint.
   * `npx tsc --noEmit`: kiểm tra kiểu TypeScript.
   * `npm test`: chạy toàn bộ unit test suite.
   * `npm run seed`: nạp dữ liệu mẫu idempotent.
7. **Triển khai Production (Vercel + Supabase Cloud):**
   * Liên kết tới [`docs/GL-59_Huong_dan_deploy_vercel.md`](./GL-59_Huong_dan_deploy_vercel.md).
8. **Tài liệu dự án liên quan:**
   * Liệt kê liên kết tới các tài liệu chính trong `docs/`:
     * `GL-61` (SRS), `GL-62` (Use Case / Activity / Sequence), `GL-63` (Thiết kế CSDL, phân quyền, kiến trúc), `GL-64` (Wireframe Figma).
     * `GL-43` (Spike Gemini), `GL-54` (Hiệu năng NFR05), `GL-55` (Responsive NFR09), `GL-56` (Rà soát bí mật & README), `GL-57` (Kiểm thử P0 TC01–TC18), `GL-58` (Kiểm thử chatbot & bảo mật TC19–TC27), `GL-59` (Hướng dẫn deploy Vercel).

### 3.2. Gợi ý bổ sung cho `docs/README.md` (tùy chọn)

Cập nhật ngắn gọn `/docs/README.md` thành bảng mục lục tra cứu nhanh toàn bộ tài liệu trong thư mục `docs/` để giảng viên chấm bài dễ tìm.

* **Tiêu chí ĐẠT (`PASS`):** `/README.md` đầy đủ 8 mục trên, thông tin phiên bản/lệnh/biến môi trường khớp mã nguồn thực tế, không chứa bí mật hay mật khẩu yếu production.
* **Minh chứng:** Ghi nhận commit/diff cập nhật `README.md` trong báo cáo `GL-56`.

---

## Phần 4 — Hồi quy cuối, điền báo cáo và bàn giao (`SEC10`)

### 4.1. Chạy kiểm tra tự động toàn diện lần cuối

```bash
npm run lint && npx tsc --noEmit && npm test && npm run build
```

* **Tiêu chí ĐẠT (`PASS`):**
  * `npm run lint`: `0` lỗi.
  * `npx tsc --noEmit`: `0` lỗi kiểu.
  * `npm test`: **`177/177`** test pass.
  * `npm run build`: build sạch **`33/33`** route.
* **Minh chứng:** Lưu ảnh chụp/log tóm tắt kết quả vào `docs/evidence/gl-56/sec10-regression-checks.png` (hoặc `.txt`).

### 4.2. Hoàn thiện báo cáo và đóng ticket `GL-56`

1. Mở [`./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md`](./GL-56_Bao_cao_ra_soat_bi_mat_va_NFR08.md) và điền đầy đủ:
   * Ngày thực hiện, commit SHA cuối cùng, thông tin môi trường chạy quét.
   * Kết quả thực tế, trạng thái `PASS`/`FAIL` và tên tệp minh chứng cho cả 10 hạng mục (`SEC01`–`SEC10`).
   * Cập nhật trạng thái xử lý phát hiện `#1` (`.env.example` dòng 2) và bất kỳ phát hiện mới nào ở Mục 4.
   * Phần **Kết luận nghiệm thu** ở cuối báo cáo.
2. Cập nhật trạng thái hoàn tất `GL-56` trong [`./Thu_tu_thuc_hien_task.md`](./Thu_tu_thuc_hien_task.md).
3. Kiểm tra lại `git status` và `git diff --cached` trước khi commit để chắc chắn không thêm nhầm `.env.local` hay file rác:
   ```bash
   git status
   ```
4. Commit, push nhánh `chore/GL-56-ra-soat-bi-mat-va-readme`, tạo Pull Request trên GitHub và merge vào `main`.
5. Chuyển ticket **`GL-56`** sang **Done** trên Jira (làm đầu vào minh chứng cho **`GL-67`**).
