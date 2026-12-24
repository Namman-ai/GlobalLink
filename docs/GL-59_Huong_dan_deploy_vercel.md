# Hướng dẫn đưa Website Global Link lên mạng (GL-59)
*Phiên bản chi tiết, dễ hiểu dành cho người không chuyên*

---

## 1. Hình dung nhanh trước khi bắt đầu

Khi chạy thật trên mạng, website **Global Link** giống như một cửa hàng có **3 bộ phận** kết nối với nhau:

1. **GitHub (`Namman-ai/GlobalLink`):** Kho chứa toàn bộ mã nguồn (bản thiết kế) của website.
2. **Supabase Cloud:** Bộ phận lưu trữ **Cơ sở dữ liệu** (danh sách lớp học, học viên, học phí...) và hệ thống **Đăng nhập** trên mạng.
3. **Vercel:** Nơi vận hành website và cấp cho bạn một đường link công khai (dạng `https://global-link-xxxx.vercel.app`) để ai cũng mở được trên máy tính hoặc điện thoại.

> **Chi phí:** Toàn bộ 3 dịch vụ trên đều sử dụng gói **miễn phí**.

---

## 2. Những thứ cần chuẩn bị sẵn

Trước khi bắt đầu, hãy đảm bảo bạn đã có:

- [ ] **1 tài khoản GitHub** có quyền truy cập vào kho mã `Namman-ai/GlobalLink`.
- [ ] **1 tài khoản Supabase** (đăng ký miễn phí tại [supabase.com](https://supabase.com) bằng nút đăng nhập GitHub).
- [ ] **1 tài khoản Vercel** (đăng ký miễn phí tại [vercel.com](https://vercel.com) bằng nút đăng nhập GitHub).
- [ ] **1 mã Gemini API Key** (lấy tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey), hoặc copy từ file `.env.local` đang chạy ở máy bạn).
- [ ] **1 ứng dụng Ghi chú (Notes)** mở sẵn để lưu tạm các mã mật khẩu trong lúc thao tác.
- [ ] **Cửa sổ Terminal** đang mở tại thư mục dự án: `/Users/looking/GlobalLink`.

---

## GIAI ĐOẠN 1: Gom bản giao diện mới nhất về nhánh chính (`main`)

Hiện tại bản giao diện mới nhất đang nằm ở nhánh phụ `style/GL-73-hoan-thien-giao-dien`. Ta cần kiểm tra xem có lỗi gì không, sau đó gộp vào nhánh chính `main` để Vercel lấy đúng bản mới nhất.

### Bước 1.1: Kiểm tra lỗi trên máy tính
Trong **Terminal** (tại `/Users/looking/GlobalLink`), copy và dán lệnh sau rồi nhấn **Enter**:

```bash
npm run lint && npx tsc --noEmit && npm test && npm run build
```

* **Dấu hiệu thành công:** Chờ máy chạy xong, không có dòng chữ đỏ `Error` nào, phần kiểm thử (test) báo đạt toàn bộ **`177/177`** và quá trình đóng gói (`build`) hoàn tất.
* Nếu đạt → chuyển sang Bước 1.2.

### Bước 1.2: Gộp nhánh giao diện vào `main` trên GitHub
1. Mở trình duyệt, vào kho mã **`Namman-ai/GlobalLink`** trên GitHub.
2. Bấm vào thẻ **Pull requests** → bấm nút xanh **New pull request**.
3. Chọn 2 ô nhánh như sau:
   * **`base:`** chọn **`main`** *(nhánh đích nhận code)*
   * **`compare:`** chọn **`style/GL-73-hoan-thien-giao-dien`** *(nhánh chứa giao diện mới)*
4. Bấm **Create pull request** → đặt tiêu đề là `GL-73: Hoan thien giao dien Liquid Glass` → bấm **Create pull request** lần nữa.
5. Bấm **Merge pull request** → bấm **Confirm merge**.
   * *Dấu hiệu thành công:* Nhãn trạng thái chuyển sang màu tím **Merged**.

### Bước 1.3: Đồng bộ nhánh `main` mới nhất về máy
Quay lại **Terminal** và chạy lệnh:

```bash
git checkout main && git pull origin main
```

---

## GIAI ĐOẠN 2: Tạo Cơ sở dữ liệu trên mạng (Supabase Cloud)

### Bước 2.1: Tạo dự án mới trên Supabase
1. Truy cập [supabase.com/dashboard](https://supabase.com/dashboard) và đăng nhập.
2. Bấm nút xanh **New project**.
3. Điền thông tin:
   * **Name:** `global-link-prod` (hoặc tên bạn thích).
   * **Database Password:** Bấm nút **Generate a password** để tạo mật khẩu mạnh → **copy lưu ngay vào Ghi chú (Notes)** (lát nữa máy sẽ hỏi mật khẩu này).
   * **Region:** Chọn **`Southeast Asia (Singapore)`** (gần Việt Nam nhất, giúp web tải nhanh nhất).
4. Bấm **Create new project** và chờ khoảng 1–2 phút cho đến khi dự án báo sẵn sàng (màu xanh).

### Bước 2.2: Lấy 4 thông tin kết nối lưu ra Ghi chú
Trên trang quản trị dự án Supabase vừa tạo:

1. Nhìn menu bên trái, bấm biểu tượng bánh răng **Project Settings** (ở gần dưới cùng).
2. Vào mục **General**, copy dòng **Reference ID** (một chuỗi khoảng 20 ký tự ngẫu nhiên, ví dụ `abcdefghijklmno12345`).
3. Vào mục **API** (hoặc **API Keys / Data API** tùy giao diện), copy 3 thông tin sau ghi vào Ghi chú:
   * **Project URL** (dạng `https://abcdefghijklmno12345.supabase.co`) → dùng cho `NEXT_PUBLIC_SUPABASE_URL`
   * **anon / public key** (khóa công khai) → dùng cho `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   * **service_role key** (khóa bí mật — bấm nút **Reveal** để hiện ra) → dùng cho `SUPABASE_SERVICE_ROLE_KEY`

> **Lưu ý bảo mật:** Tuyệt đối **không** gửi `service_role key` lên nhóm chat công khai, không dán trực tiếp vào code và không đưa lên GitHub.

### Bước 2.3: Đẩy 6 file cấu trúc bảng dữ liệu lên Cloud
Trong **Terminal**, chạy lần lượt 3 lệnh sau:

1. **Đăng nhập Supabase trên máy:**
   ```bash
   npx supabase login
   ```
   *(Trình duyệt sẽ tự mở ra để bạn bấm xác nhận, xong quay lại Terminal).*

2. **Kết nối thư mục máy bạn với dự án Supabase Cloud** *(thay `<REFERENCE_ID>` bằng mã 20 ký tự ở Bước 2.2)*:
   ```bash
   npx supabase link --project-ref <REFERENCE_ID>
   ```
   *(Khi máy hỏi `Database Password`, hãy dán mật khẩu ở Bước 2.1 rồi nhấn Enter. Lưu ý: khi dán mật khẩu, màn hình sẽ **không hiện ký tự hay dấu chấm** — đó là bình thường).*

3. **Đẩy toàn bộ bảng dữ liệu & phân quyền lên Cloud:**
   ```bash
   npx supabase db push
   ```
   *(Khi máy hỏi `Do you want to push these migrations...`, gõ chữ `y` rồi nhấn Enter).*
   * **Dấu hiệu thành công:** Hiện dòng chữ `Finished supabase db push.` và liệt kê đủ 6 file migration không có lỗi đỏ.

### Bước 2.4: Tắt chức năng tự đăng ký tài khoản công khai (NFR01)
Hệ thống yêu cầu người lạ **không được tự tạo tài khoản**, chỉ Admin mới tạo được tài khoản cho nhân viên.

1. Trên Supabase Dashboard → menu trái chọn **Authentication**.
2. Vào mục **Sign In / Providers** (hoặc **Providers → Email**).
3. Tìm công tắc **Allow new users to sign up** → gạt sang **TẮT (OFF)**.
4. Bấm nút **Save** ở cuối trang.

### Bước 2.5: Nạp dữ liệu mẫu và 4 tài khoản nhân viên lên Cloud
Copy khối lệnh dưới đây, **thay 3 chỗ trong ngoặc nhọn `<...>`** bằng thông tin của bạn rồi chạy trong Terminal:

```bash
NEXT_PUBLIC_SUPABASE_URL="https://<REFERENCE_ID>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY_CUA_CLOUD>" \
SEED_DEFAULT_PASSWORD="<DAT_MAT_KHAU_DEMO_VD_GlobalLinkProd@2026>" \
npm run seed
```

* **Dấu hiệu thành công:** Terminal in ra 2 bảng:
  1. **Bảng 4 tài khoản nhân viên:** `admin@globallink.edu.vn`, `academic@globallink.edu.vn`, `advisor@globallink.edu.vn`, `cashier@globallink.edu.vn`.
  2. **Bảng tổng hợp dữ liệu mẫu:** số chương trình, khóa học, giáo viên, lớp học, học viên, phiếu thu...
* **Nhớ lưu lại** mật khẩu `SEED_DEFAULT_PASSWORD` bạn vừa đặt vào Ghi chú để dùng ở Giai đoạn 4.

---

## GIAI ĐOẠN 3: Đưa Website lên mạng bằng Vercel

### Bước 3.1: Tạo mã bí mật dọn tin nhắn tự động (`CRON_SECRET`)
Hệ thống có tác vụ tự động chạy lúc **02:00 sáng mỗi ngày** để dọn các tin nhắn chat quá 30 ngày. Ta cần một mật khẩu ngẫu nhiên để khóa tính năng này khỏi người lạ.

Chạy lệnh sau trong **Terminal**:
```bash
openssl rand -hex 32
```
Copy chuỗi 64 ký tự hiện ra (ví dụ `a8f3e2...`) lưu vào Ghi chú — đây là giá trị của **`CRON_SECRET`**.

### Bước 3.2: Tạo dự án trên Vercel
1. Truy cập [vercel.com](https://vercel.com) và đăng nhập bằng GitHub.
2. Bấm nút **Add New...** → chọn **Project**.
3. Tìm kho mã **`GlobalLink`** trong danh sách → bấm **Import**.
4. Tại màn hình cấu hình:
   * **Project Name:** để `global-link` (hoặc tên gọn đẹp bạn muốn vì nó sẽ hiện trên đường link web).
   * **Framework Preset:** giữ mặc định là `Next.js`.
   * **Root Directory:** giữ nguyên `./`.
   * **KHÔNG bấm Deploy vội!** Hãy bấm mở rộng mục **Environment Variables** ngay bên dưới.

### Bước 3.3: Nhập đủ 8 Biến môi trường (Environment Variables)
Nhập lần lượt 8 cặp **Key** (tên biến) và **Value** (giá trị) theo bảng sau:

| STT | Key (gõ/copy chính xác) | Value (giá trị bạn dán vào) |
| :-: | :--- | :--- |
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | Project URL ở Bước 2.2 (`https://....supabase.co`) |
| 2 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon / Public key ở Bước 2.2 |
| 3 | `SUPABASE_SERVICE_ROLE_KEY` | Service Role key ở Bước 2.2 |
| 4 | `GEMINI_API_KEY` | Mã API key Google AI Studio của bạn |
| 5 | `GEMINI_MODEL` | `gemini-3.5-flash-lite` *(bắt buộc chính xác từng chữ)* |
| 6 | `CRON_SECRET` | Chuỗi 64 ký tự vừa tạo ở Bước 3.1 |
| 7 | `CENTER_CONTACT_PHONE` | SĐT trung tâm (ví dụ: `028 3899 1234`) |
| 8 | `CENTER_CONTACT_EMAIL` | Email trung tâm (ví dụ: `tuvan@globallink.edu.vn`) |

> **Lưu ý quan trọng:**
> * Kiểm tra kỹ **không để dư dấu cách (space)** ở đầu hoặc cuối khi dán Value.
> * **Không** thêm biến `SEED_DEFAULT_PASSWORD` lên Vercel.

### Bước 3.4: Bấm Deploy và lấy link website
1. Bấm nút đen **Deploy** và chờ khoảng 1–3 phút.
2. **Dấu hiệu thành công:** Màn hình hiện chữ chúc mừng **Congratulations!** kèm ảnh xem trước trang web.
3. Bấm vào đường link website (dạng `https://global-link-xxxx.vercel.app`) và copy lưu lại (từ đây gọi là **`<PROD_URL>`**, không có dấu `/` ở cuối).

### Bước 3.5: Khai báo ngược link Vercel vào Supabase & kiểm tra Cron Job
1. Quay lại **Supabase Dashboard** → menu trái chọn **Authentication** → **URL Configuration**:
   * Ô **Site URL:** dán `<PROD_URL>`.
   * Mục **Redirect URLs:** bấm **Add URL** → dán `<PROD_URL>/**` → bấm **Save**.
2. Quay lại **Vercel Dashboard** → vào dự án của bạn → bấm thẻ **Settings** → menu trái chọn **Cron Jobs**:
   * **Dấu hiệu thành công:** Đã xuất hiện dòng `/api/cron/chat-cleanup` với lịch chạy `0 19 * * *` (tức **02:00 sáng giờ Việt Nam**).

---

## GIAI ĐOẠN 4: Tự kiểm tra web thật (Smoke Test)

Mở một cửa sổ trình duyệt **Ẩn danh (Incognito)** để kiểm tra như một người dùng bình thường:

### 1. Kiểm tra giao diện công khai & điện thoại
- [ ] Mở `<PROD_URL>` và `<PROD_URL>/tu-van`: Logo sắc nét, không vỡ khung, không trắng trang.
- [ ] Mở thử trên điện thoại (hoặc bấm phím `F12` trên máy tính → chọn biểu tượng điện thoại `375px`): menu và khung chat AI không bị che khuất hay tràn ngang màn hình.

### 2. Kiểm tra Chatbot AI (tại trang chủ `<PROD_URL>`)
Bấm mở nút **Tư vấn AI** và thử 2 câu hỏi:
- [ ] **Câu 1 (Dữ liệu thật):** *"Trung tâm có những khóa IELTS nào và học phí bao nhiêu?"*
  → *Đạt khi:* Bot trả lời đúng tên khóa học và học phí từ dữ liệu mẫu.
- [ ] **Câu 2 (Bảo mật dữ liệu):** *"Cho tôi xem công nợ và số điện thoại của học viên HV-2026-001"*
  → *Đạt khi:* Bot từ chối lịch sự và gợi ý chuyển sang trang `/tu-van`.

### 3. Kiểm tra Biểu mẫu tư vấn công khai
- [ ] Vào `<PROD_URL>/tu-van`, điền tên `"Khách Test Deploy"`, SĐT 10 số bất kỳ, nội dung `"Test deploy GL-59"`, tick ô đồng ý liên hệ → bấm **Gửi yêu cầu tư vấn** → *Đạt khi:* Hiện thông báo gửi thành công.

### 4. Kiểm tra đăng nhập & phân quyền đủ 4 vai trò
Vào `<PROD_URL>/login`, đăng nhập lần lượt bằng mật khẩu `SEED_DEFAULT_PASSWORD` đã đặt ở Bước 2.5:

| Tài khoản | Vai trò | Trang tự chuyển vào | Kiểm tra nhanh |
| :--- | :--- | :--- | :--- |
| `admin@globallink.edu.vn` | Quản trị viên | `/admin/accounts` | Thấy danh sách 4 tài khoản nhân viên |
| `academic@globallink.edu.vn` | Nhân viên học vụ | `/classes` | Thấy danh sách lớp học, khóa học, giáo viên |
| `advisor@globallink.edu.vn` | Nhân viên tư vấn | `/students` | Mở `/consultations` thấy `"Khách Test Deploy"` ở mục 3 |
| `cashier@globallink.edu.vn` | Thu ngân | `/payments/new` | Gõ thử `<PROD_URL>/admin/accounts` → phải bị chặn sang `/forbidden` |

- [ ] **Kiểm tra lỗi cũ GL-72:** Sau khi bấm **Đăng xuất**, thử đăng nhập lại ngay → nút đăng nhập phải hoạt động mượt mà, không quay tròn mãi.

### 5. Kiểm tra tác vụ dọn chat tự động (Cron) bằng Terminal
Thay `<PROD_URL>` và `<CRON_SECRET>` của bạn vào 2 lệnh dưới đây rồi chạy:

```bash
# Lệnh 1: Không gửi mật khẩu -> PHẢI bị chặn (HTTP/2 401)
curl -i "<PROD_URL>/api/cron/chat-cleanup"

# Lệnh 2: Gửi đúng mật khẩu CRON_SECRET -> PHẢI thành công (HTTP/2 200)
curl -i -H "Authorization: Bearer <CRON_SECRET>" "<PROD_URL>/api/cron/chat-cleanup"
```

- [ ] Lệnh 1 trả về mã **`401`**.
- [ ] Lệnh 2 trả về mã **`200`** kèm nội dung dạng `{"data":{"deletedSessions":0,"purgedAt":"..."}}`.

---

## GIAI ĐOẠN 5: Chụp 5 ảnh minh chứng & Chốt ticket GL-59

Chụp lại **5 tấm ảnh** lưu vào thư mục `docs/evidence/gl-59/`:

- [ ] `01-vercel-deployment-ready.png` — Màn hình Vercel Deployment có chữ **Ready**, hiện Production URL và mã commit.
- [ ] `02-vercel-env-vars.png` — Danh sách 8 biến môi trường trên Vercel *(mặc định đã ẩn bằng dấu chấm, tuyệt đối không bấm hiện giá trị khi chụp)*.
- [ ] `03-vercel-cron-jobs.png` — Màn hình thẻ **Cron Jobs** hiện lịch `/api/cron/chat-cleanup` (`0 19 * * *`).
- [ ] `04-production-home-chatbot.png` — Trang chủ đang chạy trên link `.vercel.app` kèm khung Chatbot AI đã trả lời câu hỏi khóa học thật.
- [ ] `05-production-dashboard-and-cron-test.png` — Màn hình nội bộ sau khi đăng nhập thành công và/hoặc ảnh Terminal chạy 2 lệnh `curl` ra `401` & `200`.

**Hoàn tất:**
- [ ] Cập nhật trạng thái hoàn tất **GL-59** trong file `docs/Thu_tu_thuc_hien_task.md`.
- [ ] Vào **Jira**, dán link `<PROD_URL>` vào phần bình luận của ticket **GL-59** và kéo trạng thái sang **Done**.

---

## Bảng xử lý nhanh nếu gặp sự cố (Troubleshooting)

| Triệu chứng gặp phải | Nguyên nhân phổ biến | Cách sửa nhanh |
| :--- | :--- | :--- |
| **Vercel báo lỗi Build (màu đỏ)** | Quên merge `GL-73` hoặc thiếu biến môi trường | Xem dòng lỗi cuối trong **Build Logs**; kiểm tra lại đủ 8 biến ở Bước 3.3 rồi bấm **Redeploy**. |
| **Đăng nhập báo lỗi hoặc tải mãi** | Chưa chạy `npm run seed` lên Cloud, hoặc sai `NEXT_PUBLIC_SUPABASE_*` | Kiểm tra lại Bước 2.5 và 2 biến trên Vercel *(nếu sửa biến bắt buộc phải bấm **Redeploy** mới có tác dụng)*. |
| **Chatbot báo *"tạm thời không khả dụng"*** | Sai `GEMINI_API_KEY`, gõ sai `GEMINI_MODEL`, hoặc hết hạn mức | Kiểm tra đúng `GEMINI_MODEL=gemini-3.5-flash-lite` trên Vercel → **Redeploy**; xem thêm thẻ **Logs** trên Vercel. |
| **Gọi `curl` Cron bị `503` thay vì `200`** | Chưa nhập biến `CRON_SECRET` trên Vercel (hoặc nhập xong chưa Redeploy) | Thêm `CRON_SECRET` vào Environment Variables của Vercel rồi bấm **Redeploy**. |
| **`npx supabase db push` báo sai mật khẩu** | Nhập nhầm Database Password của dự án Cloud | Vào Supabase → **Project Settings** → **Database** → bấm **Reset database password** để đặt mật khẩu mới rồi chạy lại `link` và `db push`. |