package seller

import (
	"fmt"
	"html"
	"strings"
)

// approvalMail builds the owner's email; an approved shop gets the login link, which the storefront no longer shows.
func approvalMail(shopName, status, ownerEmail, portalURL, reason string) (subject, body string) {
	shop := html.EscapeString(shopName)
	if status == StatusSuspended {
		return "Gian hàng bị tạm ngừng - Phụ Tùng Ô Tô KV",
			fmt.Sprintf(`<p>Xin chào,</p><p>Gian hàng <b>%s</b> đã bị tạm ngừng.</p><p>Lý do: %s</p><p>Bạn có thể gửi khiếu nại qua kênh hỗ trợ của sàn.</p>`, shop, html.EscapeString(reason))
	}
	if status != StatusApproved {
		return "Hồ sơ gian hàng chưa được duyệt - Phụ Tùng Ô Tô KV",
			fmt.Sprintf(`<p>Xin chào,</p><p>Hồ sơ gian hàng <b>%s</b> chưa được duyệt. </p><p>Lý do: %s</p><p>Vui lòng liên hệ sàn để bổ sung thông tin.</p>`, shop, html.EscapeString(reason))
	}
	login := html.EscapeString(strings.TrimRight(portalURL, "/") + "/seller/dang-nhap")
	reset := html.EscapeString(strings.TrimRight(portalURL, "/") + "/seller/quen-mat-khau")
	return "Gian hàng của bạn đã được duyệt - Phụ Tùng Ô Tô KV",
		fmt.Sprintf(`<p>Xin chào,</p><p>Gian hàng <b>%s</b> đã được duyệt. Bạn có thể bắt đầu đăng sản phẩm và nhận đơn.</p>
<p><a href="%s" style="display:inline-block;padding:12px 20px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px">Đăng nhập Kênh Người Bán</a></p>
<p>Email đăng nhập: <b>%s</b><br>Mật khẩu: mật khẩu bạn đã tạo khi đăng ký. Quên mật khẩu? <a href="%s">Đặt lại tại đây</a>.</p>
<p>Nếu nút không bấm được, hãy mở: %s</p>`, shop, login, html.EscapeString(ownerEmail), reset, login)
}
