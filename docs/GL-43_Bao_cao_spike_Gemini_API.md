# GL-43 [T07] - Báo cáo thử nghiệm gọi Gemini từ API route (spike)

- **Người thực hiện:** nhat2510000842
- **Ngày kiểm tra:** 17/12/2026
- **Endpoint kiểm tra:** `POST /api/chat` (`src/app/api/chat/route.ts`)

## 1. Kết quả kiểm tra API route & độ trễ cơ bản
- **Trạng thái hiện tại:** Đã kiểm tra ở chế độ khung mẫu (chưa gắn `GEMINI_API_KEY` trong `.env.local` cá nhân).
- **Mã HTTP:** `200`
- **Độ trễ đo được (local):** `0.108113` giây.
- **Phản hồi nhận được:** Trả về JSON hợp lệ trường `reply` theo đúng kịch bản dự phòng khi thiếu khóa API.
- *Ghi chú:* Sẽ cập nhật bổ sung độ trễ gọi API Gemini thực tế ngay sau khi cấu hình `GEMINI_API_KEY` trên môi trường `.env.local` / Vercel.

## 2. Kiểm tra bảo mật (NFR10)
- Đã quét `grep -rn "GEMINI_API_KEY" src/`: biến môi trường `GEMINI_API_KEY` chỉ được truy cập phía máy chủ trong `src/app/api/chat/route.ts`, không xuất hiện trong mã phía trình duyệt.
- Không lưu khóa API thật trong repository (chỉ có khung tên biến trong `.env.example`).
