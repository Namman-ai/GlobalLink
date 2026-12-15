# Chương 2. Phân tích yêu cầu

Đồ án nhóm môn Kỹ thuật phần mềm, HUTECH · Hệ thống quản lý trung tâm tiếng Anh Global Link tích hợp chatbot AI tư vấn học viên

## 2.1. Mô tả nghiệp vụ và nhu cầu tin học hóa

### 2.1.1. Mô hình nghiệp vụ giả định

Global Link là trung tâm tiếng Anh giả định, được nhóm xây dựng để phục vụ đồ án. Hoạt động của trung tâm xoay quanh một chuỗi nghiệp vụ liên tiếp:

1. Trung tâm xây dựng chương trình và khóa học, mỗi khóa có học phí niêm yết, rồi mở lớp với giáo viên phụ trách, ngày khai giảng và sĩ số tối đa.
2. Học viên tiềm năng và phụ huynh hỏi thông tin về chương trình, học phí, lịch khai giảng và quy trình đăng ký.
3. Nhân viên tư vấn tạo hồ sơ học viên (kèm hồ sơ phụ huynh nếu học viên dưới 18 tuổi) và đăng ký học viên vào lớp đang tuyển sinh.
4. Thu ngân lập phiếu thu cho từng lượt đăng ký và theo dõi công nợ.
5. Quản trị viên cấp tài khoản và phân vai trò cho nhân viên nội bộ.

Trung tâm có bốn nhóm người dùng nội bộ (quản trị viên, nhân viên học vụ, nhân viên tư vấn, thu ngân) và một nhóm người dùng bên ngoài là khách truy cập.

### 2.1.2. Khó khăn của cách làm hiện tại

Theo mô hình giả định, thông tin của trung tâm đang nằm rải rác trong sổ sách và nhiều tệp riêng lẻ. Cách làm này gây ra các khó khăn sau:

- Tra cứu thông tin khóa học, lớp, học viên mất thời gian vì không có nguồn dữ liệu tập trung.
- Việc theo dõi sĩ số lớp dễ sai sót, có thể nhận vượt số chỗ hoặc đăng ký trùng.
- Đối soát công nợ thủ công dễ nhầm lẫn giữa số phải thu, số đã thu và số còn nợ.
- Việc phân quyền không rõ ràng nên ai cũng có thể xem hoặc sửa dữ liệu không thuộc phần việc của mình.
- Học viên tiềm năng và phụ huynh hay hỏi những câu lặp lại (chương trình, học phí, lịch khai giảng, cách đăng ký), trong khi nhân viên tư vấn chỉ phản hồi được trong giờ làm việc.

### 2.1.3. Nhu cầu tin học hóa và mục tiêu của hệ thống

Từ các khó khăn trên, trung tâm cần một ứng dụng web tập trung hóa các nghiệp vụ quản lý cốt lõi, có phân quyền theo vai trò, và có chatbot AI giải đáp thông tin tuyển sinh dựa trên dữ liệu được phép công khai. Các mục tiêu cụ thể của hệ thống được nêu trong bảng sau.

| Mã | Mục tiêu cụ thể |
| :--- | :--- |
| MT01 | Xây dựng đăng nhập, quản lý tài khoản và phân quyền theo vai trò |
| MT02 | Quản lý chương trình, khóa học, giáo viên và lớp học ở mức cơ bản |
| MT03 | Quản lý hồ sơ học viên, phụ huynh và nghiệp vụ đăng ký lớp |
| MT04 | Lập phiếu thu, theo dõi khoản phải thu và số còn nợ |
| MT05 | Tích hợp chatbot AI tư vấn từ dữ liệu công khai, có cơ chế từ chối hoặc chuyển tiếp khi thiếu thông tin |
| MT06 | Áp dụng quy trình có quản lý công việc, quản lý mã nguồn, rà soát mã và kiểm thử |
| MT07 | Hoàn thiện báo cáo và tài liệu kỹ thuật đối chiếu được với sản phẩm |

### 2.1.4. Phạm vi hệ thống

**Trong phạm vi.** Hệ thống gồm năm nhóm chức năng:

| Nhóm | Nội dung chính |
| :--- | :--- |
| Tài khoản và phân quyền | Đăng nhập, đăng xuất, quản lý tài khoản và vai trò, phân quyền theo ma trận ở mục 2.2.2 |
| Đào tạo | Quản lý chương trình và khóa học (tên, mô tả, trình độ, thời lượng, học phí niêm yết, trạng thái hoạt động); giáo viên cơ bản; mở và cập nhật lớp (khóa học, giáo viên, ngày khai giảng, sĩ số tối đa, lịch học dạng mô tả, trạng thái) |
| Học viên và đăng ký | Hồ sơ học viên, phụ huynh; đăng ký lớp có kiểm tra điều kiện; ghi nhận học phí áp dụng và mức giảm |
| Học phí | Lập phiếu thu, theo dõi số phải thu, đã thu và còn nợ |
| Chatbot và tư vấn | Chatbot trả lời từ dữ liệu công khai; tiếp nhận và xử lý yêu cầu tư vấn |

**Ngoài phạm vi.** Các nội dung sau chỉ nêu trong phần hướng phát triển, không nằm trong cam kết sản phẩm:

- Xếp phòng học, quản lý lịch từng buổi, điểm danh, nhập điểm, cấp chứng nhận.
- Quản lý giáo trình, hợp đồng, lương và hồ sơ nhân sự giáo viên.
- Khuyến mãi phức tạp, hủy đăng ký, hoàn phí, chuyển lớp, bảo lưu.
- Một phiếu thu phân bổ cho nhiều khoản phải thu; điều chỉnh hoặc hủy phiếu thu.
- Dùng chung một hồ sơ phụ huynh cho nhiều học viên (anh chị em).
- Thanh toán trực tuyến, ứng dụng di động, cổng học tập cho học viên.
- Chatbot tự động đăng ký lớp, thu tiền hoặc thay thế nhân viên tư vấn.
- Phân tích dữ liệu nâng cao, dự báo tuyển sinh, gợi ý khóa học cá nhân hóa.

**Thứ tự ưu tiên.**

| Mức | Nội dung | Tiêu chí |
| :--- | :--- | :--- |
| P0 – Bắt buộc | Đăng nhập, phân quyền, khóa học, giáo viên, lớp, học viên, đăng ký, phiếu thu, công nợ, chatbot hỏi đáp, gửi yêu cầu tư vấn | Luồng nghiệp vụ hoạt động và được kiểm thử |
| P1 – Quan trọng | Quản lý tài khoản qua giao diện, xử lý yêu cầu tư vấn | Có phiên bản tối thiểu; tài khoản mẫu có thể tạo bằng script nếu thiếu thời gian |
| P2 – Mở rộng | Gợi ý khóa học, thống kê, lịch học chi tiết | Chỉ làm khi P0 và P1 đã ổn định |

Chatbot là điểm nhấn của đề tài nên được xếp vào P0. Khi tiến độ có rủi ro, nhóm giảm P2 trước và không cắt kiểm thử, bảo mật, tài liệu.

## 2.2. Tác nhân và phân quyền

### 2.2.1. Các tác nhân

| Tác nhân | Nhiệm vụ chính |
| :--- | :--- |
| Quản trị viên (Admin) | Quản lý tài khoản, vai trò và quyền truy cập |
| Nhân viên học vụ | Quản lý chương trình, khóa học, giáo viên và lớp học |
| Nhân viên tư vấn | Quản lý hồ sơ học viên, phụ huynh, đăng ký lớp và xử lý yêu cầu tư vấn |
| Thu ngân | Lập phiếu thu, tra cứu khoản phải thu và công nợ |
| Khách truy cập | Hỏi chatbot về thông tin tuyển sinh và gửi yêu cầu tư vấn, không cần đăng nhập |

Nguyên tắc:

- Mỗi tài khoản nội bộ có đúng một vai trò, lưu trong hồ sơ người dùng.
- Tài khoản do Admin cấp, không cho phép tự đăng ký công khai.
- Giáo viên chỉ là dữ liệu danh mục, không đăng nhập hệ thống trong phạm vi đồ án.

### 2.2.2. Ma trận quyền

Ký hiệu: ✓ là được thao tác (tạo, sửa, xem); Xem là chỉ xem dữ liệu cần thiết; — là không có quyền.

| Chức năng | Admin | Học vụ | Tư vấn | Thu ngân | Khách |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Quản lý tài khoản, vai trò | ✓ | — | — | — | — |
| Chương trình, khóa học | Xem | ✓ | Xem | — | — |
| Giáo viên, lớp học | Xem | ✓ | Xem | — | — |
| Học viên, phụ huynh | — | Xem | ✓ | Xem (mã, họ tên, điện thoại) | — |
| Đăng ký lớp | — | Xem | ✓ | Xem | — |
| Lập phiếu thu | — | — | — | ✓ | — |
| Xem công nợ | — | — | Xem | ✓ | — |
| Hỏi chatbot | — | — | — | — | ✓ |
| Gửi yêu cầu tư vấn | — | — | — | — | ✓ |
| Xử lý yêu cầu tư vấn | Xem | — | ✓ | — | — |

Ma trận này được thể hiện đồng nhất trong API, chính sách RLS của cơ sở dữ liệu và các ca kiểm thử.

## 2.3. Yêu cầu chức năng

### 2.3.1. Danh sách yêu cầu chức năng

| Mã | Tên | Mô tả ngắn | Ưu tiên | Use Case |
| :--- | :--- | :--- | :---: | :--- |
| FR01 | Đăng nhập, đăng xuất | Người dùng nội bộ đăng nhập bằng tài khoản được cấp; hệ thống xác định vai trò và xử lý phiên | P0 | UC01 |
| FR02 | Phân quyền | Hệ thống kiểm tra vai trò ở API và cơ sở dữ liệu trước khi cho thao tác | P0 | UC01 |
| FR03 | Quản lý tài khoản | Admin tạo tài khoản, gán vai trò, khóa tài khoản | P1 | UC02 |
| FR04 | Quản lý chương trình, khóa học | Thêm, sửa, tìm kiếm, ngừng hoạt động khóa học | P0 | UC03 |
| FR05 | Quản lý giáo viên | Thêm, sửa, tìm kiếm thông tin giáo viên cơ bản | P0 | UC04 |
| FR06 | Quản lý lớp học | Mở lớp, gán giáo viên, theo dõi sĩ số và chuyển trạng thái đúng quy tắc | P0 | UC05 |
| FR07 | Quản lý học viên, phụ huynh | Tạo và cập nhật hồ sơ; kiểm tra phụ huynh với học viên dưới 18 tuổi | P0 | UC06 |
| FR08 | Đăng ký lớp | Kiểm tra điều kiện, ghi nhận học phí áp dụng, mức giảm và số phải thu | P0 | UC07 |
| FR09 | Lập phiếu thu | Thu ngân lập phiếu thu cho một đăng ký, kiểm tra số tiền hợp lệ | P0 | UC08 |
| FR10 | Tra cứu công nợ | Xem số phải thu, đã thu, còn nợ theo học viên và đăng ký | P0 | UC09 |
| FR11 | Chatbot tuyển sinh | Khách hỏi và nhận câu trả lời từ dữ liệu công khai | P0 | UC10 |
| FR12 | Gửi yêu cầu tư vấn | Khách để lại họ tên, liên hệ và nội dung cần tư vấn | P0 | UC11 |
| FR13 | Xử lý yêu cầu tư vấn | Nhân viên xem, cập nhật trạng thái (Mới, Đang xử lý, Đã hoàn thành, Đã đóng) và ghi chú | P1 | UC12 |

### 2.3.2. Tiêu chí chấp nhận

Mỗi yêu cầu chức năng có tiêu chí chấp nhận riêng. Tiêu chí của các yêu cầu trọng tâm (FR08, FR09, FR11, FR12) lấy từ quy tắc nghiệp vụ ở mục 2.5 và các ca kiểm thử TC08 đến TC27. Tiêu chí của các yêu cầu còn lại được cụ thể hóa thêm trong đặc tả Use Case ở Chương 3.

**FR01 – Đăng nhập, đăng xuất** (BR01; NFR01)

- Người dùng nhập đúng thông tin tài khoản được cấp thì vào được hệ thống và thấy chức năng đúng vai trò.
- Nhập sai thông tin thì bị từ chối, kèm thông báo lỗi dễ hiểu.
- Đăng xuất thì kết thúc phiên; không còn truy cập được trang nội bộ nếu chưa đăng nhập lại.
- Hệ thống không có chức năng tự đăng ký công khai.

**FR02 – Phân quyền** (BR02; NFR02)

- Thao tác nằm ngoài quyền của vai trò, theo ma trận mục 2.2.2, bị từ chối ở cả API và cơ sở dữ liệu.
- Việc từ chối vẫn xảy ra khi người dùng gọi API trực tiếp, không chỉ khi giao diện ẩn nút.

**FR03 – Quản lý tài khoản** (BR01)

- Chỉ Admin tạo được tài khoản, và mỗi tài khoản được gán đúng một vai trò hợp lệ.
- Tài khoản bị khóa không đăng nhập được.
- Các vai trò khác Admin không truy cập được chức năng này.

**FR04 – Quản lý chương trình, khóa học** (BR03)

- Học vụ thêm, sửa, tìm kiếm được khóa học; mỗi khóa học thuộc một chương trình.
- Khóa học đã có đăng ký không bị xóa vật lý mà chuyển sang ngừng hoạt động.

**FR05 – Quản lý giáo viên**

- Học vụ thêm, sửa, tìm kiếm được thông tin giáo viên cơ bản.
- Giáo viên chỉ là dữ liệu danh mục, không có tài khoản đăng nhập.

**FR06 – Quản lý lớp học** (BR04 đến BR06; mục 2.5.1)

- Học vụ mở được lớp thuộc một khóa học, với ngày khai giảng và sĩ số tối đa.
- Lớp chỉ chuyển sang "Đang tuyển sinh" khi đã có giáo viên phụ trách.
- Chỉ cho phép chuyển trạng thái đúng bảng ở mục 2.5.1; chuyển trạng thái không hợp lệ bị từ chối.
- Màn hình lớp hiển thị đúng sĩ số hiện tại so với sĩ số tối đa.

**FR07 – Quản lý học viên, phụ huynh** (BR08)

- Nhân viên tư vấn tạo và cập nhật được hồ sơ học viên và phụ huynh.
- Hồ sơ học viên dưới 18 tuổi không hoàn tất nếu chưa có ít nhất một phụ huynh hoặc người giám hộ.
- Học vụ chỉ xem được hồ sơ; Thu ngân chỉ xem mã, họ tên, điện thoại.

**FR08 – Đăng ký lớp** (BR05 đến BR10; TC08 đến TC15)

- Đăng ký thành công khi lớp "Đang tuyển sinh" và còn chỗ; khoản phải thu được tạo đúng công thức ở mục 2.5.2.
- Từ chối đăng ký trùng lớp.
- Từ chối lớp không ở trạng thái "Đang tuyển sinh", gồm lớp đã kết thúc và lớp đã hủy.
- Từ chối khi vượt sĩ số tối đa, kể cả khi hai yêu cầu gửi đồng thời.
- Từ chối khi học viên dưới 18 tuổi chưa có người giám hộ.

**FR09 – Lập phiếu thu** (BR11 đến BR13; TC16 đến TC18)

- Ghi nhận phiếu thu hợp lệ và cập nhật số còn nợ đúng sau mỗi lần thu.
- Từ chối số tiền nhỏ hơn hoặc bằng 0 và số tiền vượt số còn nợ.
- Không để lại dữ liệu dở dang khi thao tác ghi thất bại.

**FR10 – Tra cứu công nợ** (BR09, BR11; TC16, TC17)

- Hiển thị đúng số phải thu, số đã thu và số còn nợ theo từng đăng ký và theo học viên, đúng công thức ở mục 2.5.2.
- Số còn nợ được cập nhật ngay sau mỗi phiếu thu.
- Chỉ Thu ngân và nhân viên tư vấn xem được công nợ.

**FR11 – Chatbot tuyển sinh** (BR14 đến BR16, BR18; TC19 đến TC23, TC27)

- Câu trả lời về học phí, lịch khai giảng và lớp đang tuyển sinh khớp dữ liệu nguồn.
- Khi thiếu dữ liệu, chatbot nêu rõ chưa có thông tin xác nhận và gợi ý gửi yêu cầu tư vấn.
- Chatbot từ chối cung cấp dữ liệu cá nhân và không làm theo yêu cầu vượt quyền.
- Khi dịch vụ AI lỗi hoặc hết hạn mức, hệ thống hiển thị thông báo dự phòng.

**FR12 – Gửi yêu cầu tư vấn** (BR17, BR18; TC24)

- Yêu cầu hợp lệ được tạo ở trạng thái "Mới" kèm xác nhận đồng ý liên hệ lại; dữ liệu không hợp lệ bị từ chối.

**FR13 – Xử lý yêu cầu tư vấn** (BR17; TC25, TC26)

- Nhân viên tư vấn xem được danh sách yêu cầu và cập nhật trạng thái theo bốn mức: Mới, Đang xử lý, Đã hoàn thành, Đã đóng; có thể ghi chú xử lý.
- Admin chỉ xem, không cập nhật.
- Các vai trò khác không truy cập được chức năng này.

## 2.4. Yêu cầu phi chức năng

| Mã | Nhóm | Yêu cầu và cách đánh giá |
| :--- | :--- | :--- |
| NFR01 | Bảo mật xác thực | Dùng Supabase Auth, mật khẩu không lưu dạng văn bản thuần, tắt đăng ký công khai |
| NFR02 | Phân quyền | API và cơ sở dữ liệu cùng kiểm tra quyền, không chỉ ẩn nút trên giao diện; kiểm thử bằng từng vai trò |
| NFR03 | Bảo vệ dữ liệu | Mỗi vai trò chỉ truy cập dữ liệu cá nhân cần thiết; không lưu dữ liệu cá nhân thừa |
| NFR04 | Toàn vẹn dữ liệu | Đăng ký và thu tiền dùng giao dịch và ràng buộc cơ sở dữ liệu |
| NFR05 | Hiệu năng | Mục tiêu màn hình danh sách phản hồi dưới 3 giây với bộ dữ liệu mẫu; ghi lại môi trường đo và kết quả thực tế |
| NFR06 | Khả dụng | Thông báo dễ hiểu khi API, cơ sở dữ liệu hoặc dịch vụ AI gặp lỗi |
| NFR07 | Dễ sử dụng | Biểu mẫu có nhãn rõ, kiểm tra dữ liệu đầu vào, thông báo lỗi cụ thể |
| NFR08 | Bảo trì | Mã nguồn chia theo giao diện, nghiệp vụ, truy cập dữ liệu; có README và `.env.example` |
| NFR09 | Tương thích | Chạy trên trình duyệt máy tính phổ biến, bố cục thích ứng màn hình nhỏ |
| NFR10 | An toàn AI | Khóa API chỉ ở phía máy chủ; chatbot không có quyền truy cập tùy ý vào dữ liệu nội bộ |

Các ngưỡng ở trên là mục tiêu kiểm thử. Báo cáo phân biệt rõ mục tiêu, môi trường đo và kết quả thực tế; kết quả thực tế của NFR05 được ghi ở Chương 5 sau khi đo.

## 2.5. Quy tắc nghiệp vụ

| Mã | Quy tắc |
| :--- | :--- |
| BR01 | Mỗi tài khoản nội bộ có đúng một vai trò hợp lệ; chỉ Admin tạo tài khoản |
| BR02 | Chỉ người có quyền theo ma trận mới được tạo, sửa hoặc ngừng hoạt động dữ liệu nghiệp vụ |
| BR03 | Mỗi khóa học thuộc một chương trình; khóa học đã có đăng ký không bị xóa vật lý mà chuyển sang ngừng hoạt động |
| BR04 | Mỗi lớp thuộc một khóa học và phải có giáo viên phụ trách trước khi chuyển sang "Đang tuyển sinh" |
| BR05 | Lớp chỉ nhận đăng ký khi ở trạng thái "Đang tuyển sinh" |
| BR06 | Số đăng ký không được vượt sĩ số tối đa của lớp |
| BR07 | Một học viên không được đăng ký trùng một lớp |
| BR08 | Học viên dưới 18 tuổi (tính tại ngày đăng ký) phải có ít nhất một phụ huynh hoặc người giám hộ |
| BR09 | Học phí áp dụng được lưu cố định tại thời điểm đăng ký; đổi học phí khóa học không làm thay đổi khoản phải thu cũ |
| BR10 | Mức giảm tính theo phần trăm từ 0 đến 50, mặc định 0; chỉ nhân viên tư vấn được nhập khi đăng ký |
| BR11 | Mỗi phiếu thu thuộc đúng một lượt đăng ký; số tiền lớn hơn 0 và tổng đã thu không vượt số phải thu |
| BR12 | Phiếu thu đã lập không được sửa hoặc xóa; việc điều chỉnh nằm ngoài phạm vi và được nêu trong phần hạn chế |
| BR13 | Ghi nhận đăng ký và ghi phiếu thu phải nằm trong một giao dịch; nếu lỗi thì không để lại dữ liệu dở dang |
| BR14 | Chatbot chỉ truy vấn dữ liệu công khai qua các view do máy chủ cho phép |
| BR15 | Chatbot không cung cấp dữ liệu cá nhân hoặc dữ liệu nội bộ và không thực hiện đăng ký, thanh toán thay người dùng |
| BR16 | Khi không có dữ liệu phù hợp, chatbot nói rõ chưa có thông tin xác nhận và gợi ý gửi yêu cầu tư vấn, không tự suy đoán |
| BR17 | Yêu cầu tư vấn mới có trạng thái "Mới"; chỉ nhân viên tư vấn xử lý, Admin chỉ xem |
| BR18 | Khách được thông báo trước khi trò chuyện rằng nội dung được lưu; nội dung chat lưu tối đa 30 ngày; biểu mẫu tư vấn có xác nhận đồng ý để trung tâm liên hệ lại |

### 2.5.1. Trạng thái lớp học

| Trạng thái | Ý nghĩa | Chuyển được sang |
| :--- | :--- | :--- |
| Chuẩn bị | Lớp đã tạo, chưa mở đăng ký | Đang tuyển sinh, Đã hủy |
| Đang tuyển sinh | Nhận đăng ký nếu còn chỗ | Đang học, Đã hủy (chỉ khi chưa có đăng ký) |
| Đang học | Không nhận đăng ký mới | Đã kết thúc |
| Đã kết thúc | Lớp hoàn thành | — |
| Đã hủy | Lớp không tổ chức | — |

### 2.5.2. Học phí và công nợ

Số phải thu của một đăng ký được tính một lần tại thời điểm đăng ký, làm tròn đến đồng:

`Số phải thu = Học phí áp dụng × (1 − Mức giảm / 100)`

- Học phí áp dụng được sao chép từ học phí niêm yết của khóa học tại thời điểm đăng ký.
- Mức giảm là phần trăm từ 0 đến 50, mặc định 0.

Tại thời điểm xem công nợ:

`Số còn phải thanh toán = Số phải thu − Tổng các phiếu thu của đăng ký đó`

Ví dụ: học phí 6.000.000 đồng, mức giảm 10% thì số phải thu là 5.400.000 đồng; đã thu 2.000.000 đồng thì còn 3.400.000 đồng.

## 2.6. Use Case tổng quát

Hệ thống có 12 Use Case. Bốn Use Case có mức đặc tả đầy đủ vì là luồng nghiệp vụ và chatbot trọng tâm; các Use Case còn lại được đặc tả rút gọn. Use Case Diagram toàn hệ thống (5 tác nhân), đặc tả chi tiết, Activity Diagram và Sequence Diagram được trình bày ở Chương 3.

| Mã | Use Case | Tác nhân | Yêu cầu liên quan | Mức đặc tả |
| :--- | :--- | :--- | :--- | :--- |
| UC01 | Đăng nhập và phân quyền | Tất cả người dùng nội bộ | FR01, FR02 | Rút gọn |
| UC02 | Quản lý tài khoản và vai trò | Admin | FR03 | Rút gọn |
| UC03 | Quản lý chương trình, khóa học | Học vụ | FR04 | Rút gọn |
| UC04 | Quản lý giáo viên | Học vụ | FR05 | Rút gọn |
| UC05 | Mở và cập nhật lớp học | Học vụ | FR06 | Đầy đủ |
| UC06 | Quản lý hồ sơ học viên, phụ huynh | Tư vấn | FR07 | Rút gọn |
| UC07 | Đăng ký lớp | Tư vấn | FR08 | Đầy đủ |
| UC08 | Lập phiếu thu | Thu ngân | FR09 | Đầy đủ |
| UC09 | Tra cứu công nợ | Thu ngân, Tư vấn | FR10 | Rút gọn |
| UC10 | Chatbot tư vấn thông tin tuyển sinh | Khách | FR11 | Đầy đủ |
| UC11 | Gửi yêu cầu tư vấn | Khách | FR12 | Rút gọn |
| UC12 | Xử lý yêu cầu tư vấn | Tư vấn | FR13 | Rút gọn |

Đặc tả đầy đủ gồm: mã và tên, mục tiêu, tác nhân, điều kiện trước, sự kiện kích hoạt, luồng chính, luồng thay thế và ngoại lệ, điều kiện sau, quy tắc nghiệp vụ liên quan, tiêu chí nghiệm thu. Đặc tả rút gọn gồm mục tiêu, tác nhân, luồng chính và quy tắc liên quan.
