# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Dữ liệu mẫu & Tài khoản mẫu (GL-52 / T08)

- `supabase/seed.sql`: tự động chạy khi `supabase db reset` (theo `supabase/config.jsonc`) để nạp dữ liệu nền tảng không phụ thuộc `auth.users` (`programs`, `courses`, `teachers`, `classes`, `students`, `guardians`, `consult_requests` trạng thái `new`).
- `npm run seed` (`scripts/seed.mjs`): tạo/đồng bộ 4 tài khoản nội bộ qua Supabase Auth Admin API (hoạt động cả khi `enable_signup = false`) và nạp đầy đủ `profiles`, `enrollments`, `payments`, `consult_requests` theo cách idempotent.

Danh sách 4 tài khoản mẫu (mật khẩu mặc định dev `GlobalLink@2026` hoặc theo biến `SEED_DEFAULT_PASSWORD`):

| Vai trò | Email | Họ tên |
| :--- | :--- | :--- |
| `admin` | `admin@globallink.edu.vn` | Nguyễn Quản Trị |
| `academic` | `academic@globallink.edu.vn` | Trần Học Vụ |
| `advisor` | `advisor@globallink.edu.vn` | Lê Tư Vấn |
| `cashier` | `cashier@globallink.edu.vn` | Phạm Thu Ngân |
