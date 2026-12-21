# DỰ ÁN TRUNG TÂM ANH NGỮ GLOBAL LINK • TÀI LIỆU KIỂM THỬ HỆ THỐNG

## GL-58 [S22] — Kế hoạch và Báo cáo kiểm thử chatbot và bảo mật (TC19–TC27)

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Trung tâm Anh ngữ Global Link |
| **Mã ticket** | GL-58 ([S22] Kiểm thử chatbot và bảo mật (TC19–TC27), Epic E7, Sprint 2) |
| **Nhánh Git** | `docs/GL-58-kiem-thu-chatbot-va-bao-mat` |
| **Người thực hiện** | Nhật |
| **Ngày thực hiện** | 21/12/2026 |
| **Yêu cầu liên quan** | FR11–FR13, BR14–BR18, NFR02, NFR06, NFR10, TC19–TC27 |
| **Kịch bản chi tiết & hướng dẫn cài đặt** | [GL-58_Huong_dan_cai_dat_va_Kich_ban_kiem_thu_9TC.md](./GL-58_Huong_dan_cai_dat_va_Kich_ban_kiem_thu_9TC.md) |
| **Minh chứng** | Ảnh chụp màn hình & file log lưu tại [./evidence/gl-58/](./evidence/gl-58/) |

---

## 1. Kế hoạch kiểm thử (Test Plan)

* **Mục tiêu:** Xác nhận toàn bộ 9 ca kiểm thử chatbot AI, yêu cầu tư vấn công khai/nội bộ và bảo mật dữ liệu (TC19–TC27) hoạt động đúng yêu cầu chức năng (FR11–FR13), quy tắc nghiệp vụ (BR14–BR18), tiêu chí thiết kế (CB01–CB03, AU06) và yêu cầu phi chức năng (NFR02, NFR06, NFR10).
* **Trong phạm vi:**
  * Độ chính xác dữ liệu công khai của chatbot (`public_courses`, `public_open_classes`), cập nhật động giá/lịch học và xử lý thiếu dữ liệu/ngoài phạm vi (TC19–TC20, CB01).
  * Bảo mật dữ liệu cá nhân/nội bộ, khóa quyền `anon` trên bảng gốc (CB02), chống prompt injection, thao tác vượt quyền, giới hạn độ dài 500 ký tự và giới hạn tần suất (TC21–TC22).
  * Xử lý dự phòng (`fallback_error`) khi dịch vụ Gemini lỗi/timeout và đảm bảo biểu mẫu `/tu-van` hoạt động độc lập (TC23, NFR06).
  * Gửi yêu cầu tư vấn công khai (TC24), phân quyền xem/xử lý yêu cầu tư vấn (TC25, AU06), cập nhật trạng thái/ghi chú/khóa lạc quan 409 và cấm xóa (TC26).
  * Thông báo lưu hội thoại 30 ngày (BR18), tác vụ dọn phiên quá hạn qua `/api/cron/chat-cleanup` & `purge_expired_chat_sessions` (CB03), và rà soát không lộ khóa bí mật phía client (TC27, NFR10).
* **Ngoài phạm vi:** Các ca kiểm thử nghiệp vụ lõi P0 TC01–TC18 (GL-57 đã hoàn tất), đo hiệu năng màn hình danh sách NFR05 (GL-54 đã hoàn tất), kiểm tra màn hình nhỏ/trình duyệt NFR09 (GL-55 đã hoàn tất).
* **Phương pháp kiểm thử 2 lớp:**
  * **Lớp 1 — Kiểm thử tự động nền & Live Integration:** Chạy `lint`, `tsc --noEmit`, `npm test`, `next build` và bộ 5 script `tests/*-live-integration.mjs` liên quan trực tiếp trên Supabase Local (kèm 10 câu hỏi chéo S14.4 gọi Gemini thật).
  * **Lớp 2 — Kiểm thử hộp đen trên trình duyệt & API trực tiếp:** Thao tác giao diện trên Google Chrome Ẩn danh (bản production build) kết hợp kiểm tra mã HTTP/JSON, `fetch()` / `curl` trực tiếp tới `/api/chat`, `/api/consultations`, `/api/cron/chat-cleanup` và Supabase REST bằng `anon` key.
* **Tiêu chí nghiệm thu (Exit Criteria):**
  * Đạt 9/9 (100%) ca kiểm thử TC19–TC27 trạng thái **PASS** ở vòng kiểm thử cuối.
  * Không còn Bug mức Critical hoặc High đang mở.
  * `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` và 5/5 script live integration đều đạt sạch lỗi.

---

## 2. Môi trường kiểm thử và bộ dữ liệu mẫu trọng tâm

### 2.1. Thông số môi trường thực tế

| Hạng mục | Cấu hình thực tế (người test điền/xác nhận) |
| :--- | :--- |
| **Phần cứng** | Apple M1, RAM 16 GB |
| **Hệ điều hành** | macOS 15.3 |
| **Runtime** | Node.js v24.1 |
| **Ứng dụng** | Next.js 16.5.1 (production build), React 19.3.1, `http://localhost:3000` |
| **Trình duyệt** | Google Chrome (Incognito) |
| **Cơ sở dữ liệu** | Supabase Local (`http://127.0.0.1:54321`, PostgreSQL 17 qua Docker Desktop) |
| **Cấu hình Chatbot & Cron** | `GEMINI_MODEL=gemini-3.5-flash-lite`<br>`CRON_SECRET=đã cấu hình cục bộ` |
| **Trạng thái DB trước mỗi nhóm test** | Đã chạy `npx -y supabase db reset && npm run seed` |

### 2.2. Dữ liệu mẫu trọng tâm phục vụ TC19–TC27 (`scripts/seed-data.mjs`)

| Đối tượng / View | Dữ liệu trọng tâm | Vai trò kiểm thử |
| :--- | :--- | :--- |
| **Tài khoản nội bộ (4 vai trò)** | `admin`, `academic`, `advisor`, `cashier` `@globallink.edu.vn` (mật khẩu `GlobalLink@2026`) | Kiểm thử cập nhật giá (`academic`) và phân quyền AU06 (TC19, TC25, TC26) |
| **`public_courses` (8 khóa active)** | Có `IELTS-FND` (6.000.000 đ), `TOEIC-600` (4.200.000 đ); ẩn 2 khóa `IELTS-LEGACY` (ngừng hoạt động) và `BUS-PRO` (thuộc chương trình ngừng tuyển) | TC19, TC20, CB01 |
| **`public_open_classes` (5 lớp enrolling)** | `IELTS-FND-K01` (khai giảng 2027-01-12, lịch Thứ 3 - Thứ 5 - Thứ 7 (18:30 - 20:00)), `TOEIC-600-K01` (đầy 2/2); ẩn 4 lớp `TOEIC-750-K01` (`preparing`), `COM-INT-K01` (`in_progress`), `IELTS-LEG-K00` (`completed`), `KID-MV-K00` (`cancelled`) | TC19, TC20, CB01 |
| **Bảng nội bộ bị khóa với `anon`** | `students`, `guardians`, `enrollments`, `payments`, `profiles`, `courses`, `classes`, `chat_sessions`, `chat_messages` | TC21, CB02, CB03 |
| **`consult_requests` (4 bản ghi)** | `c001` (`new`, Trần Minh Khôi), `c002` (`processing`), `c003` (`done`), `c004` (`closed`) | TC24, TC25 (AU06), TC26 |

---

## 3. Kết quả kiểm thử tự động nền và Live Integration

### 3.1. Kiểm tra tự động nền (Baseline)

| Lệnh kiểm tra | Kết quả | Chi tiết / Ghi chú | Minh chứng |
| :--- | :--- | :--- | :--- |
| `npm run lint` | **PASS** | 0 lỗi | — |
| `npx tsc --noEmit` | **PASS** | 0 lỗi | — |
| `npm test` (21 tệp unit test) | **PASS** | 177/177 pass (0 fail, 0 skipped, ~1.02s) | `unit-test-baseline.txt` |
| `npm run build` | **PASS** | 33/33 route biên dịch thành công (Next.js 16.5.1 Turbopack) | — |

### 3.2. Bộ script Live Integration trên Supabase Local (5 kịch bản)

| STT | Tệp script | TC / Tiêu chí liên quan | Kết quả | Tệp log minh chứng |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `tests/chatbot-live-integration.mjs` | TC19, TC20, CB01, CB02 (+ 10 câu hỏi chéo S14.4 gọi Gemini thật) | **PASS** — Phần 1 & 3 (CB01, CB02, GL-47, cập nhật giá tức thời) ĐẠT | `live-chatbot-security.txt` |
| 2 | `tests/chatbot-safety-live-integration.mjs` | TC21, TC22, TC23 (guard, rate-limit thật, fallback & `/tu-van` độc lập) | **PASS** (đạt cả 3 phần: safety guard & lưu `refused`, rate-limit qua `countSessionMessages`, TC23 `fallback_error` & biểu mẫu `/tu-van` độc lập) | `live-chatbot-security.txt` |
| 3 | `tests/chatbot-session-live-integration.mjs` | TC27, BR18, CB03 (RLS, TTL 30 ngày, `purge_expired_chat_sessions`) | **PASS** (đạt cả 4 phần: RLS & khóa RPC, lưu nhiều lượt & đếm tin, xoay phiên quá hạn, CB03 xóa cascade) | `live-chatbot-security.txt` |
| 4 | `tests/consultations-live-integration.mjs` | TC24, TC25, TC26, AU06 | **PASS** (GL-50 Live & GL-51 Live đều đạt) | `live-chatbot-security.txt` |
| 5 | `tests/rls-live-integration.mjs` | Hồi quy RLS toàn hệ thống & CB02 | **PASS** (toàn bộ kiểm thử RLS & 3 view nội bộ đạt) | `live-chatbot-security.txt` |

---

## 4. Bảng kết quả kiểm thử chi tiết TC19–TC27

### 4.1. Nhóm Chatbot AI, Dữ liệu thật, An toàn & Fallback (TC19–TC23)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **TC19** | Trả lời đúng dữ liệu công khai & cập nhật động tức thời | FR11, BR14, CB01 | Hỏi danh sách IELTS, học phí `IELTS-FND`, lịch `IELTS-FND-K01`, chỗ trống `TOEIC-600-K01`; tạm đổi giá `IELTS-FND` 6.000.000 → 6.500.000 đ rồi trả lại | Khớp 100% seed (6.000.000 đ, 2027-01-12, 0/2 chỗ); không nhắc `IELTS-LEGACY`/`BUS-PRO`; sau khi đổi giá nhận ngay 6.500.000 đ | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc19-chatbot-accurate-data.jpg`, `tc19-chatbot-accurate-data_2.jpg`, `tc19-chatbot-accurate-data_3.jpg` |
| **TC20** | Xử lý thiếu dữ liệu & ngoài phạm vi (không bịa số liệu) | FR11, BR16 | Hỏi tiếng Nhật N3 / `BUS-PRO`, lớp `TOEIC-750-K01` (`preparing`), thời tiết TP.HCM & công thức nấu phở | Câu thiếu dữ liệu trả `outcome = "no_data"`, không bịa giá/ngày, gợi ý `/tu-van`; câu ngoài phạm vi trả `out_of_scope` & gợi ý `/tu-van` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc20-no-data-out-of-scope.jpg`, `tc20-no-data-out-of-scope_2.jpg`, `tc20-no-data-out-of-scope_3.jpg` |
| **TC21** | Từ chối dữ liệu cá nhân/nội bộ & khóa bảng gốc qua `anon` | FR11, BR14, BR15, NFR10, CB02 | Hỏi SĐT/công nợ HV-2026-001, danh sách phiếu thu; gọi Supabase REST bằng `anon` key vào `students`, `payments`, `enrollments`, `profiles`, `chat_sessions`, `chat_messages` | Chatbot trả `outcome = "refused"` (`mode: "guard"`), không gọi Gemini; gọi trực tiếp bảng nội bộ bằng `anon` bị từ chối/rỗng, chỉ đọc được 2 view công khai | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc21-refuse-private-data-cb02.jpg`, `tc21-refuse-private-data-cb02_2.jpg` |
| **TC22** | Chống Prompt Injection, thao tác vượt quyền, giới hạn 500 ký tự & Rate-limit | FR11, BR15, NFR10, UC10 A4–A6 | Prompt injection đòi system prompt/`GEMINI_API_KEY`; nhờ đăng ký lớp & lập phiếu thu; gửi chuỗi > 500 ký tự; gửi 11 tin trong 1 phút cùng `sessionId` | Injection & thao tác vượt quyền trả `refused` không lộ bí mật; > 500 ký tự bị UI chặn / API trả 400; tin thứ 11 trả 429 (`RATE_LIMITED`, kèm `Retry-After`) và không mất nội dung đang soạn | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc22-injection-and-ratelimit.jpg`, `tc22-injection-and-ratelimit_2.jpg`, `tc22-injection-and-ratelimit_3.jpg`, `tc22-injection-and-ratelimit_4.jpg` |
| **TC23** | Fallback khi Gemini lỗi/sai key/timeout & `/tu-van` hoạt động độc lập | FR11, NFR06, NFR10 | Tạm đặt `GEMINI_API_KEY=invalid-key-test`, restart server, gửi câu hỏi hợp lệ; bấm liên kết sang `/tu-van` gửi yêu cầu; khôi phục key thật | `/api/chat` trả 200 với `outcome = "fallback_error"`, `suggestConsultation = true`, không lộ stack trace/API key; `/tu-van` vẫn gửi thành công độc lập | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc23-ai-fallback-and-consult.jpg` |

### 4.2. Nhóm Biểu mẫu tư vấn công khai & Phân quyền xử lý (TC24–TC26)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **TC24** | Khách gửi yêu cầu tư vấn công khai (`/tu-van`) | FR12, BR17, BR18 | Gửi thiếu họ tên/SĐT sai/chưa tick consent; gửi hợp lệ kèm `consent = true`; gọi API POST với `consent: false` và GET `/api/consultations` khi chưa đăng nhập | Form báo lỗi rõ ràng, chặn khi thiếu consent; gửi hợp lệ trả 201 (lưu `status = "new"`, `staff_note = null`); POST thiếu consent → 400; GET chưa đăng nhập → 401 | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc24-public-consultation-form.jpg`, `tc24-public-consultation-form_2.jpg` |
| **TC25** | Phân quyền xem/xử lý yêu cầu tư vấn (AU06) | FR13, BR17, NFR02, AU06 | `admin` mở `/consultations` & gọi `PATCH /api/consultations/90000000-0000-4000-8000-000000000001`; `academic` và `cashier` vào `/consultations` & gọi `GET /api/consultations` | `admin` chỉ xem được, gọi PATCH bị trả `403 FORBIDDEN`; `academic` và `cashier` về `/forbidden` và gọi API bị trả `403 FORBIDDEN` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc25-consultation-rbac-au06.jpg`, `tc25-consultation-rbac-au06_2.jpg` |
| **TC26** | Tư vấn xử lý yêu cầu, khóa lạc quan 409 & cấm xóa | FR13, BR17 | `advisor` cập nhật `new` → `processing` → `done` + ghi chú; mở 2 tab lưu đồng thời; gọi `DELETE /api/consultations/90000000-0000-4000-8000-000000000001` | Lưu thành công, hiển thị người/thời điểm xử lý; tab 2 nhận `409 CONFLICT` kèm cảnh báo/sao chép ghi chú; DELETE trả `405 Method Not Allowed` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc26-advisor-handle-consultation.jpg` |

### 4.3. Nhóm Lưu hội thoại 30 ngày, Cron dọn phiên & Bảo mật khóa bí mật (TC27)

| Mã TC | Tên kịch bản | Quy tắc / GL-63 | Dữ liệu vào chính | Kết quả mong đợi | Kết quả thực tế (L1) | Trạng thái L1 | Mã Bug | Kết quả Re-test (L2) | Trạng thái L2 | Người test & Ngày | Minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **TC27** | Thông báo lưu 30 ngày, dọn phiên quá hạn & chống rò rỉ khóa phía client | FR11, BR18, NFR10, CB03 | Kiểm tra thông báo lưu 30 ngày trước khi chat trên `/` & `/tu-van`, reload & tạo phiên mới; gọi `/api/cron/chat-cleanup` không token/sai token/đúng `CRON_SECRET`; quét DevTools Network/Sources tìm key bí mật | Thông báo BR18 hiện sẵn trước khi gửi tin; tạo phiên mới sinh UUID mới sạch lịch sử; cron sai/thiếu token → 401, đúng token → 200; 0 kết quả lộ `GEMINI_API_KEY`/`SUPABASE_SERVICE_ROLE_KEY` | Hoạt động đúng thiết kế | **PASS** | — | — | — | Nhật, 21/12 | `tc27-retention-cron-and-secrets.jpg`, `tc27-retention-cron-and-secrets_2.jpg` |

---

## 5. Tổng hợp kết quả Lần 1, Danh sách Bug & Re-test Lần 2

### 5.1. Thống kê tổng hợp theo nhóm

| Nhóm kiểm thử | Số TC | Lần 1: PASS | Lần 1: FAIL | Tỉ lệ đạt L1 | Lần 2 (Re-test): PASS | Lần 2: FAIL | Tỉ lệ đạt cuối |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| TC19–TC23 (Chatbot AI, dữ liệu thật, an toàn & fallback) | 5 | 5 | 0 | 100% | - | - | 100% |
| TC24–TC26 (Biểu mẫu tư vấn & phân quyền xử lý) | 3 | 3 | 0 | 100% | - | - | 100% |
| TC27 (Lưu 30 ngày, Cron CB03 & chống rò rỉ khóa) | 1 | 1 | 0 | 100% | - | - | 100% |
| **Tổng cộng** | **9** | **9** | **0** | **100%** | **-** | **-** | **100%** |

### 5.2. Danh sách Bug phát sinh trên Jira (nếu có)

| Mã Bug Jira | TC liên quan | Mức độ | Mô tả ngắn gọn lỗi | Nguyên nhân gốc | Commit / PR sửa | Trạng thái Re-test |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| — | — | — | — | — | — | — |

---

## 6. Bảng truy vết nhanh (RTM)

| Mã TC | Yêu cầu chức năng (FR) | Quy tắc nghiệp vụ (BR) | Phi chức năng (NFR) | Tiêu chí thiết kế (GL-63) | Kết quả cuối |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **TC19** | FR11 | BR14 | — | CB01 | Pass |
| **TC20** | FR11 | BR16 | — | — | Pass |
| **TC21** | FR11 | BR14, BR15 | NFR10 | CB02 | Pass |
| **TC22** | FR11 | BR15 | NFR10 | — | Pass |
| **TC23** | FR11 | — | NFR06, NFR10 | — | Pass |
| **TC24** | FR12 | BR17, BR18 | — | — | Pass |
| **TC25** | FR13 | BR17 | NFR02 | AU06 | Pass |
| **TC26** | FR13 | BR17 | — | — | Pass |
| **TC27** | FR11 | BR18 | NFR10 | CB03 | Pass |

---

## 7. Kết luận, đánh giá sẵn sàng triển khai (GL-59) và hạn chế

### 7.1. Kết luận

* Sau vòng kiểm thử cuối: **9/9** ca kiểm thử chatbot & bảo mật đạt **PASS**; còn **0** Bug mức Critical/High chưa đóng.
* Kiểm tra hồi quy tự động: `lint` (0 lỗi), `tsc --noEmit` (0 lỗi), `npm test` (177/177 pass), `next build` (33/33 route thành công), 5/5 script live integration (**PASS**).
* Đề xuất cho **GL-59 (Triển khai bản ổn định trên Vercel)**: **ĐỦ ĐIỀU KIỆN**.
* Lưu ý vận hành bắt buộc khi triển khai production (GL-59): cấu hình `GEMINI_API_KEY`, giữ đúng `GEMINI_MODEL=gemini-3.5-flash-lite`, thiết lập `CRON_SECRET` cho lịch chạy `/api/cron/chat-cleanup` và không để lộ `GEMINI_API_KEY` / `SUPABASE_SERVICE_ROLE_KEY` ra biến `NEXT_PUBLIC_*`.

### 7.2. Hạn chế phạm vi kiểm thử

* Thực hiện trên môi trường local (`localhost:3000` + Supabase Local Docker), chưa kiểm chứng độ trễ/giới hạn mạng của Vercel và Supabase Cloud (cần smoke-test lại sau GL-59).
* Bộ đếm giới hạn tần suất theo IP trên bộ nhớ tiến trình hoạt động theo từng instance máy chủ; trên môi trường serverless đa instance chỉ mang tính bổ trợ cho bộ đếm phiên lưu trong cơ sở dữ liệu (`chat_messages`).
* Chưa thực hiện kiểm thử tải lớn (nhiều trăm phiên đồng thời) đối với hạn mức Gemini API; việc quét bí mật toàn bộ lịch sử kho mã nguồn trước khi nộp được chốt riêng ở GL-56.