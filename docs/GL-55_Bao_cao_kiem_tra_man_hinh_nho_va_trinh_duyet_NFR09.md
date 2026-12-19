# GL-55 [T11] - Báo cáo kiểm tra màn hình nhỏ và trình duyệt (`NFR09`)

- **Dự án:** Trung tâm Anh ngữ Global Link
- **Mã ticket:** `GL-55` (`[T11] Kiểm tra màn hình nhỏ và trình duyệt`, Epic `E7`, Sprint 2)
- **Ngày thực hiện:** 19/12/2026
- **Nhánh Git:** `fix/GL-55-man-hinh-nho-va-trinh-duyet` (tách từ `docs/GL-54-do-hieu-nang-nfr05`, không ảnh hưởng nhánh `GL-54`)
- **Yêu cầu liên quan:** `NFR09` (*"Chạy trên trình duyệt máy tính phổ biến, bố cục thích ứng màn hình nhỏ"*)
- **Minh chứng:** 36 ảnh chụp thực tế lưu tại [`./evidence/gl-55/`](./evidence/gl-55/) gồm **14 ảnh trước khi sửa (`before-*`)** và **22 ảnh sau khi sửa (`after-*`)**

## 1. Mục tiêu và quy trình thực hiện (`NFR09`)

Kiểm tra theo đúng quy trình QA hai vòng (**Pass 1 → Khắc phục → Hồi quy tự động → Pass 2**):

1. **Pass 1 (Baseline — chưa sửa mã nguồn):** Build bản production gốc (`next build` + `next start -p 3001`), kiểm tra trực tiếp trên Google Chrome với các kích thước màn hình mục tiêu (`375×667`, `640×800`, `768×1024`, `1280×720`), xác nhận lỗi thực tế và chụp ảnh `before-*` làm bằng chứng.
2. **Sửa lỗi có kiểm soát:** Chỉ chỉnh sửa lớp giao diện/Tailwind CSS/bố cục HTML, **không thay đổi logic nghiệp vụ, API hay phân quyền**.
3. **Kiểm tra hồi quy tự động:** Chạy đầy đủ `npm run lint`, `npx tsc --noEmit`, `npm test` và `npm run build`.
4. **Pass 2 (Re-test sau khi sửa):** Khởi chạy lại bản production mới, kiểm tra lại toàn bộ các màn hình lỗi ở Pass 1 cùng các màn hình còn lại (`/courses`, `/teachers`, `/login`, `/forbidden`, `Sidebar` drawer di động, `ChatWidget`, desktop `1280×720`), chụp ảnh `after-*` và xác nhận `0` lỗi JavaScript trên Console.

## 2. Môi trường kiểm tra

| Hạng mục | Cấu hình thực tế |
| :--- | :--- |
| Phần cứng | Apple M1 |
| Hệ điều hành | macOS `15.3.1` (`Build 24D70`) |
| Runtime | Node.js `v24.14.0` |
| Ứng dụng | Next.js `16.5.1` (production build), React `19.3.1`, `http://localhost:3001` |
| Cơ sở dữ liệu | Supabase Local (`http://127.0.0.1:54321`, dữ liệu mẫu chuẩn `scripts/seed-data.mjs`) |
| Trình duyệt đã kiểm thử live | Google Chrome `159.0.8154.108` (`Blink`) |
| Trình duyệt khác trên máy | Safari `18.3` (`WebKit`, *chưa tự động hóa kiểm thử trong phiên này — ghi nhận ở Mục 6*) |
| Kích thước màn hình (`Viewport`) | Mobile `375×667`, `sm` `640×800`, Tablet `768×1024`, Desktop `1280×720` |

## 3. Kết quả kiểm tra Lần 1 — Trước khi sửa (Pass 1)

| STT | Màn hình / Thành phần | Viewport | Trạng thái | Lỗi thực tế phát hiện | Ảnh minh chứng |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | Trang chủ `/` (header & CTA) | `375×667` | **FAIL** | Header chật khiến cả 3 mục (`Global / Link`, `Nhận tư / vấn`, `Đăng nhập / nội bộ`) gãy thành 2 dòng; nút nổi `Tư vấn AI` chạm mép phải nút `Gửi yêu cầu tư vấn →` | [before-01-home-375.jpg](./evidence/gl-55/before-01-home-375.jpg) |
| 2 | `/tu-van` (header) | `375×667` | **FAIL** | Header quá tải: `Global / Link`, `Trang / chủ`, `Tư / vấn` gãy 2 dòng, `Đăng / nhập / nội bộ` gãy **3 dòng** và cắt sát mép trên (`y = 0`); nút `Tư vấn AI` đè góc phải hộp gợi ý | [before-02-tu-van-header-375.jpg](./evidence/gl-55/before-02-tu-van-header-375.jpg) |
| 3 | `/tu-van` (footer) | `375×667` | **FAIL** | Nút nổi `Tư vấn AI` **đè trực tiếp lên dòng bản quyền footer** (`© 2026 Global Link · Trung tâm Anh ngữ Global Link`) | [before-02b-tu-van-footer-375.jpg](./evidence/gl-55/before-02b-tu-van-footer-375.jpg) |
| 4 | `/students` → `StudentDetailView` | `640×800` | **FAIL** | **Lỗi hệ thống `<Button>`:** icon nằm **phía trên** nhãn chữ (`Chỉnh sửa hồ sơ`, `Thêm người giám hộ`) làm nút cao lệch so với link `<a>` cùng hàng (`Đăng ký lớp`, `Xem công nợ`) | [before-03-student-detail-640.jpg](./evidence/gl-55/before-03-student-detail-640.jpg) |
| 5 | `/students` → `StudentDetailView` (cuối trang) | `375×667` | **FAIL** | Dòng `Lớp đã đăng ký (1)` và `Xem tất cả đăng ký →` bị ép gãy 2 dòng cạnh nhau; nút `Thêm người giám hộ` bị icon nằm trên chữ | [before-03b-student-detail-375.jpg](./evidence/gl-55/before-03b-student-detail-375.jpg) |
| 6 | `/classes` → `ClassDetailView` (`<dl>`) | `375×667` | **FAIL** | Căn lề zíc-zắc trong `<dl>`: `Khóa học`, `Giáo viên phụ trách`, `Trạng thái lớp` căn phải trong khi `Ngày khai giảng`, `Lịch học` căn trái | [before-04-class-detail-375.jpg](./evidence/gl-55/before-04-class-detail-375.jpg) |
| 7 | `/classes` → `ConfirmDialog` | `375×667` | **Cảnh báo** | Hộp thoại `Bắt đầu học` (4 dòng chi tiết) vừa khung (~79% chiều cao `667px`) nhưng **thiếu cuộn nội bộ**, dễ bị cắt nút ở hộp thoại dài hơn (5 dòng) hoặc thiết bị có thanh địa chỉ cao; `Trạng thái mới` bị gãy 2 dòng | [before-05-confirm-dialog-375.jpg](./evidence/gl-55/before-05-confirm-dialog-375.jpg) |
| 8 | `/enrollments/new` (stepper) | `375×667` | **FAIL** | Thanh 3 bước bị ép 3 cột khiến cả 3 nhãn gãy 2 dòng chật chội; nút `Tạo hồ sơ học viên` icon nằm trên chữ; mã `HV-2026- / 001` gãy giữa chừng | [before-06-enrollments-new-375.jpg](./evidence/gl-55/before-06-enrollments-new-375.jpg) |
| 9 | `/consultations` (lọc trạng thái `Mới`) | `768×1024` | **FAIL** | Nút `Đặt lại` bị icon nằm trên chữ; cột thao tác `Chi / tiết / >` trong bảng bị gãy thành **3 dòng dọc** | [before-07-consultations-filter-768.jpg](./evidence/gl-55/before-07-consultations-filter-768.jpg) |
| 10 | `/payments/new` Bước 2 | `375×667` | **FAIL** | Khung tổng hợp 3 cột khiến **ký hiệu `đ` rớt dòng** (`7.430.000 / đ`, `1.500.000 / đ`, `5.930.000 / đ`); trong bảng dưới cũng rớt `đ` và mã `DK- / 70000000` gãy giữa chừng | [before-08-payments-new-step2-375.jpg](./evidence/gl-55/before-08-payments-new-step2-375.jpg) |
| 11 | `/balances` (`PageHeader`) | `640×800` | **FAIL** | Nút `Làm mới` bị icon nằm trên chữ, cao lệch hẳn so với `Sổ phiếu thu` và `Lập phiếu thu` | [before-09-balances-640.jpg](./evidence/gl-55/before-09-balances-640.jpg) |
| 12 | `/balances` → `StudentBalanceView` | `640×800` | **FAIL** | Nút `In bảng học phí` và `Xuất CSV` bị icon nằm trên chữ; bảng gãy mã `DK- / 70000000` và `IELTS-65- / K01` | [before-09b-student-balance-640.jpg](./evidence/gl-55/before-09b-student-balance-640.jpg) |
| 13 | `/enrollments` → `EnrollmentDetailView` | `640×800` | **PASS** | 3 hành động của Thu ngân đều là thẻ `<a>` nên icon ngang hàng, không tràn khung | [before-10-enrollment-detail-640.jpg](./evidence/gl-55/before-10-enrollment-detail-640.jpg) |
| 14 | `/admin/accounts` → `AccountDetailView` | `375×667` | **FAIL (nguy cơ tràn)** | Dòng `Email đăng nhập` monospace (`academic@globallink.edu.vn`) chỉ còn cách mép phải card ~1–2px; email dài hơn sẽ tràn ngang | [before-11-account-detail-375.jpg](./evidence/gl-55/before-11-account-detail-375.jpg) |

> **Phát hiện quan trọng ngoài dự kiến ở Pass 1:** Trong [src/components/ui/Button.tsx](../../src/components/ui/Button.tsx#L53), `<span>{loading && loadingText ? loadingText : children}</span>` bọc cả icon SVG + nhãn chữ bên trong một `<span>` inline (không phải flex), khiến **mọi nút `<Button>` có icon trên toàn hệ thống** bị xếp icon chồng lên trên chữ thay vì nằm ngang hàng như thẻ `<a>`.

## 4. Danh sách lỗi đã khắc phục & kiểm tra hồi quy tự động

### 4.1. Tổng hợp thay đổi (23 tệp UI, không đổi logic nghiệp vụ/API)

| Nhóm lỗi | Nguyên nhân gốc | Tệp đã chỉnh sửa | Cách khắc phục chính |
| :--- | :--- | :--- | :--- |
| Lỗi hệ thống `<Button>` icon chồng trên chữ | `children` bị bọc trong `<span>` không phải flex | `src/components/ui/Button.tsx` | Bỏ thẻ `<span>` bọc thừa khi không ở trạng thái `loadingText`, để icon và nhãn nằm trực tiếp trong `<button className="inline-flex ... gap-2">` |
| Header công khai & đè nút nổi `ChatWidget` | Header cố định `h-16`, thiếu `whitespace-nowrap`, không ẩn liên kết trùng trên mobile, thiếu đệm đáy | `src/app/page.tsx`, `src/app/tu-van/page.tsx` | Đổi sang `min-h-16 flex-wrap sm:h-16 sm:flex-nowrap`, gọn padding/cỡ chữ trên `< 640px`, ẩn tab `Tư vấn` trùng trên `/tu-van` dưới `sm`, thêm `pb-24` (`<main>` `/`) và `pb-20` (`<footer>` `/tu-van`) |
| `ConfirmDialog` & `Header` nội bộ & `PageHeader` | Thiếu cuộn nội bộ ở modal; `logoutError` bị ẩn trên mobile; `PageHeader` ép ngang ở `sm` | `src/components/ui/ConfirmDialog.tsx`, `src/components/layout/Header.tsx`, `src/components/ui/PageHeader.tsx` | Thêm `overflow-y-auto max-h-[calc(100dvh-2rem)]`, `shrink-0`/`break-words` cho `<dt>/<dd>`; thêm `aria-label` nút đăng xuất và dải báo lỗi đăng xuất hiển thị cả mobile; dời breakpoint `PageHeader` lên `md:` |
| Căn lề zíc-zắc, nhóm nút ép hẹp & tràn email/chuỗi dài ở trang chi tiết | Thiếu `min-w-0`, `break-all`/`break-words`, `sm:text-right`; `shrink-0` áp dụng quá sớm | `StudentDetailView.tsx`, `EnrollmentDetailView.tsx`, `AccountDetailView.tsx`, `ClassDetailView.tsx`, `TeacherDetailView.tsx`, `ProgramDetailView.tsx`, `CourseDetailView.tsx`, `ConsultationDetailView.tsx`, `PublicConsultationForm.tsx` | Dời `flex-row` & `shrink-0` lên `md:`/`lg:` cho nhóm nhiều nút; thống nhất căn trái trên mobile và `sm:text-right` trên desktop ở `<dl>`; thêm `break-all`/`break-words`, `flex-wrap` dòng `Lớp đã đăng ký`, `whitespace-nowrap` số tiền VND và `self-start` cho badge trạng thái |
| Stepper chật, rớt `đ`, gãy mã `DK-`, cột hẹp & in ấn bảng học phí | `grid-cols-3` cứng, thiếu `whitespace-nowrap`/`minWidthClassName`, `tfoot colSpan={2}` lệch khi ẩn cột `Thao tác` lúc in | `NewPaymentFlow.tsx`, `PaymentDetailView.tsx`, `NewEnrollmentFlow.tsx`, `EnrollmentsWorkspace.tsx`, `StudentsWorkspace.tsx`, `ConsultationsWorkspace.tsx`, `StudentBalanceView.tsx`, `BalanceDetailView.tsx` | Chuyển stepper & khung tổng hợp 3 cột sang `grid-cols-1` trên mobile; sửa nút `balance_changed` sang `flex-col-reverse sm:flex-row`; mở rộng cột bộ lọc `/consultations` (`md:col-span-5/4/3`); thêm `whitespace-nowrap` cho mã `DK-...`/lớp/số tiền/`Chi tiết >`; tăng `minWidthClassName` cho bảng 6–7 cột; thêm `print:overflow-visible`, `print:min-w-0` và tách `<td>` cuối trong `tfoot` của `StudentBalanceView` |

### 4.2. Kết quả kiểm tra hồi quy tự động

| Lệnh kiểm tra | Kết quả |
| :--- | :--- |
| `npm run lint` (`eslint`) | **Đạt** (0 lỗi, 0 cảnh báo) |
| `npx tsc --noEmit` | **Đạt** (0 lỗi kiểu dữ liệu) |
| `npm test` (toàn bộ 21 tệp unit test) | **Đạt `176/176` test** (`0 fail`) |
| `npm run build` (Next.js production build) | **Đạt** (`33/33` route biên dịch thành công) |

## 5. Kết quả kiểm tra lại Lần 2 — Sau khi sửa (Pass 2)

| STT | Màn hình / Thành phần | Viewport | Trạng thái | Xác nhận so với Lần 1 | Lỗi Console JS | Ảnh minh chứng |
| :---: | :--- | :---: | :---: | :--- | :---: | :--- |
| 1 | Trang chủ `/` (đầu trang) | `375×667` | **PASS** *(lưu ý nhỏ)* | Hết gãy chữ giữa cụm; header xếp gọn thành 2 dòng sạch sẽ (`GL Global Link` / `Nhận tư vấn` + `Đăng nhập nội bộ`). Nút `Tư vấn AI` sát mép phải nút CTA (~2–4px, không đè chữ) | `0` | [after-01-home-375.jpg](./evidence/gl-55/after-01-home-375.jpg) |
| 2 | Trang chủ `/` (cuối trang) | `375×667` | **PASS** | Nút `Tư vấn AI` cách thoáng phía dưới thẻ thứ 3 (~40px) | `0` | [after-01b-home-bottom-375.jpg](./evidence/gl-55/after-01b-home-bottom-375.jpg) |
| 3 | `ChatWidget` mở | `375×667` | **PASS** | Khung chat cân đối, đủ nút đóng `×`, thông báo 30 ngày, `0/500`, ô nhập và nút gửi | `0` | [after-12-chat-widget-375.jpg](./evidence/gl-55/after-12-chat-widget-375.jpg) |
| 4 | `/tu-van` (header) | `375×667` | **PASS** *(lưu ý nhỏ)* | Đã ẩn mục `Tư vấn` trùng trên mobile, hết gãy 3 dòng và cắt mép trên; header xếp 2 dòng gọn *(ở `y=0`, nút `Tư vấn AI` còn chạm cuối dòng gợi ý thứ 3)* | `0` | [after-02-tu-van-header-375.jpg](./evidence/gl-55/after-02-tu-van-header-375.jpg) |
| 5 | `/tu-van` (footer) | `375×667` | **PASS** | **Đã khắc phục:** toàn bộ dòng bản quyền & liên kết footer nằm gọn phía trên nút `Tư vấn AI` | `0` | [after-02b-tu-van-footer-375.jpg](./evidence/gl-55/after-02b-tu-van-footer-375.jpg) |
| 6 | `/login` | `375×667` | **PASS** | Card căn giữa rõ ràng, nút `Hiện` mật khẩu gọn gàng | `0` | [after-13-login-375.jpg](./evidence/gl-55/after-13-login-375.jpg) |
| 7 | `StudentDetailView` | `640×800` | **PASS** | **Đã khắc phục:** `Chỉnh sửa hồ sơ` và `Thêm người giám hộ` hiển thị icon ngang hàng chữ, đồng bộ chiều cao với 2 link `<a>` cạnh bên | `0` | [after-03-student-detail-640.jpg](./evidence/gl-55/after-03-student-detail-640.jpg) |
| 8 | `StudentDetailView` (cuối trang) | `375×667` | **PASS** | **Đã khắc phục:** `+ Thêm người giám hộ` icon ngang hàng; `Lớp đã đăng ký (1)` và `Xem tất cả đăng ký →` xuống dòng gọn gàng | `0` | [after-03b-student-detail-375.jpg](./evidence/gl-55/after-03b-student-detail-375.jpg) |
| 9 | `Sidebar` drawer di động | `375×667` | **PASS** | Mở/đóng mượt, hiển thị vai trò, nút đóng `×`, đủ liên kết điều hướng và quay về trang chủ | `0` | [after-11-sidebar-drawer-375.jpg](./evidence/gl-55/after-11-sidebar-drawer-375.jpg) |
| 10 | `/courses` | `375×667` | **PASS** | Bố cục rõ ràng, `+ Thêm khóa học` icon ngang hàng | `0` | [after-14-courses-375.jpg](./evidence/gl-55/after-14-courses-375.jpg) |
| 11 | `/teachers` | `375×667` | **PASS** | Bố cục rõ ràng, `+ Thêm giáo viên` icon ngang hàng | `0` | [after-15-teachers-375.jpg](./evidence/gl-55/after-15-teachers-375.jpg) |
| 12 | `ClassDetailView` (`<dl>`) | `375×667` | **PASS** | **Đã khắc phục:** hết lỗi căn lề zíc-zắc; toàn bộ 5 dòng căn trái đồng nhất trên mobile, icon nút ngang hàng | `0` | [after-04-class-detail-375.jpg](./evidence/gl-55/after-04-class-detail-375.jpg) |
| 13 | `ConfirmDialog` (`Bắt đầu học`) | `375×667` | **PASS** | Hộp thoại gọn, có lề trên/dưới rộng và đã bật `overflow-y-auto` + `max-h-[calc(100dvh-2rem)]`; nhãn `Trạng thái mới` nằm trên 1 dòng | `0` | [after-05-confirm-dialog-375.jpg](./evidence/gl-55/after-05-confirm-dialog-375.jpg) |
| 14 | `/enrollments/new` | `375×667` | **PASS** | **Đã khắc phục:** thanh 3 bước xếp dọc gọn gàng trên 1 dòng mỗi bước; `+ Tạo hồ sơ học viên` icon ngang hàng | `0` | [after-06-enrollments-new-375.jpg](./evidence/gl-55/after-06-enrollments-new-375.jpg) |
| 15 | `/consultations` (lọc `Mới`) | `768×1024` | **PASS** | **Đã khắc phục:** `Đặt lại` icon ngang hàng cạnh `1 yêu cầu`; cột `Chi tiết >` nằm gọn trên **1 dòng ngang** | `0` | [after-07-consultations-filter-768.jpg](./evidence/gl-55/after-07-consultations-filter-768.jpg) |
| 16 | `/forbidden` | `375×667` | **PASS** | Chặn truy cập `cashier → /admin/accounts` hiển thị card 403 rõ ràng, icon nút ngang hàng | `0` | [after-16-forbidden-375.jpg](./evidence/gl-55/after-16-forbidden-375.jpg) |
| 17 | `/payments/new` Bước 2 | `375×667` | **PASS** | **Đã khắc phục:** 3 số tiền tổng hợp xếp dọc rõ ràng (`7.430.000 đ`, `1.500.000 đ`, `5.930.000 đ`), không rớt `đ`; bảng giữ mã `DK-70000000`, mã lớp và số tiền trên 1 dòng | `0` | [after-08-payments-new-step2-375.jpg](./evidence/gl-55/after-08-payments-new-step2-375.jpg) |
| 18 | `/balances` (`PageHeader`) | `640×800` | **PASS** | **Đã khắc phục:** `Làm mới` icon ngang hàng, đồng đều chiều cao với `Sổ phiếu thu` và `Lập phiếu thu` | `0` | [after-09-balances-640.jpg](./evidence/gl-55/after-09-balances-640.jpg) |
| 19 | `/balances` → `StudentBalanceView` | `640×800` | **PASS** | **Đã khắc phục:** `In bảng học phí` & `Xuất CSV` icon ngang hàng; `DK-70000000 >`, mã lớp và số tiền trên 1 dòng | `0` | [after-09b-student-balance-640.jpg](./evidence/gl-55/after-09b-student-balance-640.jpg) |
| 20 | `EnrollmentDetailView` | `640×800` | **PASS** | Bố cục rõ ràng, đủ 3 nút Thu ngân icon ngang hàng, không tràn khung | `0` | [after-10-enrollment-detail-640.jpg](./evidence/gl-55/after-10-enrollment-detail-640.jpg) |
| 21 | `AccountDetailView` | `375×667` | **PASS** | Email phần mô tả xuống dòng an toàn bằng `break-all`; `Email đăng nhập` nằm gọn trong card | `0` | [after-11-account-detail-375.jpg](./evidence/gl-55/after-11-account-detail-375.jpg) |
| 22 | `/admin/accounts` (Desktop) | `1280×720` | **PASS** | Sidebar, header, `+ Tạo tài khoản`, bộ lọc và bảng hiển thị chuẩn trên màn hình máy tính | `0` | [after-17-desktop-1280.jpg](./evidence/gl-55/after-17-desktop-1280.jpg) |

## 6. Kết luận, ghi nhận phụ và hạn chế (dùng cho Chương 5 của `GL-65`)

### 6.1. Kết luận
- Toàn bộ lỗi bố cục màn hình nhỏ phát hiện ở **Pass 1** (header công khai gãy dòng/cắt mép trên, nút nổi đè footer, căn lề zíc-zắc `<dl>`, rớt ký hiệu `đ` & gãy mã `DK-`, stepper chật, cột `Chi tiết >` gãy 3 dòng, và lỗi hệ thống `<Button>` icon chồng trên chữ) đều đã **khắc phục triệt để và xác nhận Pass ở Pass 2**.
- Kiểm tra hồi quy đạt sạch: `lint` (0 lỗi), `tsc --noEmit` (0 lỗi), `npm test` (**176/176 pass**), `next build` (`33/33` route), và **0 lỗi runtime JavaScript trên Console** qua toàn bộ 22 ảnh chụp Pass 2.

### 6.2. Ghi nhận nhỏ ngoài phạm vi cốt lõi `GL-55`
- **Trạng thái nút Đăng xuất sau điều hướng mềm từ `/login`:** Trên Chrome ở một số lần điều hướng client-side ngay sau khi đăng nhập, nút đăng xuất ở `Header` tạm hiển thị trạng thái quay spinner/disabled (`Đang đăng xuất...`) cho tới lần tải lại/điều hướng kế tiếp. Không thuộc phạm vi CSS/responsive của `GL-55`, đề xuất rà soát thêm trong `GL-57` (kiểm thử luồng xác thực `TC01–TC07`).
- **Ghi nhận UI/a11y nhỏ:** Trên `375px` ở vị trí cuộn đầu trang (`y=0`) của `/tu-van`, nút nổi `Tư vấn AI` vẫn chạm cuối dòng gợi ý thứ 3 (nhưng hết đè footer khi cuộn xuống); mã `HV-2026- / 001` ở thẻ học viên tại `/enrollments/new` còn xuống dòng nhẹ; Chrome DevTools ghi nhận cảnh báo accessibility không phải lỗi (`issue`) về một số ô nhập lọc chưa gắn `id`/`name`.

### 6.3. Hạn chế phạm vi kiểm tra
- **Trình duyệt đã chạy tự động:** Toàn bộ ảnh chụp `before-*`/`after-*` được thực hiện trực tiếp trên **Google Chrome `159.0.8154.108` (`Blink`)**. Trình duyệt **Safari `18.3` (`WebKit`)** có sẵn trên macOS chưa được chạy tự động trong phiên này; cần kiểm tra nhanh thủ công trên Safari (đặc biệt `100dvh` của `ChatWidget`, cuộn ngang bảng, in phiếu thu `window.print()` và ô chọn ngày `input[type="date"]`) cùng Edge/Firefox trước mốc phát hành `GL-59`.
- **Đo đạc DOM bằng JS & thiết bị thật:** Công cụ `evaluate_script` trong phiên bị chặn bởi cấu hình quyền cục bộ nên việc xác nhận tràn ngang dựa trên ảnh chụp `deviceScaleFactor: 2` và DOM snapshot; màn hình nhỏ được kiểm tra qua giả lập viewport trên Chrome máy tính, chưa kiểm tra trên điện thoại vật lý iOS/Android.
