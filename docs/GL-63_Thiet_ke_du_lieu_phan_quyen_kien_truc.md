# GL-63 – THIẾT KẾ DỮ LIỆU, PHÂN QUYỀN VÀ KIẾN TRÚC HỆ THỐNG

## 1. MỤC ĐÍCH VÀ PHẠM VI

### 1.1. Mục đích

Tài liệu này xác định thiết kế dữ liệu, phân quyền và kiến trúc kỹ thuật cho hệ thống quản lý trung tâm tiếng Anh Global Link tích hợp chatbot AI tư vấn học viên. Tài liệu là căn cứ triển khai các chức năng, xây dựng cơ sở dữ liệu, API, kiểm soát truy cập và kiểm thử hệ thống.

Thiết kế được xây dựng trên cơ sở tài liệu yêu cầu SRS GL-61, tài liệu đặc tả Use Case, Activity Diagram và Sequence Diagram GL-62, cùng đề cương đồ án và mã nguồn hiện có của dự án.

### 1.2. Phạm vi

Thiết kế bao gồm:

- Mô hình dữ liệu và quan hệ giữa các bảng.
- Từ điển dữ liệu, khóa chính, khóa ngoại và các ràng buộc.
- Ma trận phân quyền theo vai trò.
- Kiến trúc tổng thể và luồng xử lý giữa giao diện, API, cơ sở dữ liệu và dịch vụ AI.
- Thiết kế các API, view và hàm xử lý nghiệp vụ trọng yếu.
- Các yêu cầu bảo mật, toàn vẹn dữ liệu và lưu trữ thông tin.

Phạm vi nghiệp vụ tuân theo GL-61; không tự bổ sung các chức năng đã xác định ngoài phạm vi đồ án.

### 1.3. Tài liệu căn cứ

| STT | Tài liệu | Vai trò |
|---|---|---|
| 1 | GL-61 – Tài liệu yêu cầu SRS | Xác định yêu cầu chức năng, phi chức năng, tác nhân, phân quyền và quy tắc nghiệp vụ |
| 2 | GL-62 – Đặc tả Use Case, Activity và Sequence | Xác định luồng xử lý, điều kiện, ngoại lệ và trách nhiệm giữa các thành phần |
| 3 | Đề cương đồ án Global Link | Xác định định hướng công nghệ, mô hình dữ liệu và kiến trúc dự kiến |
| 4 | Mã nguồn GlobalLink-main | Đối chiếu hiện trạng triển khai trong repository |

## 2. NGUYÊN TẮC THIẾT KẾ

### 2.1. Nguyên tắc thiết kế dữ liệu

- Dữ liệu được tổ chức theo các thực thể nghiệp vụ, hạn chế trùng lặp và bảo đảm quan hệ nhất quán.
- Sử dụng khóa chính để định danh bản ghi và khóa ngoại để bảo đảm liên kết giữa các thực thể.
- Các quy tắc nghiệp vụ quan trọng phải được kiểm soát tại cơ sở dữ liệu, không chỉ dựa vào kiểm tra trên giao diện.
- Học phí áp dụng và số phải thu được lưu cố định tại thời điểm đăng ký.
- Công nợ được xác định từ số phải thu và tổng các phiếu thu đã ghi nhận.
- Phiếu thu đã lập không được sửa hoặc xóa trong phạm vi đồ án.

### 2.2. Nguyên tắc phân quyền

- Mỗi tài khoản nội bộ có đúng một vai trò.
- Chỉ Admin được tạo tài khoản và gán vai trò.
- Giáo viên là dữ liệu danh mục, không phải tài khoản đăng nhập.
- Quyền truy cập phải được kiểm tra ở API và chính sách bảo mật cơ sở dữ liệu (RLS).
- Không xem việc ẩn chức năng trên giao diện là biện pháp phân quyền đầy đủ.

### 2.3. Nguyên tắc xử lý nghiệp vụ

- Đăng ký lớp phải kiểm tra trạng thái lớp, sĩ số, đăng ký trùng, người giám hộ và mức giảm.
- Thao tác đăng ký lớp sử dụng hàm create_enrollment và giao dịch cơ sở dữ liệu.
- Thao tác lập phiếu thu sử dụng hàm create_payment và giao dịch cơ sở dữ liệu.
- Các thao tác ghi nhiều dữ liệu liên quan phải bảo đảm tính nguyên tử: thành công toàn bộ hoặc không ghi dữ liệu dở dang.
- Chatbot chỉ được truy vấn dữ liệu công khai thông qua các view được máy chủ cho phép.

### 2.4. Nguyên tắc bảo vệ dữ liệu

- Không cung cấp dữ liệu học viên, phụ huynh, đăng ký, phiếu thu và công nợ cho chatbot.
- Khóa API Gemini chỉ được sử dụng ở phía máy chủ.
- Nội dung trò chuyện được thông báo cho khách trước khi sử dụng và lưu tối đa 30 ngày.
- Biểu mẫu yêu cầu tư vấn phải có xác nhận đồng ý để trung tâm liên hệ lại.


## 3. THIẾT KẾ MÔ HÌNH DỮ LIỆU

### 3.1. Danh sách thực thể dữ liệu

Cơ sở dữ liệu được tổ chức thành 12 bảng chính, tương ứng với các nhóm nghiệp vụ của hệ thống Global Link.

| STT | Tên bảng | Ý nghĩa | Nhóm nghiệp vụ |
|---:|---|---|---|
| 1 | profiles | Hồ sơ tài khoản người dùng nội bộ và vai trò | Tài khoản, phân quyền |
| 2 | programs | Chương trình đào tạo | Đào tạo |
| 3 | courses | Khóa học thuộc chương trình | Đào tạo |
| 4 | teachers | Danh mục giáo viên | Đào tạo |
| 5 | classes | Lớp học được mở theo khóa học | Đào tạo |
| 6 | students | Hồ sơ học viên | Học viên |
| 7 | guardians | Thông tin phụ huynh hoặc người giám hộ của học viên | Học viên |
| 8 | enrollments | Thông tin đăng ký học viên vào lớp và học phí áp dụng | Đăng ký |
| 9 | payments | Các phiếu thu thuộc từng lượt đăng ký | Học phí |
| 10 | chat_sessions | Phiên trò chuyện của khách với chatbot | Chatbot |
| 11 | chat_messages | Các tin nhắn thuộc phiên trò chuyện | Chatbot |
| 12 | consult_requests | Yêu cầu tư vấn do khách gửi và nhân viên xử lý | Tư vấn |

### 3.2. Quan hệ giữa các thực thể

Các quan hệ dữ liệu chính của hệ thống được xác định như sau:

| STT | Thực thể cha | Thực thể con | Quan hệ | Ý nghĩa |
|---:|---|---|---|---|
| 1 | programs | courses | Một - nhiều | Một chương trình có nhiều khóa học; mỗi khóa học thuộc một chương trình. |
| 2 | courses | classes | Một - nhiều | Một khóa học có thể mở nhiều lớp; mỗi lớp thuộc một khóa học. |
| 3 | teachers | classes | Một - nhiều | Một giáo viên có thể phụ trách nhiều lớp; mỗi lớp có giáo viên phụ trách khi chuyển sang trạng thái Đang tuyển sinh. |
| 4 | students | guardians | Một - nhiều | Một học viên có thể có nhiều người giám hộ; mỗi người giám hộ thuộc một học viên. |
| 5 | students | enrollments | Một - nhiều | Một học viên có thể có nhiều lượt đăng ký lớp học. |
| 6 | classes | enrollments | Một - nhiều | Một lớp có thể có nhiều lượt đăng ký; mỗi lượt đăng ký thuộc một lớp. |
| 7 | enrollments | payments | Một - nhiều | Một lượt đăng ký có thể có nhiều phiếu thu; mỗi phiếu thu thuộc một lượt đăng ký. |
| 8 | chat_sessions | chat_messages | Một - nhiều | Một phiên trò chuyện có nhiều tin nhắn; mỗi tin nhắn thuộc một phiên trò chuyện. |
| 9 | profiles | enrollments | Một - nhiều | Một tài khoản Tư vấn có thể tạo nhiều lượt đăng ký; mỗi lượt đăng ký ghi nhận một tài khoản lập. |
| 10 | profiles | payments | Một - nhiều | Một tài khoản Thu ngân có thể lập nhiều phiếu thu; mỗi phiếu thu ghi nhận một tài khoản lập. |
| 11 | profiles | consult_requests | Một - nhiều | Một tài khoản Tư vấn có thể xử lý nhiều yêu cầu tư vấn; mỗi yêu cầu tư vấn có thể chưa có tài khoản xử lý hoặc ghi nhận một tài khoản Tư vấn khi được xử lý. |

Các quan hệ được triển khai bằng khóa chính và khóa ngoại tương ứng trong cơ sở dữ liệu. Trường `profiles.id` liên kết với định danh tài khoản tương ứng trong Supabase Auth. Đối với các trường hợp ghi nhận người thực hiện nghiệp vụ, trường khóa ngoại tham chiếu đến `profiles.id` nhằm xác định tài khoản nội bộ thực hiện thao tác.

Đối với bảng `consult_requests`, trường `handled_by` có thể để trống khi yêu cầu mới được tạo và chưa có nhân viên xử lý; khi nhân viên Tư vấn tiếp nhận hoặc cập nhật xử lý, hệ thống ghi nhận tài khoản tương ứng. Ngoài ra, các bảng `classes` và `students` lưu tùy chọn trường `created_by` tham chiếu `profiles.id` nhằm phục vụ truy vết người tạo bản ghi.

Các quan hệ trên là cơ sở để xây dựng sơ đồ ERD, thiết kế khóa ngoại, thiết lập chính sách RLS và kiểm soát tính toàn vẹn dữ liệu.

### 3.3. Quan hệ tài khoản và người lập nghiệp vụ

Bảng profiles lưu thông tin tài khoản nội bộ và vai trò người dùng. Các nghiệp vụ cần ghi nhận người thực hiện phải tham chiếu đến tài khoản tương ứng, bao gồm người tạo đăng ký, người lập phiếu thu và người xử lý yêu cầu tư vấn.

Giáo viên được lưu tại bảng teachers như dữ liệu danh mục, không tạo tài khoản đăng nhập cho giáo viên trong phạm vi đồ án.

### 3.4. Nguyên tắc liên kết và toàn vẹn dữ liệu

- Mỗi bảng có khóa chính để định danh bản ghi.
- Các quan hệ giữa bảng được triển khai bằng khóa ngoại.
- Không cho phép tạo đăng ký nếu học viên hoặc lớp học không tồn tại.
- Không cho phép tạo phiếu thu nếu lượt đăng ký tương ứng không tồn tại.
- Không cho phép một học viên đăng ký trùng cùng một lớp.
- Không cho phép xóa dữ liệu làm mất tính toàn vẹn của đăng ký và phiếu thu.
- Học viên dưới 18 tuổi tại ngày đăng ký phải có ít nhất một người giám hộ.

### 3.5. Các thành phần dữ liệu phục vụ truy vấn

Ngoài 12 bảng chính, hệ thống sử dụng các view để tổng hợp và giới hạn dữ liệu được truy cập:

| STT | Tên view | Mục đích |
|---:|---|---|
| 1 | public_courses | Cung cấp thông tin khóa học được phép công khai cho chatbot |
| 2 | public_open_classes | Cung cấp thông tin lớp đang tuyển sinh được phép công khai cho chatbot |
| 3 | enrollment_balances | Tổng hợp số phải thu, số đã thu và số còn nợ theo từng đăng ký |

Các view công khai dành cho chatbot chỉ cung cấp dữ liệu tuyển sinh được phép công khai. View enrollment_balances phục vụ nghiệp vụ tra cứu công nợ nội bộ theo phân quyền.

### 3.6. Các hàm xử lý nghiệp vụ tại cơ sở dữ liệu

| STT | Tên hàm | Chức năng |
|---:|---|---|
| 1 | create_enrollment | Kiểm tra điều kiện đăng ký, khóa dòng lớp, tính học phí áp dụng và ghi nhận đăng ký trong một giao dịch |
| 2 | create_payment | Khóa dòng đăng ký, kiểm tra số tiền thu hợp lệ và ghi phiếu thu trong một giao dịch |

Hai hàm trên phải bảo đảm tính nguyên tử của giao dịch. Khi có lỗi, toàn bộ thao tác ghi phải được hoàn tác, không để lại dữ liệu dở dang.

Lưu ý: Danh sách bảng, view và hàm trên là mô hình thiết kế theo tài liệu yêu cầu và đề cương. Việc triển khai thực tế phải được đối chiếu với cấu trúc cơ sở dữ liệu và migration của repository.

## 4. TỪ ĐIỂN DỮ LIỆU

### 4.1. Bảng profiles – Hồ sơ tài khoản

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; FK → auth.users.id | Định danh tài khoản |
| full_name | TEXT | NOT NULL | Họ và tên người dùng |
| role | TEXT | NOT NULL; CHECK IN ('admin', 'academic', 'advisor', 'cashier') | Vai trò: admin, academic, advisor, cashier |
| is_active | BOOLEAN | NOT NULL; mặc định TRUE | Trạng thái hoạt động của tài khoản |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo hồ sơ |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật gần nhất |

Ghi chú: Tên cột và giá trị `role` ở trên đã được chuẩn hóa đồng nhất với `src/types/database.ts` và migration SQL khởi tạo. Mỗi tài khoản nội bộ có đúng một vai trò; chỉ Admin được cấp tài khoản.

### 4.2. Bảng programs – Chương trình đào tạo

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh chương trình |
| name | TEXT | NOT NULL | Tên chương trình |
| description | TEXT | Có thể NULL | Mô tả chương trình |
| is_active | BOOLEAN | NOT NULL; mặc định TRUE | Trạng thái hoạt động |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

### 4.3. Bảng courses – Khóa học

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh khóa học |
| program_id | UUID | FK → programs.id; NOT NULL | Chương trình chứa khóa học |
| code | TEXT | NOT NULL; UNIQUE | Mã khóa học |
| name | TEXT | NOT NULL | Tên khóa học |
| description | TEXT | Có thể NULL | Mô tả khóa học |
| level | TEXT | NOT NULL | Trình độ |
| duration_weeks | INTEGER | NOT NULL; CHECK > 0 | Thời lượng khóa học (tuần) |
| list_price | NUMERIC(14,0) | NOT NULL; CHECK >= 0 | Học phí niêm yết |
| is_active | BOOLEAN | NOT NULL; mặc định TRUE | Trạng thái hoạt động |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

### 4.4. Bảng teachers – Giáo viên

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh giáo viên |
| full_name | TEXT | NOT NULL | Họ và tên giáo viên |
| phone | TEXT | Có thể NULL | Số điện thoại |
| email | TEXT | Có thể NULL | Địa chỉ email |
| expertise | TEXT | Có thể NULL | Chuyên môn giảng dạy |
| is_active | BOOLEAN | NOT NULL; mặc định TRUE | Trạng thái hoạt động |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

Ghi chú: Giáo viên chỉ là dữ liệu danh mục, không có tài khoản đăng nhập trong phạm vi đồ án.

### 4.5. Bảng classes – Lớp học

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh lớp |
| code | TEXT | NOT NULL; UNIQUE | Mã lớp học |
| course_id | UUID | FK → courses.id; NOT NULL | Khóa học của lớp |
| teacher_id | UUID | FK → teachers.id; có thể NULL khi chuẩn bị | Giáo viên phụ trách |
| start_date | DATE | NOT NULL | Ngày khai giảng |
| max_students | INTEGER | NOT NULL; CHECK > 0 | Sĩ số tối đa |
| schedule_text | TEXT | Có thể NULL | Mô tả lịch học |
| status | TEXT | NOT NULL; mặc định 'preparing'; CHECK IN ('preparing', 'enrolling', 'in_progress', 'completed', 'cancelled') | Trạng thái lớp |
| created_by | UUID | FK → profiles.id; có thể NULL | Tài khoản tạo lớp |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

Các trạng thái lớp gồm 5 giá trị kỹ thuật được ánh xạ với nghiệp vụ: `preparing` (Chuẩn bị), `enrolling` (Đang tuyển sinh), `in_progress` (Đang học), `completed` (Đã kết thúc), `cancelled` (Đã hủy). Lớp chỉ chuyển sang `enrolling` khi đã có giáo viên phụ trách (`teacher_id IS NOT NULL`). Trigger `enforce_class_status` kiểm soát quy tắc chuyển trạng thái hợp lệ theo GL-61 mục 2.5.1 và UC05 của GL-62, kiểm tra `teacher_id`, chặn hủy lớp `enrolling` đã có đăng ký và không cho hạ `max_students` nhỏ hơn sĩ số hiện có.

Ghi chú chung: Các tên bảng, cột và kiểu dữ liệu trong mục 4 đã được chuẩn hóa đồng nhất với `src/types/database.ts` và tệp migration SQL khởi tạo `supabase/migrations/20261217105500_initial_schema.sql`.

### 4.6. Bảng students – Học viên

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh học viên |
| student_code | TEXT | NOT NULL; UNIQUE | Mã học viên |
| full_name | TEXT | NOT NULL | Họ và tên học viên |
| date_of_birth | DATE | NOT NULL | Ngày sinh |
| phone | TEXT | Có thể NULL | Số điện thoại liên hệ |
| email | TEXT | Có thể NULL | Email |
| created_by | UUID | FK → profiles.id; có thể NULL | Tài khoản tạo hồ sơ học viên |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

Thông tin tuổi của học viên được xác định tại ngày đăng ký để kiểm tra yêu cầu người giám hộ theo BR08.

### 4.7. Bảng guardians – Phụ huynh hoặc người giám hộ

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh người giám hộ |
| student_id | UUID | FK → students.id; NOT NULL | Học viên tương ứng |
| full_name | TEXT | NOT NULL | Họ và tên người giám hộ |
| relationship | TEXT | NOT NULL | Quan hệ với học viên |
| phone | TEXT | NOT NULL | Số điện thoại liên hệ |
| email | TEXT | Có thể NULL | Email |
| is_active | BOOLEAN | NOT NULL; mặc định TRUE | Trạng thái hoạt động |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật |

Một học viên có thể có nhiều người giám hộ. Mỗi người giám hộ chỉ thuộc một học viên trong phạm vi đồ án. Học viên dưới 18 tuổi tại ngày đăng ký phải có ít nhất một người giám hộ đang hoạt động. Trigger cơ sở dữ liệu chặn việc ngừng kích hoạt hoặc xóa người giám hộ hoạt động duy nhất của học viên dưới 18 tuổi đã có đăng ký lớp (`LAST_GUARDIAN_REQUIRED`).

### 4.8. Bảng enrollments – Đăng ký lớp

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh lượt đăng ký |
| student_id | UUID | FK → students.id; NOT NULL | Học viên đăng ký |
| class_id | UUID | FK → classes.id; NOT NULL | Lớp được đăng ký |
| applied_fee | NUMERIC(14,0) | NOT NULL; CHECK >= 0 | Học phí áp dụng tại thời điểm đăng ký |
| discount_percent | NUMERIC(5,2) | NOT NULL; mặc định 0; CHECK từ 0 đến 50 | Mức giảm phần trăm |
| amount_due | NUMERIC(14,0) | NOT NULL; CHECK >= 0 | Số phải thu sau giảm |
| created_by | UUID | FK → profiles.id; NOT NULL | Tài khoản tư vấn lập đăng ký |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm đăng ký |

Ràng buộc nghiệp vụ:

- Một học viên không được đăng ký trùng cùng một lớp; cần ràng buộc UNIQUE(student_id, class_id).
- Học phí áp dụng (`applied_fee`) được sao chép từ học phí niêm yết (`courses.list_price`) tại thời điểm đăng ký.
- Số phải thu được tính theo công thức: `applied_fee × (1 − discount_percent / 100)`, làm tròn đến đồng (kiểm soát bởi ràng buộc CHECK tại DB).
- Việc tạo đăng ký được thực hiện thông qua hàm create_enrollment trong một giao dịch.

### 4.9. Bảng payments – Phiếu thu

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh phiếu thu |
| enrollment_id | UUID | FK → enrollments.id; NOT NULL | Lượt đăng ký được thu tiền |
| amount | NUMERIC(14,0) | NOT NULL; CHECK > 0 | Số tiền đã thu |
| method | TEXT | NOT NULL; CHECK IN ('cash', 'bank_transfer') | Phương thức thu tiền (`cash` hoặc `bank_transfer`) |
| paid_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm thu |
| note | TEXT | Có thể NULL | Ghi chú |
| created_by | UUID | FK → profiles.id; NOT NULL | Tài khoản thu ngân lập phiếu |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo bản ghi |

Ràng buộc nghiệp vụ:

- Mỗi phiếu thu thuộc đúng một lượt đăng ký.
- Số tiền thu phải lớn hơn 0.
- Tổng số tiền các phiếu thu của một lượt đăng ký không được vượt số phải thu.
- Phiếu thu đã lập không được sửa hoặc xóa (được bảo vệ bằng trigger `prevent_payment_mutation` tại cơ sở dữ liệu theo BR12).
- Việc lập phiếu thu được thực hiện thông qua hàm create_payment trong một giao dịch.
- Số còn nợ được tính từ số phải thu trừ tổng các phiếu thu, không nhập và sửa thủ công.

Ghi chú: Tên trường và kiểu dữ liệu trên đã được đối chiếu đồng nhất với `src/types/database.ts` và migration SQL khởi tạo.

### 4.10. Bảng chat_sessions – Phiên trò chuyện

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh phiên trò chuyện |
| expires_at | TIMESTAMPTZ | NOT NULL; mặc định now() + 30 ngày; CHECK > created_at | Thời điểm hết hạn lưu trữ 30 ngày |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm tạo bản ghi |

Phiên trò chuyện được tạo khi khách bắt đầu sử dụng chatbot. Dữ liệu phiên và tin nhắn phải được quản lý theo thời hạn lưu trữ tối đa 30 ngày theo BR18 thông qua mốc `expires_at`. Hệ thống phải có tác vụ tự động chạy định kỳ để xóa phiên đã quá hạn (`expires_at <= now()`); khi xóa phiên, các tin nhắn thuộc phiên phải được xóa theo thông qua `ON DELETE CASCADE`. Cách lập lịch tác vụ được xác định khi triển khai và cấu hình môi trường vận hành.

### 4.11. Bảng chat_messages – Tin nhắn trò chuyện

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | BIGINT | PK; GENERATED BY DEFAULT AS IDENTITY | Định danh tin nhắn |
| session_id | UUID | FK → chat_sessions.id; NOT NULL; ON DELETE CASCADE | Phiên trò chuyện chứa tin nhắn |
| sender | TEXT | NOT NULL; CHECK IN ('user', 'bot') | Người gửi: `user` hoặc `bot` |
| content | TEXT | NOT NULL | Nội dung tin nhắn |
| outcome | TEXT | Có thể NULL; CHECK IN ('answered', 'no_data', 'out_of_scope', 'refused', 'fallback_error') | Kết quả xử lý phản hồi chatbot |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm gửi tin nhắn |

Tin nhắn được liên kết với phiên trò chuyện. Hệ thống phải có cơ chế xóa dữ liệu phiên và tin nhắn khi vượt quá thời hạn lưu tối đa 30 ngày. Không sử dụng bảng này để lưu dữ liệu cá nhân không cần thiết.

### 4.12. Bảng consult_requests – Yêu cầu tư vấn

| Trường | Kiểu dữ liệu dự kiến | Ràng buộc | Mô tả |
|---|---|---|---|
| id | UUID | PK; mặc định gen_random_uuid() | Định danh yêu cầu tư vấn |
| full_name | TEXT | NOT NULL | Họ và tên người gửi yêu cầu |
| contact | TEXT | NOT NULL | Thông tin liên hệ (số điện thoại hoặc email) |
| content | TEXT | NOT NULL | Nội dung cần tư vấn |
| consent | BOOLEAN | NOT NULL; CHECK = TRUE | Xác nhận đồng ý để trung tâm liên hệ |
| status | TEXT | NOT NULL; mặc định 'new'; CHECK IN ('new', 'processing', 'done', 'closed') | Trạng thái yêu cầu |
| staff_note | TEXT | Có thể NULL | Ghi chú xử lý của nhân viên tư vấn |
| handled_by | UUID | FK → profiles.id; có thể NULL | Tài khoản nhân viên tư vấn xử lý |
| handled_at | TIMESTAMPTZ | Có thể NULL | Thời điểm xử lý gần nhất |
| created_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm khách gửi yêu cầu |
| updated_at | TIMESTAMPTZ | NOT NULL; mặc định now() | Thời điểm cập nhật gần nhất |

Trạng thái yêu cầu tư vấn gồm bốn giá trị nghiệp vụ, được ánh xạ sang giá trị kỹ thuật như sau: `new` (Mới), `processing` (Đang xử lý), `done` (Đã hoàn thành), `closed` (Đã đóng). Yêu cầu mới được tạo mặc định ở trạng thái `new`. Ràng buộc CHECK tại cơ sở dữ liệu chỉ chấp nhận bốn giá trị này. Chỉ nhân viên Tư vấn được cập nhật trạng thái và ghi chú (`staff_note`); Admin chỉ được xem theo ma trận phân quyền GL-61.

### 4.13. Tổng hợp mô hình dữ liệu

| Nhóm | Số bảng | Các bảng |
|---|---:|---|
| Tài khoản | 1 | profiles |
| Đào tạo | 4 | programs, courses, teachers, classes |
| Học viên và học phí | 4 | students, guardians, enrollments, payments |
| Chatbot và tư vấn | 3 | chat_sessions, chat_messages, consult_requests |
| **Tổng cộng** | **12** | **12 bảng dữ liệu chính** |

Ghi chú: Các trường dữ liệu trong mục này là thiết kế dự kiến, cần được rà soát với yêu cầu GL-61, GL-62 và cấu trúc mã nguồn trước khi triển khai migration. Thời hạn lưu trữ 30 ngày áp dụng cho nội dung trò chuyện theo BR18; cần xác định cách xử lý dữ liệu phiên tương ứng trong bước triển khai.


## 5. THIẾT KẾ PHÂN QUYỀN

### 5.1. Các vai trò trong hệ thống

Hệ thống xác định năm nhóm tác nhân theo GL-61, gồm bốn vai trò người dùng nội bộ và một nhóm khách truy cập bên ngoài.

| STT | Vai trò | Mã vai trò dự kiến | Chức năng chính |
|---:|---|---|---|
| 1 | Quản trị viên | admin | Quản lý tài khoản, vai trò và xem các dữ liệu được phép |
| 2 | Nhân viên học vụ | academic | Quản lý chương trình, khóa học, giáo viên và lớp học |
| 3 | Nhân viên tư vấn | advisor | Quản lý học viên, phụ huynh, đăng ký và xử lý yêu cầu tư vấn |
| 4 | Thu ngân | cashier | Lập phiếu thu và tra cứu công nợ |
| 5 | Khách truy cập | guest | Hỏi chatbot và gửi yêu cầu tư vấn, không cần đăng nhập |

Lưu ý: guest là tác nhân bên ngoài, không phải tài khoản nội bộ trong bảng profiles. Giáo viên là dữ liệu danh mục, không phải vai trò đăng nhập.

### 5.2. Ma trận phân quyền chức năng

Ký hiệu: Thực hiện = được tạo, sửa hoặc thao tác theo nghiệp vụ; Xem = chỉ xem dữ liệu được phép; Không = không có quyền.

| Chức năng | Admin | Học vụ | Tư vấn | Thu ngân | Khách |
|---|---|---|---|---|---|
| Quản lý tài khoản, vai trò | Thực hiện | Không | Không | Không | Không |
| Chương trình, khóa học | Xem | Thực hiện | Xem | Không | Không |
| Giáo viên, lớp học | Xem | Thực hiện | Xem | Không | Không |
| Học viên | Không | Xem | Thực hiện | Xem giới hạn (mã học viên, họ tên, điện thoại) | Không |
| Phụ huynh, người giám hộ | Không | Xem | Thực hiện | Không | Không |
| Đăng ký lớp | Không | Xem | Thực hiện | Xem | Không |
| Lập phiếu thu | Không | Không | Không | Thực hiện | Không |
| Xem công nợ | Không | Không | Xem | Thực hiện | Không |
| Hỏi chatbot | Không | Không | Không | Không | Thực hiện |
| Gửi yêu cầu tư vấn | Không | Không | Không | Không | Thực hiện |
| Xử lý yêu cầu tư vấn | Xem | Không | Thực hiện | Không | Không |

### 5.3. Nguyên tắc kiểm soát quyền

- Mỗi tài khoản nội bộ chỉ được gán một vai trò hợp lệ.
- Chỉ Admin được tạo tài khoản và gán vai trò.
- Việc kiểm tra quyền phải được thực hiện tại API và cơ sở dữ liệu thông qua chính sách RLS.
- Giao diện chỉ hiển thị chức năng phù hợp với vai trò, nhưng không thay thế kiểm tra quyền tại máy chủ và cơ sở dữ liệu.
- Khi người dùng gọi API trực tiếp mà không có quyền, hệ thống phải từ chối.
- Khách truy cập chỉ được sử dụng các chức năng công khai được quy định.
- Thu ngân chỉ được xem các thông tin học viên cần thiết gồm mã, họ tên và điện thoại; không được truy cập toàn bộ hồ sơ học viên hoặc thông tin phụ huynh/người giám hộ.
- Đối với thông tin phụ huynh/người giám hộ: Học vụ chỉ được xem; Tư vấn được xem, tạo và sửa; Admin, Thu ngân và Khách không được truy cập. Không cấp quyền xóa thông tin người giám hộ trong phạm vi chức năng này.
- Admin chỉ được xem yêu cầu tư vấn, không được cập nhật trạng thái hoặc ghi chú xử lý.

### 5.4. Định hướng triển khai phân quyền tại Supabase

Bảng profiles lưu vai trò của tài khoản nội bộ và liên kết với tài khoản xác thực Supabase Auth.

Các chính sách Row Level Security (RLS) được xây dựng theo từng bảng, bảo đảm người dùng chỉ được thực hiện thao tác phù hợp với vai trò.

Các thao tác nghiệp vụ quan trọng như đăng ký lớp và lập phiếu thu được kiểm tra quyền tại API và trong cơ chế thực thi cơ sở dữ liệu. Khi gọi RPC, máy chủ phải chuyển tiếp ngữ cảnh xác thực của người dùng để cơ sở dữ liệu xác định tài khoản bằng `auth.uid()` và kiểm tra vai trò trong `profiles`. Không nhận `created_by` từ trình duyệt; không để người dùng gọi trực tiếp RPC với quyền vượt quá vai trò được cấp. Nếu hàm sử dụng `SECURITY DEFINER`, phải giới hạn quyền EXECUTE và thực hiện kiểm tra vai trò bên trong hàm.

Đối với dữ liệu công khai, chatbot chỉ được truy vấn thông qua hai view public_courses và public_open_classes theo quy tắc BR14. Không cấp quyền đọc trực tiếp các bảng chứa dữ liệu nội bộ cho chatbot.

### 5.5. Đối chiếu yêu cầu

| Căn cứ | Nội dung cần đáp ứng |
|---|---|
| FR02 | Kiểm tra quyền tại API và cơ sở dữ liệu |
| FR03 | Chỉ Admin quản lý tài khoản và vai trò |
| BR01 | Mỗi tài khoản nội bộ có đúng một vai trò |
| BR02 | Chỉ người có quyền theo ma trận mới được thao tác dữ liệu |
| BR14, BR15 | Chatbot chỉ truy cập dữ liệu công khai, không cung cấp dữ liệu nội bộ |
| BR17 | Tư vấn xử lý yêu cầu; Admin chỉ xem |
| NFR01, NFR02, NFR03 | Bảo mật xác thực, phân quyền và bảo vệ dữ liệu |

Ghi chú: Mã vai trò đã được chuẩn hóa đồng nhất với `src/types/database.ts` (`admin`, `academic`, `advisor`, `cashier`) và tệp migration SQL khởi tạo.

## 6. THIẾT KẾ KIẾN TRÚC HỆ THỐNG

### 6.1. Mô hình kiến trúc tổng thể

Hệ thống Global Link được tổ chức theo kiến trúc ba lớp:

1. Lớp giao diện (Presentation Layer): cung cấp giao diện cho người dùng nội bộ và khách truy cập.
2. Lớp xử lý nghiệp vụ (Application Layer): tiếp nhận yêu cầu, xác thực, kiểm tra quyền và thực hiện các nghiệp vụ thông qua API và dịch vụ phía máy chủ.
3. Lớp dữ liệu (Data Layer): lưu trữ dữ liệu nghiệp vụ trên PostgreSQL của Supabase, sử dụng các cơ chế ràng buộc, giao dịch và Row Level Security.

### 6.2. Thành phần công nghệ

| Thành phần | Công nghệ dự kiến | Trách nhiệm |
|---|---|---|
| Giao diện | Next.js App Router, React, TypeScript | Hiển thị trang, biểu mẫu và dữ liệu |
| API và xử lý nghiệp vụ | Next.js Route Handlers, TypeScript | Tiếp nhận yêu cầu, xác thực và xử lý nghiệp vụ |
| Xác thực | Supabase Auth | Đăng nhập và quản lý phiên người dùng |
| Cơ sở dữ liệu | Supabase PostgreSQL | Lưu trữ dữ liệu và thực thi ràng buộc |
| Phân quyền dữ liệu | PostgreSQL Row Level Security | Kiểm soát truy cập ở cấp bản ghi |
| Chatbot AI | Gemini API | Sinh phản hồi tư vấn dựa trên dữ liệu được phép |
| Quản lý mã nguồn | GitHub | Quản lý phiên bản và phối hợp phát triển |
| Triển khai | Vercel | Triển khai ứng dụng web theo cấu hình dự án |

### 6.3. Luồng xử lý yêu cầu người dùng nội bộ

1. Người dùng truy cập giao diện và đăng nhập bằng tài khoản được cấp.
2. Supabase Auth xác thực thông tin và cấp phiên đăng nhập.
3. Giao diện gửi yêu cầu đến API của Next.js.
4. API kiểm tra phiên đăng nhập, vai trò và quyền thực hiện chức năng.
5. API truy vấn hoặc cập nhật dữ liệu tại Supabase PostgreSQL.
6. RLS và các ràng buộc cơ sở dữ liệu tiếp tục kiểm soát quyền và tính toàn vẹn dữ liệu.
7. API trả kết quả về giao diện để hiển thị cho người dùng.

### 6.4. Luồng xử lý chatbot

1. Khách truy cập gửi câu hỏi từ giao diện chatbot.
2. API phía máy chủ tiếp nhận câu hỏi và kiểm tra dữ liệu đầu vào.
3. API chỉ truy vấn thông tin công khai thông qua hai view public_courses và public_open_classes.
4. API gửi ngữ cảnh được phép cùng câu hỏi đến Gemini API.
5. Gemini tạo câu trả lời; API kiểm tra và trả kết quả về giao diện.
6. Phiên trò chuyện và tin nhắn được lưu theo chính sách thời hạn tối đa 30 ngày.

7. Hệ thống có cơ chế tự động định kỳ xóa các phiên trò chuyện đã vượt quá thời hạn lưu trữ 30 ngày. Khi xóa phiên, các tin nhắn thuộc phiên đó cũng phải được xóa đồng bộ, thông qua khóa ngoại `ON DELETE CASCADE` hoặc cơ chế xóa tương đương được kiểm soát tại máy chủ.

Chatbot không được truy cập trực tiếp các bảng profiles, students, guardians, enrollments, payments hoặc enrollment_balances. Chatbot không thực hiện đăng ký lớp, lập phiếu thu hoặc tự thay đổi dữ liệu nghiệp vụ.

### 6.5. Luồng xử lý đăng ký lớp

1. Nhân viên tư vấn chọn học viên và lớp học.
2. Giao diện gửi yêu cầu đăng ký đến API.
3. API xác thực người dùng và kiểm tra quyền tư vấn.
4. API gọi hàm create_enrollment tại cơ sở dữ liệu.
5. Hàm kiểm tra trạng thái lớp, khóa dòng lớp bằng SELECT ... FOR UPDATE, kiểm tra sĩ số, đăng ký trùng, người giám hộ và điều kiện học phí.
6. Nếu hợp lệ, hàm ghi nhận đăng ký và số phải thu trong cùng một giao dịch.
7. API trả kết quả về giao diện.

### 6.6. Luồng xử lý lập phiếu thu

1. Thu ngân chọn lượt đăng ký cần thu tiền.
2. Giao diện gửi số tiền và thông tin phiếu thu đến API.
3. API xác thực người dùng và kiểm tra quyền thu ngân.
4. API gọi hàm create_payment tại cơ sở dữ liệu.
5. Hàm khóa dòng đăng ký bằng SELECT ... FOR UPDATE, tính số đã thu và số còn nợ.
6. Nếu số tiền hợp lệ và không vượt số còn nợ, hàm ghi phiếu thu trong một giao dịch.
7. Nếu không hợp lệ, giao dịch bị từ chối và không ghi dữ liệu.
8. API trả kết quả về giao diện.

### 6.7. Nguyên tắc bảo mật kiến trúc

- Không đưa khóa bí mật Gemini API hoặc Supabase Service Role Key vào mã nguồn phía trình duyệt.
- Không cho phép trình duyệt tự xác định vai trò hoặc tự nâng quyền.
- Mọi API nội bộ phải kiểm tra xác thực và phân quyền.
- Bật RLS cho các bảng chứa dữ liệu nghiệp vụ và chỉ cấp quyền cần thiết.
- Không cấp quyền truy cập trực tiếp dữ liệu nội bộ cho chatbot.
- Các thao tác đăng ký và thu tiền phải thực hiện bằng giao dịch cơ sở dữ liệu để bảo đảm tính nhất quán.

### 6.8. Đối chiếu với hiện trạng repository

Repository hiện có cấu trúc Next.js, TypeScript, thư viện Supabase và Gemini. Tuy nhiên, việc có thư viện hoặc tệp API không đồng nghĩa chức năng đã hoàn thiện.

Tại thời điểm cập nhật, tệp `supabase/migrations/20261217105500_initial_schema.sql` đã triển khai 12 bảng dữ liệu chính, các ràng buộc toàn vẹn, trigger kiểm soát dữ liệu và chỉ mục khớp với `src/types/database.ts`. Các thành phần Views (`public_courses`, `public_open_classes`, `enrollment_balances`, `class_seats`, `cashier_students`), hàm RPC (`create_enrollment`, `create_payment`) và chính sách RLS sẽ được bổ sung ở các migration tiếp theo; một số trang nghiệp vụ và API vẫn đang ở dạng khung mẫu (scaffold).

Việc triển khai phải tiếp tục đối chiếu mã nguồn, biến môi trường, cấu hình Supabase và chính sách RLS thực tế.

## 7. THIẾT KẾ API VÀ CÁC THÀNH PHẦN XỬ LÝ DỮ LIỆU

### 7.1. Nguyên tắc thiết kế API

- API được triển khai tại lớp máy chủ Next.js Route Handlers.
- Các API nghiệp vụ nội bộ phải xác thực phiên đăng nhập và kiểm tra vai trò trước khi xử lý.
- Dữ liệu đầu vào phải được kiểm tra trước khi truy vấn hoặc cập nhật cơ sở dữ liệu.
- Không trả về các trường dữ liệu không cần thiết cho chức năng đang thực hiện.
- Lỗi nghiệp vụ phải được trả về theo cách rõ ràng, không để lộ thông tin bí mật hoặc chi tiết nội bộ của cơ sở dữ liệu.
- Các thao tác ghi dữ liệu liên quan đến nhiều bảng phải sử dụng giao dịch hoặc hàm RPC phù hợp.

### 7.2. Danh sách API dự kiến

| STT | Nhóm API | Phương thức | Chức năng | Vai trò được phép |
|---:|---|---|---|---|
| 1 | Auth | POST | Đăng nhập | Người dùng nội bộ |
| 2 | Auth | POST | Đăng xuất | Người dùng đã đăng nhập |
| 3 | Accounts | GET | Danh sách tài khoản | Admin |
| 4 | Accounts | POST/PATCH | Tạo tài khoản, gán vai trò và khóa/mở khóa tài khoản | Admin |
| 5 | Programs | GET/POST/PATCH | Tra cứu và quản lý chương trình | Học vụ được tạo/sửa; Admin, Tư vấn chỉ xem |
| 6 | Courses | GET/POST/PATCH | Tra cứu và quản lý khóa học | Học vụ được tạo/sửa; Admin, Tư vấn chỉ xem |
| 7 | Teachers | GET/POST/PATCH | Quản lý danh mục giáo viên | Học vụ được tạo/sửa; Admin, Tư vấn chỉ xem |
| 8 | Classes | GET/POST/PATCH | Tra cứu và quản lý lớp | Học vụ được tạo/sửa; Admin, Tư vấn chỉ xem |
| 9 | Students | GET/POST/PATCH | Quản lý hồ sơ học viên | Tư vấn được tạo/sửa; Học vụ chỉ xem; Thu ngân chỉ xem mã, họ tên, điện thoại |
| 10 | Guardians | GET/POST/PATCH | Quản lý người giám hộ | Tư vấn: xem, tạo, sửa; Học vụ: chỉ xem; Admin, Thu ngân và Khách: không truy cập |
| 11 | Enrollments | GET/POST | Tra cứu và đăng ký lớp | Tư vấn được tạo; Học vụ, Thu ngân chỉ xem theo ma trận |
| 12 | Payments | GET/POST | Tra cứu và lập phiếu thu | Thu ngân |
| 13 | Balances | GET | Tra cứu công nợ | Thu ngân, Tư vấn |
| 14 | Chat | POST | Gửi câu hỏi và nhận phản hồi chatbot | Khách |
| 15 | Consult Requests | POST | Gửi yêu cầu tư vấn | Khách |
| 16 | Consult Requests | GET | Tra cứu yêu cầu tư vấn | Tư vấn, Admin |
| 17 | Consult Requests | PATCH | Cập nhật trạng thái và ghi chú xử lý yêu cầu tư vấn | Tư vấn |

Đây là danh mục API logic dự kiến. Đường dẫn URL, cấu trúc JSON đầu vào/đầu ra và mã trạng thái HTTP sẽ được thống nhất khi triển khai từng chức năng.

Đối với nhóm API `Payments`, cả GET và POST chỉ cấp cho Thu ngân. Nhân viên Tư vấn được tra cứu công nợ thông qua API `Balances`, không được truy cập trực tiếp danh sách phiếu thu. Đối với nhóm API `Consult Requests`, quyền GET cấp cho Tư vấn và Admin; quyền PATCH chỉ cấp cho Tư vấn. Admin chỉ được xem, không được cập nhật trạng thái hoặc ghi chú xử lý.

### 7.3. View public_courses

Mục đích: cung cấp thông tin khóa học được phép công khai để chatbot trả lời câu hỏi tuyển sinh.

View chỉ cung cấp các trường thông tin cần thiết như định danh khóa học, tên khóa học, mô tả, trình độ, thời lượng và học phí công khai. Không đưa dữ liệu nội bộ hoặc dữ liệu cá nhân vào view.

### 7.4. View public_open_classes

Mục đích: cung cấp thông tin các lớp đang tuyển sinh được phép công khai.

View chỉ lấy các lớp có trạng thái Đang tuyển sinh và cung cấp thông tin cần thiết phục vụ tư vấn tuyển sinh, gồm: định danh lớp (`classes.id`), tên khóa học, ngày khai giảng, lịch học, sĩ số tối đa và số chỗ còn lại. Số chỗ còn lại được xác định bằng sĩ số tối đa trừ số lượt đăng ký hiện có của lớp.

View chỉ cung cấp thông tin tuyển sinh được phép công khai. Không cung cấp danh sách học viên, thông tin người giám hộ hoặc dữ liệu đăng ký nội bộ. Số chỗ còn lại chỉ là số liệu tổng hợp phục vụ tư vấn; không cung cấp danh tính hoặc thông tin của người đã đăng ký.

### 7.5. View enrollment_balances

Mục đích: tổng hợp công nợ theo từng lượt đăng ký để phục vụ nghiệp vụ nội bộ.

Các thông tin cần tổng hợp gồm:

- Mã lượt đăng ký.
- Học viên và lớp học tương ứng.
- Số phải thu.
- Tổng số tiền đã thu.
- Số tiền còn nợ.

Công thức: Số còn nợ = Số phải thu − Tổng số phiếu thu hợp lệ.

View này không phải dữ liệu công khai và phải áp dụng phân quyền tương ứng. Không cấp quyền truy cập cho chatbot.

### 7.6. Hàm RPC create_enrollment

Đầu vào dự kiến:

- `p_student_id`: định danh học viên.
- `p_class_id`: định danh lớp học.
- `p_discount_percent`: tỷ lệ giảm học phí.

Tài khoản thực hiện đăng ký không phải là tham số đầu vào do trình duyệt cung cấp. Hàm xác định tài khoản từ ngữ cảnh xác thực của người gọi thông qua `auth.uid()` và kiểm tra vai trò tương ứng trong `profiles`. Yêu cầu gọi RPC phải chuyển tiếp ngữ cảnh xác thực của người dùng; không sử dụng Service Role để bỏ qua việc xác định người dùng thực hiện nghiệp vụ. Giá trị tài khoản được xác định tại cơ sở dữ liệu được ghi vào `enrollments.created_by`.

Quy trình xử lý:

1. Xác định người dùng từ ngữ cảnh xác thực; kiểm tra tài khoản tồn tại, đang hoạt động và có vai trò Tư vấn.
2. Kiểm tra học viên và lớp học tồn tại.
3. Khóa dòng lớp bằng SELECT ... FOR UPDATE.
4. Kiểm tra lớp đang tuyển sinh và còn chỗ.
5. Kiểm tra học viên chưa đăng ký lớp này.
6. Kiểm tra người giám hộ nếu học viên dưới 18 tuổi.
7. Kiểm tra tỷ lệ giảm từ 0 đến 50 phần trăm.
8. Lấy học phí hiện hành của khóa học và lưu cố định vào lượt đăng ký.
9. Tính số phải thu sau giảm.
10. Ghi nhận đăng ký trong cùng một giao dịch.
11. Trả kết quả hoặc thông báo lỗi nghiệp vụ.

### 7.7. Hàm RPC create_payment

Đầu vào dự kiến:

- `p_enrollment_id`: định danh lượt đăng ký.
- `p_amount`: số tiền thu.
- `p_method`: phương thức thu (`cash` hoặc `bank_transfer`).
- `p_note`: ghi chú nếu có.

Tài khoản thu ngân thực hiện lập phiếu thu không phải là tham số đầu vào do trình duyệt cung cấp. Hàm xác định tài khoản từ ngữ cảnh xác thực của người gọi thông qua `auth.uid()` và kiểm tra vai trò tương ứng trong `profiles`. Yêu cầu gọi RPC phải chuyển tiếp ngữ cảnh xác thực của người dùng; không sử dụng Service Role để bỏ qua việc xác định người dùng thực hiện nghiệp vụ. Giá trị tài khoản được xác định tại cơ sở dữ liệu được ghi vào `payments.created_by`.

Quy trình xử lý:

1. Xác định người dùng từ ngữ cảnh xác thực; kiểm tra tài khoản tồn tại, đang hoạt động và có vai trò Thu ngân.
2. Kiểm tra lượt đăng ký tồn tại.
3. Khóa dòng đăng ký bằng SELECT ... FOR UPDATE.
4. Tính tổng số tiền đã thu và số còn nợ.
5. Kiểm tra số tiền thu lớn hơn 0 và không vượt số còn nợ.
6. Ghi phiếu thu trong cùng một giao dịch.
7. Không cung cấp thao tác sửa hoặc xóa phiếu thu đã lập.
8. Trả kết quả hoặc thông báo lỗi nghiệp vụ.

### 7.8. Kiểm soát lỗi và tính toàn vẹn

- Nếu dữ liệu đầu vào không hợp lệ, API từ chối yêu cầu và thông báo lỗi phù hợp.
- Nếu người dùng không có quyền, API trả về lỗi từ chối truy cập.
- Nếu không tìm thấy dữ liệu, API trả về thông báo không tìm thấy bản ghi.
- Nếu vi phạm điều kiện đăng ký hoặc thu tiền, giao dịch không được ghi nhận.
- Nếu xảy ra lỗi trong giao dịch, toàn bộ thay đổi phải được hoàn tác.
- Không trả khóa bí mật, thông tin xác thực hoặc dữ liệu nhạy cảm trong nội dung lỗi.

Lưu ý: Danh mục API, tham số và quy trình trên là thiết kế logic. Tên đường dẫn, cấu trúc tham số RPC và chính sách quyền cụ thể phải được chốt khi đối chiếu với mã nguồn và schema Supabase thực tế.

## 8. TIÊU CHÍ KIỂM THỬ THIẾT KẾ

### 8.1. Kiểm thử mô hình dữ liệu

| Mã | Nội dung kiểm tra | Kết quả mong đợi |
|---|---|---|
| DT01 | Tạo khóa học thuộc chương trình hợp lệ | Lưu được khóa học và liên kết đúng chương trình |
| DT02 | Tạo lớp thuộc khóa học không tồn tại | Bị từ chối do vi phạm khóa ngoại |
| DT03 | Tạo đăng ký với học viên và lớp hợp lệ | Lưu được đăng ký và số phải thu |
| DT04 | Tạo đăng ký trùng học viên, lớp | Bị từ chối |
| DT05 | Tạo phiếu thu cho đăng ký không tồn tại | Bị từ chối |
| DT06 | Truy vấn công nợ | Số còn nợ bằng số phải thu trừ tổng phiếu thu |

### 8.2. Kiểm thử nghiệp vụ đăng ký lớp

| Mã | Tình huống | Kết quả mong đợi |
|---|---|---|
| EN01 | Đăng ký lớp đang tuyển sinh và còn chỗ | Đăng ký thành công nếu các điều kiện khác hợp lệ |
| EN02 | Đăng ký lớp không ở trạng thái tuyển sinh | Bị từ chối |
| EN03 | Đăng ký khi lớp đã đủ sĩ số | Bị từ chối |
| EN04 | Học viên đăng ký trùng lớp | Bị từ chối |
| EN05 | Học viên dưới 18 tuổi không có người giám hộ | Bị từ chối |
| EN06 | Tỷ lệ giảm vượt giới hạn 50% | Bị từ chối |
| EN07 | Hai yêu cầu đăng ký đồng thời khi lớp chỉ còn một chỗ | Chỉ một yêu cầu được ghi nhận thành công |

### 8.3. Kiểm thử nghiệp vụ thu học phí

| Mã | Tình huống | Kết quả mong đợi |
|---|---|---|
| PM01 | Thu số tiền lớn hơn 0 và không vượt số còn nợ | Lập phiếu thu thành công |
| PM02 | Thu số tiền bằng 0 hoặc âm | Bị từ chối |
| PM03 | Thu vượt số còn nợ | Bị từ chối |
| PM04 | Hai yêu cầu thu tiền đồng thời cho cùng đăng ký | Tổng số tiền thu không vượt số phải thu |
| PM05 | Người dùng không có quyền thu ngân | Bị từ chối |
| PM06 | Thử sửa hoặc xóa phiếu thu đã lập | Không được phép |
| PM07 | Hai yêu cầu lập phiếu thu đồng thời cho cùng đăng ký khi số còn nợ chỉ đủ cho một yêu cầu | Chỉ ghi nhận khoản thu hợp lệ; tổng số tiền đã thu không vượt số phải thu |

### 8.4. Kiểm thử phân quyền và chatbot

| Mã | Tình huống | Kết quả mong đợi |
|---|---|---|
| AU01 | Người chưa đăng nhập truy cập API nội bộ | Bị từ chối |
| AU02 | Người dùng thực hiện chức năng ngoài vai trò | Bị từ chối |
| AU03 | Người dùng tự thay đổi vai trò từ phía trình duyệt | Không làm thay đổi quyền thực tế |
| AU04 | Tư vấn gọi API Payments để truy cập danh sách phiếu thu | Bị từ chối |
| AU05 | Tư vấn gọi API Balances để tra cứu công nợ | Được phép xem trong phạm vi dữ liệu được phân quyền |
| AU06 | Admin gọi API PATCH để cập nhật yêu cầu tư vấn | Bị từ chối |
| AU07 | Tài khoản không có vai trò Tư vấn gọi RPC create_enrollment | Bị từ chối |
| AU08 | Tài khoản không có vai trò Thu ngân gọi RPC create_payment | Bị từ chối |
| AU09 | Tài khoản Học vụ đọc danh sách người giám hộ (Guardians) | Được phép xem |
| AU10 | Tài khoản Học vụ tạo hoặc sửa thông tin người giám hộ (Guardians) | Bị từ chối |
| CB01 | Chatbot truy vấn khóa học công khai | Chỉ nhận dữ liệu từ view được cho phép |
| CB02 | Chatbot truy cập bảng học viên hoặc phiếu thu | Không được phép |
| CB03 | Nội dung trò chuyện vượt thời hạn lưu 30 ngày | Được xử lý xóa theo chính sách lưu trữ |

### 8.5. Nguyên tắc nghiệm thu thiết kế

Thiết kế được xem là đáp ứng khi:

- Đủ 12 bảng dữ liệu chính theo phạm vi đề cương.
- Các quan hệ, khóa chính, khóa ngoại và ràng buộc được xác định.
- Ma trận phân quyền đáp ứng yêu cầu SRS.
- Kiến trúc thể hiện rõ giao diện, API, cơ sở dữ liệu và dịch vụ AI.
- Hai nghiệp vụ đăng ký lớp và lập phiếu thu có cơ chế kiểm soát giao dịch đồng thời.
- Các view công khai không làm lộ dữ liệu nội bộ.
- Có tiêu chí kiểm thử tương ứng với các quy tắc nghiệp vụ trọng yếu.

Các trường hợp kiểm thử trên là tiêu chí thiết kế bổ sung để phục vụ triển khai và kiểm thử; cần ánh xạ với danh sách test case TC01–TC27 của đề cương trước khi chốt.

