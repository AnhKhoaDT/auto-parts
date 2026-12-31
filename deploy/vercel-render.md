# Chạy tạm trên Vercel (web, admin) và Render (API)

Trình duyệt chỉ gọi domain Vercel; Vercel chuyển tiếp `/api/v1/*` sang Render. Nhờ vậy cookie `SameSite=Strict` vẫn hoạt động.

Giới hạn cần biết: Vercel Hobby chỉ dùng phi thương mại. Khi bán hàng thật, nâng lên Pro hoặc chuyển về VPS.

## 1. Chuẩn bị

- Code đã được merge vào `main` và push.
- Database Supabase: lấy chuỗi kết nối **Session pooler** (Render free không dùng được IPv6).
- Tài khoản [Brevo](https://www.brevo.com): xác minh địa chỉ gửi, lấy SMTP login và SMTP key. Cổng 2525, vì Render free chặn 25, 465, 587.
- Thông tin R2 (hoặc Cloudinary). API không khởi động nếu thiếu mail hoặc nơi lưu file.

## 2. Migration (chạy từ máy bạn)

Không dùng `migrate.sh` cho database mới, vì nó luôn đọc `backend/.env`.

```sh
cd backend
read -rs DB_URL   # dán chuỗi kết nối, không lưu vào lịch sử lệnh
../.tools/bin/goose -dir db/migrations postgres "$DB_URL" status
../.tools/bin/goose -dir db/migrations postgres "$DB_URL" up
```

## 3. API trên Render

1. New > Blueprint, chọn repo này. Render đọc `render.yaml`.
2. Điền các biến được hỏi. `ALLOWED_ORIGINS` và `SELLER_PORTAL_URL` điền tạm, sửa lại sau bước 4.
3. Đợi deploy xong, mở `https://<api>.onrender.com/health`, phải thấy `"status":"online"`.

## 4. Web và admin trên Vercel

Tạo **hai project** từ cùng repo, đặt Root Directory là `web` và `admin`, Function Region là Singapore.

| Biến | Giá trị | web | admin |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `/api/v1` | có | có |
| `API_PROXY_TARGET` | `https://<api>.onrender.com` (không có `/` ở cuối) | có | có |
| `NEXT_PUBLIC_SITE_URL` | URL của web | có | không |
| `NEXT_PUBLIC_WEB_URL` | URL của web | có | có |
| `NEXT_PUBLIC_ADMIN_URL` | URL của admin | có | có |

Đổi biến xong phải **Redeploy**, vì giá trị được gắn vào lúc build.

Sau đó quay lại Render: đặt `ALLOWED_ORIGINS=<URL web>,<URL admin>` và `SELLER_PORTAL_URL=<URL admin>`.

## 5. Giữ API không ngủ

Tạo một job trên [cron-job.org](https://cron-job.org) gọi `https://<api>.onrender.com/health` mỗi 10 phút.

## 6. Kiểm tra sau khi deploy

- Đăng nhập web, admin, seller; tải lại trang vẫn còn đăng nhập.
- Quên mật khẩu: nhận được email.
- Chat: tin nhắn hiện ngay ở phía bên kia, kể cả sau vài phút để yên.
- Upload ảnh sản phẩm (thử ảnh lớn).
- Admin > Audit log: xem cột IP. Nếu đó không phải IP của bạn thì mọi người đang dùng chung một hạn mức đăng nhập (10 lần/phút). Cần sửa `TRUSTED_PROXIES` hoặc code **trước khi có người dùng thật**.

## Chuyển về VPS

Làm theo [README.md](README.md). Không phải sửa code: thiếu `API_PROXY_TARGET` thì web và admin gọi thẳng `NEXT_PUBLIC_API_URL` như cũ. Sau đó tắt service trên Render và hai project trên Vercel.
