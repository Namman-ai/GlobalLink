# GL-43 [T07] - Báo cáo spike gọi Gemini từ API route

- **Dự án:** Trung tâm Anh ngữ Global Link
- **Nhánh:** `feature/GL-43-gemini-spike`
- **Ngày kiểm thử:** 17/12/2026
- **API route:** `POST /api/chat` (`src/app/api/chat/route.ts`)
- **SDK:** `@google/genai` (chạy phía máy chủ)
- **Model kiểm thử thành công:** `gemini-3.5-flash-lite`
- **Quy tắc liên quan:** `NFR10` (không lộ khóa API ở phía trình duyệt và trong repository)

## 1. Tóm tắt thay đổi mã nguồn

Cập nhật `src/app/api/chat/route.ts` để phục vụ đúng phạm vi spike của `GL-43` (chưa tích hợp Supabase — phần dữ liệu thật và bộ lọc an toàn thuộc các thẻ `GL-45`, `GL-47`, `GL-48`):

- Đọc khóa từ `process.env.GEMINI_API_KEY` và tên model từ `process.env.GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`).
- Xác thực JSON đầu vào và chuỗi `message` rỗng (trả `HTTP 400`).
- Đo độ trễ thực tế (`latencyMs`) bằng `performance.now()` và trả kèm trường `mode` (`mock` / `gemini` / `error`) cùng `model`.
- Gắn header `Cache-Control: no-store` cho mọi phản hồi JSON.
- Ẩn chi tiết lỗi kỹ thuật khỏi phản hồi trả về client; chỉ ghi tên lỗi và mã HTTP phía server log.

## 2. Phát hiện quan trọng về model Gemini

Khi gọi thử với model cũ `gemini-2.5-flash` trên khóa API mới tạo, Google trả lỗi **`404 NOT_FOUND`**:
> `This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite...`

Sau khi đổi `GEMINI_MODEL` (và `DEFAULT_GEMINI_MODEL`) sang **`gemini-3.5-flash-lite`**, SDK `@google/genai` (`ai.models.generateContent`) hoạt động ổn định và trả lời đúng tiếng Việt. **Cần lưu ý khi cấu hình biến môi trường trên local và Vercel:** đặt `GEMINI_MODEL=gemini-3.5-flash-lite`.

## 3. Kết quả kiểm thử thực tế

### 3.1. Các ca biên & chế độ dự phòng

| Ca kiểm thử | Đầu vào / Điều kiện | HTTP | `mode` | Kết quả |
| :--- | :--- | :---: | :---: | :--- |
| Câu hỏi rỗng | `{"message":""}` | `400` | — | Trả thông báo lỗi tiếng Việt (`Vui lòng nhập nội dung câu hỏi.`) |
| Chưa nạp khóa API | Không có `GEMINI_API_KEY` | `200` | `mock` | Trả câu trả lời khung mẫu, `latencyMs: 0` |
| Model cũ không khả dụng | `GEMINI_MODEL=gemini-2.5-flash` | `500` | `error` | Trả thông báo lỗi an toàn, không lộ stack trace hay khóa API (server log ghi `status: 404`) |

### 3.2. Đo độ trễ gọi Gemini thật (3 lần liên tiếp)

Câu hỏi kiểm thử: `"Trung tâm có dạy tiếng Anh giao tiếp và IELTS không?"`

| Lần gọi | HTTP | `mode` | Model | Độ trễ (`latencyMs`) | Ghi chú |
| :---: | :---: | :---: | :--- | :---: | :--- |
| Lần 1 | `200` | `gemini` | `gemini-3.5-flash-lite` | `2361` | Có thể gồm chi phí khởi tạo kết nối đầu tiên |
| Lần 2 | `200` | `gemini` | `gemini-3.5-flash-lite` | `1389` | Phản hồi tiếng Việt đúng trọng tâm |
| Lần 3 | `200` | `gemini` | `gemini-3.5-flash-lite` | `966` | Phản hồi nhanh nhất |

- **Thấp nhất:** `966 ms`
- **Cao nhất:** `2361 ms`
- **Trung bình (3 lần):** `1572 ms` (~`1.57` giây)

*Lưu ý nghiệp vụ:* Do phạm vi `GL-43` chưa nối dữ liệu thật từ Supabase, phản hồi AI ở giai đoạn spike chỉ dựa trên `systemInstruction` nên vẫn có thể nói chung chung về trình độ/khóa học. Việc ràng buộc dữ liệu thật từ `public_courses` & `public_open_classes` và chống bịa thông tin sẽ được xử lý ở `GL-45` và `GL-47`.

## 4. Kiểm tra bảo mật (`NFR10`)

- `.gitignore` đã chặn `.env*.local` (dòng 34) và `.env` (dòng 35); `git status` xác nhận `.env.local` không bị theo dõi.
- `git grep -n -E "GEMINI_API_KEY|AIza" src/` chỉ ghi nhận 2 dòng trong file phía server `src/app/api/chat/route.ts` (đọc `process.env.GEMINI_API_KEY` tại dòng 43 và thông báo chuỗi mẫu tại dòng 49).
- Không có khóa API thật xuất hiện ở mã phía trình duyệt (`src/components/`) hay trong repository.

## 5. Kết luận & đề xuất tiếp theo

- Đáp ứng tiêu chí hoàn thành của `GL-43 [T07]`: gọi được Gemini từ API route phía máy chủ qua biến môi trường, đã đo độ trễ cơ bản (~`1.57s` trung bình), có chế độ khung mẫu khi thiếu key và không lộ khóa (`NFR10`).
- Bước tiếp theo khi cấu hình triển khai (Vercel): thêm `GEMINI_API_KEY` và `GEMINI_MODEL=gemini-3.5-flash-lite` vào Environment Variables trên môi trường deploy.
