# KẾ HOẠCH TRIỂN KHAI JIRA – ĐỒ ÁN GLOBAL LINK
*Môn Kỹ thuật phần mềm (HUTECH) | Thời gian: 14/12/2026 – 27/12/2026 | Project Key: GL*

---

## Sheet 1: Tong_Quan

### 1. Tổng hợp khối lượng theo Sprint

| Phân loại / Sprint | Thời gian | Số lượng Ticket | Tổng Story Points (SP) | Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| Sprint 1: Nền tảng và nghiệp vụ lõi | 14/12 – 20/12/2026 | 22 | 87 | 22 ticket (5 Task + 17 Story) |
| Sprint 2: Hoàn thiện, kiểm thử, bàn giao | 21/12 – 27/12/2026 | 18 | 67 | 18 ticket (4 Task + 14 Story) |
| Backlog (Mở rộng P2) | Chưa xếp lịch | 3 | 15 | 3 Story mở rộng (S32–S34) |
| **TỔNG CỘNG TOÀN BỘ BACKLOG** | **14 ngày (2 Sprint)** | **43** | **169** | **154 SP trong Sprint + 15 SP P2** |

### 2. Phân bổ khối lượng theo thành viên

| Thành viên | Vai trò chính | Số Ticket | SP Sprint 1 | SP Sprint 2 | Tổng SP |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Phụng | Nhóm trưởng, Hạ tầng, Phân quyền, Kiểm thử, Báo cáo | 14 | 37 | 20 | 57 |
| Huyền | Backend, Cơ sở dữ liệu (Supabase), Đăng ký & Thu phí | 9 | 18 | 20 | 38 |
| Đạt | Frontend, Giao diện UI/UX, Wireframe Figma, Slide | 9 | 22 | 9 | 31 |
| Nhật | AI Chatbot (Gemini), Dữ liệu mẫu, Kiểm thử Chatbot | 8 | 10 | 18 | 28 |
| Chưa gán | Các tính năng mở rộng ưu tiên thấp (P2) | 3 | 0 | 0 | 15 |
| **TỔNG CỘNG** | **4 thành viên + Backlog P2** | **43** | **87** | **67** | **169** |

---

## Sheet 2: 8_Epic

*Dùng để tạo 8 Epic ở cột bên trái màn hình Backlog trên Jira (không gán điểm SP trực tiếp cho Epic).*

| Mã Epic | Tên Epic (Summary trên Jira) | Phạm vi (Description trên Jira) | Phụ trách Epic | Sprint | Số Ticket con | Tổng SP |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| E1 | [E1] Xác thực và phân quyền | FR01–FR03, MT01, BR01–BR02 | Phụng | S1–S2 | 5 | 19 |
| E2 | [E2] Khóa học, giáo viên, lớp học | FR04–FR06, MT02, BR03–BR05 | Đạt | S1 | 4 | 18 |
| E3 | [E3] Học viên và phụ huynh | FR07, MT03, BR08 | Phụng | S1 | 2 | 6 |
| E4 | [E4] Đăng ký lớp | FR08, MT03, BR05–BR10, BR13 | Huyền | S1 | 2 | 13 |
| E5 | [E5] Thu học phí và công nợ | FR09, FR10, MT04, BR11–BR13 | Huyền | S2 | 3 | 13 |
| E6 | [E6] Chatbot và yêu cầu tư vấn | FR11–FR13, MT05, BR14–BR18 | Nhật | S1–S2 | 10 | 39 |
| E7 | [E7] Kiểm thử và triển khai | MT06, NFR01–NFR10 | Phụng | S1–S2 | 10 | 32 |
| E8 | [E8] Tài liệu và báo cáo | MT06, MT07 | Phụng | S1–S2 | 7 | 29 |
| **TỔNG** | **8 Epic toàn dự án** | **Đầy đủ FR01–FR13 & NFR01–NFR10** | **4 thành viên** | **2 Sprint** | **43** | **169** |

---

## Sheet 3: Danh_Sach_Ticket

*Bảng tra cứu phân công, gắn Epic và Sprint (GL-28 đến GL-70).*

| Mã Jira | Mã tạm | Loại | Summary (Tên ticket trên Jira) | Gắn Epic | Kéo vào Sprint | Giao cho (Assignee) | Story Points | Priority | Due Date | Labels | Trạng thái thao tác |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| GL-28 | T01 | Task | [T01] Khởi tạo hạ tầng dự án | E7 | Sprint 1 | Phụng | 5 | High | 14/12/2026 | devops,security | Hoàn tất |
| GL-29 | S01 | Story | [S01] Đăng nhập, đăng xuất theo vai trò | E1 | Sprint 1 | Đạt | 3 | High | 18/12/2026 | fe,security | Đã gắn Epic & Sprint |
| GL-30 | S02 | Story | [S02] Phân quyền ở API và RLS theo ma trận mục 2.2 | E1 | Sprint 1 | Phụng | 5 | High | 19/12/2026 | be,db,security | Đã gắn Epic & Sprint |
| GL-31 | S03 | Story | [S03] Quản lý tài khoản và vai trò | E1 | Sprint 2 | Huyền | 3 | Medium | 22/12/2026 | be,fe,security | Đã gắn Epic & Sprint |
| GL-32 | T05 | Task | [T05] Schema, ràng buộc, migration | E1 | Sprint 1 | Huyền | 5 | High | 18/12/2026 | db | Hoàn tất |
| GL-33 | T06 | Task | [T06] Khung giao diện và điều hướng theo vai trò | E1 | Sprint 1 | Đạt | 3 | High | 18/12/2026 | fe | Đã gắn Epic & Sprint |
| GL-34 | S04 | Story | [S04] Quản lý chương trình và khóa học | E2 | Sprint 1 | Đạt | 5 | High | 19/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-35 | S05 | Story | [S05] Quản lý giáo viên | E2 | Sprint 1 | Đạt | 3 | High | 19/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-36 | S06 | Story | [S06] Mở và cập nhật lớp học | E2 | Sprint 1 | Phụng | 5 | High | 20/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-37 | S07 | Story | [S07] Hồ sơ học viên | E3 | Sprint 1 | Phụng | 3 | High | 20/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-38 | S08 | Story | [S08] Phụ huynh, người giám hộ | E3 | Sprint 1 | Phụng | 3 | High | 20/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-39 | S09 | Story | [S09] Đăng ký lớp có kiểm tra điều kiện (hàm create_enrollment) | E4 | Sprint 1 | Huyền | 8 | High | 20/12/2026 | be,db,test | Hoàn tất |
| GL-40 | S10 | Story | [S10] Màn hình đăng ký lớp và danh sách đăng ký | E4 | Sprint 1 | Đạt | 5 | High | 20/12/2026 | fe | Đã gắn Epic & Sprint |
| GL-41 | S11 | Story | [S11] Lập phiếu thu (hàm create_payment) | E5 | Sprint 2 | Phụng | 5 | High | 21/12/2026 | be,db,fe,test | Đã gắn Epic & Sprint |
| GL-42 | S12 | Story | [S12] Tra cứu công nợ | E5 | Sprint 2 | Đạt | 3 | High | 22/12/2026 | fe,db | Đã gắn Epic & Sprint |
| GL-43 | T07 | Task | [T07] Thử gọi Gemini từ API route (spike) | E6 | Sprint 1 | Nhật | 2 | High | 18/12/2026 | ai,be | Hoàn tất |
| GL-44 | S13 | Story | [S13] View công khai cho chatbot | E6 | Sprint 1 | Nhật | 3 | High | 18/12/2026 | db,security | Hoàn tất |
| GL-45 | S14 | Story | [S14] Chatbot API hỏi đáp bằng Gemini | E6 | Sprint 1 | Phụng | 5 | High | 20/12/2026 | ai,be | Đã gắn Epic & Sprint |
| GL-46 | S15 | Story | [S15] Khung chat trên giao diện | E6 | Sprint 1 | Phụng | 3 | High | 20/12/2026 | fe | Đã gắn Epic & Sprint |
| GL-47 | S16 | Story | [S16] Chatbot với dữ liệu thật và xử lý thiếu dữ liệu | E6 | Sprint 2 | Nhật | 5 | High | 22/12/2026 | ai,be | Đã gắn Epic & Sprint |
| GL-48 | S17 | Story | [S17] Giới hạn tần suất, xử lý lỗi và an toàn chatbot | E6 | Sprint 2 | Nhật | 5 | High | 23/12/2026 | ai,be,security | Đã gắn Epic & Sprint |
| GL-49 | S18 | Story | [S18] Lưu hội thoại và xóa sau 30 ngày | E6 | Sprint 2 | Huyền | 3 | High | 23/12/2026 | be,db | Đã gắn Epic & Sprint |
| GL-50 | S19 | Story | [S19] Biểu mẫu gửi yêu cầu tư vấn | E6 | Sprint 1 | Nhật | 3 | High | 20/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-51 | S20 | Story | [S20] Xử lý yêu cầu tư vấn | E6 | Sprint 2 | Đạt | 5 | Medium | 22/12/2026 | be,fe | Đã gắn Epic & Sprint |
| GL-52 | T08 | Task | [T08] Tài khoản mẫu và dữ liệu mẫu | E7 | Sprint 1 | Nhật | 2 | High | 19/12/2026 | db,test | Đã gắn Epic & Sprint |
| GL-53 | T09 | Task | [T09] Unit test công thức và trạng thái lớp | E7 | Sprint 2 | Huyền | 2 | Medium | 23/12/2026 | test | Đã gắn Epic & Sprint |
| GL-54 | T10 | Task | [T10] Đo hiệu năng màn hình danh sách | E7 | Sprint 2 | Huyền | 2 | Medium | 24/12/2026 | test,db | Đã gắn Epic & Sprint |
| GL-55 | T11 | Task | [T11] Kiểm tra màn hình nhỏ và trình duyệt | E7 | Sprint 2 | Đạt | 1 | Low | 25/12/2026 | fe,test | Đã gắn Epic & Sprint |
| GL-56 | T12 | Task | [T12] Rà soát bí mật trước khi nộp | E7 | Sprint 2 | Phụng | 1 | High | 27/12/2026 | security,devops | Đã gắn Epic & Sprint |
| GL-57 | S21 | Story | [S21] Kiểm thử hệ thống P0 (TC01–TC18) | E7 | Sprint 2 | Phụng | 8 | High | 25/12/2026 | test,security | Đã gắn Epic & Sprint |
| GL-58 | S22 | Story | [S22] Kiểm thử chatbot và bảo mật (TC19–TC27) | E7 | Sprint 2 | Nhật | 5 | High | 25/12/2026 | ai,test,security | Đã gắn Epic & Sprint |
| GL-59 | S23 | Story | [S23] Triển khai bản ổn định trên Vercel | E7 | Sprint 2 | Phụng | 3 | High | 25/12/2026 | devops | Đã gắn Epic & Sprint |
| GL-60 | S24 | Story | [S24] Chuẩn bị demo | E7 | Sprint 2 | Phụng | 3 | High | 27/12/2026 | doc | Đã gắn Epic & Sprint |
| GL-61 | S25 | Story | [S25] Tài liệu yêu cầu | E8 | Sprint 1 | Phụng | 3 | High | 15/12/2026 | doc | Hoàn tất |
| GL-62 | S26 | Story | [S26] Đặc tả Use Case trọng tâm, Activity và Sequence | E8 | Sprint 1 | Phụng | 5 | High | 16/12/2026 | doc | Hoàn tất |
| GL-63 | S27 | Story | [S27] Thiết kế dữ liệu, phân quyền, kiến trúc | E8 | Sprint 1 | Huyền | 5 | High | 17/12/2026 | doc,db | Hoàn tất |
| GL-64 | S28 | Story | [S28] Wireframe giao diện (Figma) | E8 | Sprint 1 | Đạt | 3 | High | 17/12/2026 | doc,fe | Hoàn tất |
| GL-65 | S29 | Story | [S29] Báo cáo đồ án và bảng truy vết | E8 | Sprint 2 | Huyền | 8 | High | 26/12/2026 | doc | Đã gắn Epic & Sprint |
| GL-66 | S30 | Story | [S30] Slide thuyết trình | E8 | Sprint 2 | Nhật | 3 | Medium | 26/12/2026 | doc | Đã gắn Epic & Sprint |
| GL-67 | S31 | Story | [S31] Minh chứng quản lý dự án | E8 | Sprint 2 | Huyền | 2 | Medium | 27/12/2026 | doc | Đã gắn Epic & Sprint |
| GL-68 | S32 | Story | [S32] Gợi ý khóa học theo nhu cầu | E6 | Backlog | Chưa gán | 5 | Low | | ai | Để trống |
| GL-69 | S33 | Story | [S33] Thống kê cơ bản | E5 | Backlog | Chưa gán | 5 | Low | | be,fe | Để trống |
| GL-70 | S34 | Story | [S34] Lịch học chi tiết | E2 | Backlog | Chưa gán | 5 | Low | | be,fe | Để trống |
| **TỔNG** | **43 ticket** | | **Toàn bộ Backlog dự án Global Link (GL-28 đến GL-70)** | **8 Epic** | **S1: 22 \| S2: 18 \| BL: 3** | **4 thành viên** | **169** | | | | |

---

## Sheet 4: 21_Subtask_San

*Mở chi tiết các Story tương ứng (S06, S09, S11, S14, S20, S21) -> bấm Add child issue (Subtask) để nhập.*

| Story cha | Mã Jira cha | Mã Sub-task | Tên Sub-task (Summary) | Người thực hiện | Hạn (Due Date) |
| :--- | :--- | :--- | :--- | :--- | :---: |
| S06 | GL-36 | S06.1 | [S06.1][BE] API lớp học và quy tắc chuyển trạng thái (bảng 4.1) | Phụng | 20/12/2026 |
| S06 | GL-36 | S06.2 | [S06.2][FE] Màn hình mở lớp, gán giáo viên, đổi trạng thái | Đạt | 20/12/2026 |
| S09 | GL-39 | S09.1 | [S09.1][DB] Hàm create_enrollment: khóa dòng lớp, kiểm tra BR05–BR07, tính số phải thu, ghi trong một giao dịch | Huyền | 19/12/2026 |
| S09 | GL-39 | S09.2 | [S09.2][BE] API đăng ký: kiểm tra quyền Tư vấn, mức giảm 0–50, người giám hộ (BR08), đổi lỗi thành thông báo rõ | Huyền | 20/12/2026 |
| S09 | GL-39 | S09.3 | [S09.3][Test] Unit test công thức mục 4.2 và test TC08–TC11, TC13–TC15 | Huyền | 20/12/2026 |
| S09 | GL-39 | S09.4 | [S09.4][Test] TC12: hai yêu cầu đồng thời tranh chỗ cuối cùng (chạy sáng 21/12, trước Review) | Phụng | 21/12/2026 |
| S09 | GL-39 | S09.5 | [S09.5][Doc] Cập nhật đặc tả UC07 và Sequence đăng ký cho khớp mã | Phụng | 25/12/2026 |
| S11 | GL-41 | S11.1 | [S11.1][DB] Hàm create_payment: khóa dòng đăng ký, số tiền lớn hơn 0, không vượt số còn nợ, một giao dịch | Phụng | 21/12/2026 |
| S11 | GL-41 | S11.2 | [S11.2][BE] API lập phiếu thu: chỉ Thu ngân; không có thao tác sửa hay xóa phiếu | Phụng | 21/12/2026 |
| S11 | GL-41 | S11.3 | [S11.3][FE] Màn hình lập phiếu: chọn học viên, chọn đăng ký, nhập số tiền và phương thức | Đạt | 21/12/2026 |
| S11 | GL-41 | S11.4 | [S11.4][Test] Thu nhiều lần, thu vượt, số tiền không hợp lệ, lỗi giữa chừng (TC16–TC18) | Huyền | 21/12/2026 |
| S14 | GL-45 | S14.1 | [S14.1][BE] API chatbot: kiểm tra đầu vào, giới hạn độ dài, gọi Gemini phía máy chủ | Nhật | 19/12/2026 |
| S14 | GL-45 | S14.2 | [S14.2][BE] Truy vấn hai view công khai, chọn nhóm thông tin theo câu hỏi | Nhật | 19/12/2026 |
| S14 | GL-45 | S14.3 | [S14.3][AI] Prompt hệ thống: chỉ trả lời theo dữ liệu cung cấp, từ chối ngoài phạm vi, gợi ý gửi yêu cầu tư vấn | Nhật | 19/12/2026 |
| S14 | GL-45 | S14.4 | [S14.4][Test] Người khác chạy 10 câu đầu: có dữ liệu, thiếu dữ liệu, ngoài phạm vi | Phụng | 20/12/2026 |
| S20 | GL-51 | S20.1 | [S20.1][BE] API danh sách và cập nhật yêu cầu tư vấn, kiểm tra quyền | Huyền | 22/12/2026 |
| S20 | GL-51 | S20.2 | [S20.2][FE] Màn hình danh sách, đổi trạng thái, ghi chú | Đạt | 22/12/2026 |
| S21 | GL-57 | S21.1 | [S21.1][Test] Lập test plan và danh sách TC01–TC18; ghi kết quả theo mục 11.4 | Nhật | 24/12/2026 |
| S21 | GL-57 | S21.2 | [S21.2][Test] Chạy TC01–TC07 theo từng vai trò | Đạt | 24/12/2026 |
| S21 | GL-57 | S21.3 | [S21.3][Test] Chạy TC08–TC18 (đăng ký, phiếu thu, công nợ) | Phụng | 24/12/2026 |
| S21 | GL-57 | S21.4 | [S21.4][Test] Tổng hợp kết quả lần 1, tạo Bug cho TC Fail, kiểm tra lại sau khi sửa | Phụng | 25/12/2026 |