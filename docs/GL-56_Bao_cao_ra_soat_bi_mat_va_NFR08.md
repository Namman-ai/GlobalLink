# DỰ ÁN TRUNG TÂM ANH NGỮ GLOBAL LINK
**TÀI LIỆU RÀ SOÁT BẢO MẬT & BÀN GIAO**  
**GL-56 [T12] — Báo cáo rà soát bí mật trước khi nộp và hoàn thiện README (NFR08, NFR10)**

---

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Trung tâm Anh ngữ Global Link |
| **Mã ticket** | GL-56 ([T12] Rà soát bí mật trước khi nộp, Epic E7, Sprint 2) |
| **Nhánh Git** | `chore/GL-56-ra-soat-bi-mat-va-readme` |
| **Người thực hiện** | Phụng |
| **Ngày thực hiện** | 24/12/2026 |
| **Commit hash cuối (được rà soát)** | `23c4b95` |
| **Yêu cầu liên quan** | NFR08 (Bảo trì: cấu trúc phân lớp, `README.md`, `.env.example`), NFR10 (An toàn AI: khóa API chỉ ở phía máy chủ), bổ trợ TC27 của GL-58 |
| **Hướng dẫn thực hiện đi kèm** | `GL-56_Huong_dan_ra_soat_bi_mat_va_hoan_thien_README.md` |
| **Minh chứng** | Ảnh chụp màn hình & file log sạch lưu tại `./evidence/gl-56/` |

---

## 1. Mục tiêu, phạm vi và tiêu chí nghiệm thu

* **Mục tiêu:** Rà soát toàn diện kho mã nguồn, lịch sử Git, bundle phía client, cấu hình môi trường, tài liệu/ảnh minh chứng và hoàn thiện `README.md` / `.env.example` trước khi bàn giao và bảo vệ đồ án.
* **Trong phạm vi:**
  * Quét tệp nhạy cảm được Git theo dõi và chuỗi khóa/token ghi cứng trong working tree (SEC01–SEC02).
  * Quét lịch sử Git toàn bộ các nhánh (SEC03).
  * Kiểm tra ranh giới server-only, `NEXT_PUBLIC_*`, `createAdminClient()` và log (SEC04).
  * Kiểm tra bundle client `.next/static/` sau production build (SEC05).
  * Rà soát `.gitignore`, chuẩn hóa `.env.example`, kiểm tra cấu hình Vercel Production và rà soát tài liệu/ảnh minh chứng trong `docs/` (SEC06–SEC08).
  * Hoàn thiện `README.md` theo tiêu chí NFR08 (SEC09).
  * Chạy hồi quy tự động cuối `lint`, `tsc --noEmit`, `npm test`, `npm run build` (SEC10).
* **Ngoài phạm vi:** Kiểm thử lại toàn bộ ca kiểm thử chức năng P0 TC01–TC18 (GL-57), chatbot/bảo mật runtime TC19–TC27 (GL-58), đo hiệu năng NFR05 (GL-54) và kiểm tra màn hình nhỏ NFR09 (GL-55).
* **Tiêu chí nghiệm thu (Exit Criteria):**
  * Đạt 10/10 (100%) hạng mục SEC01–SEC10 trạng thái PASS.
  * Không còn bí mật thật bị lộ trong working tree, lịch sử Git, bundle client, tài liệu hay ảnh minh chứng (nếu từng lộ thì đã xoay khóa mới).
  * `.env.example` sạch (không chứa project ref thật, đủ 9 biến môi trường) và `README.md` đầy đủ để người khác cài đặt, chạy và kiểm tra dự án.
  * Toàn bộ `npm run lint`, `npx tsc --noEmit`, `npm test` (177/177) và `npm run build` (33/33 route) đều đạt sạch lỗi.

---

## 2. Môi trường, phạm vi kho mã và công cụ rà soát

| Hạng mục | Thông số thực tế |
| :--- | :--- |
| **Hệ điều hành** | macOS 15.3.1 |
| **Node.js / npm** | Node.js v24.14.0 |
| **Git** | git 2.4x |
| **Kho mã (Repository)** | `Namman-ai/GlobalLink` (nhánh `chore/GL-56-ra-soat-bi-mat-va-readme`) |
| **Commit SHA rà soát** | `23c4b95` |
| **Công cụ rà soát** | `git ls-files`, `git grep`, `git log`, `grep` trên `.next/static/`, rà soát thủ công `docs/` & Vercel Dashboard |
| **URL Vercel Production (nếu kiểm tra)** | Chưa kiểm tra trực tiếp |

---

## 3. Kết quả rà soát chi tiết (SEC01–SEC10)

| Mã | Hạng mục kiểm tra | Lệnh / Cách kiểm tra | Tiêu chí đạt | Kết quả thực tế | Trạng thái (PASS/FAIL) | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC01** | Tệp nhạy cảm bị Git track | `git ls-files \| grep -E '(^\|/)\.env\|\.pem$\|\.key$\|secret\|credential'` | Chỉ có `.env.example` trong nhóm `.env*`; không có `.pem`/`.key`/credential | Không có kết quả khớp khóa Gemini thật, khóa Supabase Cloud thật hoặc token cá nhân. | **PASS** | `sec01-tracked-files.jpg` |
| **SEC02** | Khóa/token hardcode trong mã nguồn | `git grep -nE 'AIza[0-9A-Za-z_-]{20,}\|sb_secret_[0-9A-Za-z_-]+\|sbp_[0-9A-Za-z_-]+\|eyJhbGciOi[0-9A-Za-z._-]{20,}'` | Không có khóa Gemini, khóa Supabase Cloud hoặc JWT thật bị ghi cứng | 0 khóa thật (1 kết quả dương tính giả là chuỗi test giả lập tại `tests/chatbot-safety.test.ts:531`) | **PASS** | `sec02-hardcoded-secrets.jpg` |
| **SEC03** | Bí mật trong toàn bộ lịch sử Git | `git log --all --stat -- '.env' '.env.local' '.env.*.local'` và `git log --all -G '...' --oneline` | Không có commit cũ chứa `.env` thật hoặc khóa thật | Cả 2 lệnh đều không trả về commit chứa tệp `.env` thật hoặc khóa thật | **PASS** | `sec03-git-history.jpg` |
| **SEC04** | Ranh giới server-only & `createAdminClient()` | `git grep` biến bí mật, `NEXT_PUBLIC_`, `createAdminClient`, `console.*process.env` trong `src/`, `scripts/` | Chỉ 2 biến Supabase public có `NEXT_PUBLIC_`; `createAdminClient()` chỉ dùng tại `accounts.service.ts` và `_chatbot/session.ts` | - Chỉ có `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY` mang tiền tố `NEXT_PUBLIC_`<br>- `createAdminClient()` trong `src/` chỉ được định nghĩa tại `src/lib/supabase/admin.ts` và chỉ được gọi ở đúng 2 nơi phía máy chủ | **PASS** | `sec04-server-boundary.jpg` |
| **SEC05** | Bundle client sau production build | `npm run build && grep -rnE 'SUPABASE_SERVICE_ROLE_KEY\|GEMINI_API_KEY\|CRON_SECRET\|AIza' .next/static/` | build sạch lỗi; grep trả 0 kết quả khớp | - `npm run build` hoàn tất sạch lỗi (33/33 route).<br>- Lệnh `grep` không trả về bất kỳ dòng nào (exit code 1). | **PASS** | `sec05-client-bundle.jpg` |
| **SEC06** | Rà soát `.gitignore` và chuẩn hóa `.env.example` | Đọc `.gitignore`, `.env.example`, đối chiếu đủ 9 biến môi trường | `.gitignore` chặn đủ file nhạy cảm; `.env.example` sạch (không còn URL/ref thật, đủ 9 biến) | Vẫn đang chứa project ref thật; đã xoá link và test lại | L1: FAIL<br>**L2: PASS** | `sec06-env-and-gitignore.jpg` |
| **SEC07** | Biến môi trường Vercel Production | Kiểm tra trực tiếp trên Vercel Dashboard (Settings → Environment Variables) | Đủ biến server-side, `GEMINI_MODEL=gemini-3.5-flash-lite`, `CRON_SECRET` mạnh, không gắn `NEXT_PUBLIC_` cho khóa bí mật | Đạt 5 yêu cầu | **PASS** | `sec07-vercel-env.jpg` |
| **SEC08** | Rà soát `docs/` và ảnh minh chứng `docs/evidence/` | `grep` từ khóa nhạy cảm trong `docs/` + xem trực quan ảnh minh chứng | Không lộ khóa API, `service_role`, `CRON_SECRET` hay mật khẩu DB trong tài liệu/ảnh | Không lộ khóa API, `service_role`, `CRON_SECRET` hay mật khẩu DB trong `docs/` và `docs/evidence/` (chỉ khớp các chuỗi mẫu/lệnh kiểm tra và giá trị giả lập cục bộ `test-cron-secret-gl58`). | **PASS** | `sec08-docs-evidence-review.jpg` |
| **SEC09** | Hoàn thiện `README.md` (NFR08) | Đối chiếu 8 mục chuẩn với `package.json`, `.env.example`, `supabase/`, `docs/` | Có giới thiệu, tech stack, cấu trúc phân lớp, hướng dẫn cài đặt local, bảng 9 biến, scripts, link deploy & docs | Đã hoàn thành các yêu cầu | **PASS** | `README.md` |
| **SEC10** | Hồi quy tự động cuối | `npm run lint && npx tsc --noEmit && npm test && npm run build` | 0 lỗi lint/type, 177/177 test pass, 33/33 route build sạch | Đạt tất cả các test | **PASS** | `sec10-regression-checks.txt` |

---

## 4. Ghi nhận phát hiện và biện pháp khắc phục

| STT | Mức độ | Vị trí / Tệp | Mô tả phát hiện | Biện pháp khắc phục (bao gồm xoay khóa nếu cần) | Trạng thái | Commit / Xác nhận |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Trung bình | `.env.example` (dòng 2) | Biến `NEXT_PUBLIC_SUPABASE_URL` đang ghi URL dự án Supabase Cloud thật kèm hậu tố dư `/rest/v1/` (`https://tvj***vqd.supabase.co/rest/v1/`). | Xóa URL chứa project ref thật khỏi dòng 2, đưa về `NEXT_PUBLIC_SUPABASE_URL=` trống trong `.env.example`. Không phải secret key nên không bắt buộc xoay key. | Đã sửa | Đã xác minh ở `sec06-env-and-gitignore_FIX.jpg` |

---

## 5. Đối chiếu đáp ứng NFR08 và NFR10

| Mã NFR | Yêu cầu (theo SRS GL-61) | Bằng chứng / Ghi nhận tại GL-56 | Trạng thái |
| :--- | :--- | :--- | :--- |
| **NFR08** | Mã nguồn chia theo giao diện, nghiệp vụ, truy cập dữ liệu; có `README.md` và `.env.example` | Cấu trúc phân lớp `src/app/` & `src/components/` → `src/services/` → `src/lib/` + `supabase/`; đã hoàn thiện `README.md` (SEC09) và chuẩn hóa `.env.example` (SEC06) | **ĐẠT** |
| **NFR10** | Khóa API chỉ ở phía máy chủ; chatbot không có quyền truy cập tùy ý vào dữ liệu nội bộ | Khóa `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` không mang tiền tố `NEXT_PUBLIC_` (SEC04), không xuất hiện trong `.next/static/` (SEC05), không lộ trong lịch sử Git/tài liệu (SEC01–SEC03, SEC08); phối hợp kết quả TC21, TC27 của GL-58 | **ĐẠT** |

---

## 6. Kiểm thử hồi quy cuối, danh mục minh chứng và kết luận

### 6.1. Kết quả kiểm thử hồi quy cuối (SEC10)

| Lệnh kiểm tra | Kết quả kỳ vọng | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- |
| `npm run lint` | 0 lỗi | 0 lỗi | **PASS** |
| `npx tsc --noEmit` | 0 lỗi kiểu | 0 lỗi kiểu | **PASS** |
| `npm test` | 177/177 test pass | 177/177 test pass | **PASS** |
| `npm run build` | Build sạch 33/33 route | Build sạch 33/33 route | **PASS** |

### 6.2. Danh mục minh chứng tại `./evidence/gl-56/`

- [x] `sec01-tracked-files.jpg`
- [x] `sec02-hardcoded-secrets.jpg`
- [x] `sec03-git-history.jpg`
- [x] `sec04-server-boundary.jpg`
- [x] `sec05-client-bundle.jpg`
- [x] `sec05-client-bundle_2.jpg`
- [x] `sec06-env-and-gitignore.jpg`
- [x] `sec06-env-and-gitignore_FAIL.png`
- [x] `sec06-env-and-gitignore_FIX.jpg`
- [x] `sec07-vercel-env.jpg` (đã che giá trị khóa)
- [x] `sec08-docs-evidence-review.jpg`
- [x] `sec10-regression-checks.txt`
- [x] `sec10-regression-checks.png`

### 6.3. Kết luận nghiệm thu

> * **Kết luận tổng thể:** ĐẠT
> * **Số hạng mục PASS:** 10/10
> * **Tóm tắt ngắn gọn:** Tất cả các rà soát đều đã đạt yêu cầu, cập nhật `README`/`.env.example`; xác nhận sẵn sàng cho GL-60 / GL-67
> * **Người thực hiện:** Phụng
> * **Ngày hoàn tất:** 24/12/2026
> * **Pull Request merge vào main:** `chore/GL-56-ra-soat-bi-mat-va-readme` → `main`