package main

import (
	"encoding/json"
	"fmt"
	"time"
)

type chatLine struct {
	role, text string
	gapMin     int
}

type chatScript struct {
	userSel string
	daysAgo int
	card    bool
	lines   []chatLine
}

var chatScripts = []chatScript{
	{"takpnd2480@gmail.com", 6, true, []chatLine{
		{"USER", "Chào shop, mình đặt má phanh cho Vios 2019 nhưng chưa thấy đơn xác nhận ạ.", 0},
		{"ADMIN", "Chào anh Khoa, bên em đã nhận đơn. Anh gửi giúp em số VIN để đối chiếu mã phụ tùng nhé.", 9},
		{"USER", "Số VIN của xe là RLUVF3A21RN004512, xe VinFast VF 3 chị ạ, mình nhầm xe khác.", 14},
		{"ADMIN", "Dạ VF 3 thì bên em có lọc gió điều hòa Mann CUK 2243 và má phanh phù hợp. Em báo giá ngay cho anh.", 6},
		{"USER", "Ok shop, báo giúp mình nhé.", 3},
	}},
	{"anhkhoa06052004@gmail.com", 11, true, []chatLine{
		{"USER", "Gara mình cần 6 bộ má phanh trước Toyota Hilux, bên bạn còn hàng không?", 0},
		{"ADMIN", "Chào anh, kho HCM còn 36 bộ mã 04465-0K300, giá sỉ 1.120.000đ/bộ. Anh muốn giao hôm nay không ạ?", 12},
		{"USER", "Giao hỏa tốc giúp mình, ghi công nợ nhé.", 20},
		{"ADMIN", "Dạ em ghi nhận công nợ. Đơn sẽ giao trong 2 giờ.", 5},
	}},
	{"lananh.nguyen88@gmail.com", 3, false, []chatLine{
		{"USER", "Cho mình hỏi dầu Castrol Edge 5W-30 dùng được cho Mazda 3 đời 2020 không?", 0},
		{"ADMIN", "Dạ được chị nhé, Mazda 3 1.5L khuyến nghị 5W-30 chuẩn API SN. Mỗi lần thay cần khoảng 3,6 lít nên 1 can 4L là đủ.", 18},
		{"USER", "Cảm ơn shop, mình đặt luôn một can.", 7},
	}},
	{"hoangnam.le91@gmail.com", 1, false, []chatLine{
		{"USER", "Bên mình có xuất hóa đơn VAT cho đơn lẻ không ạ?", 0},
		{"ADMIN", "Dạ có anh, anh tick chọn xuất hóa đơn khi thanh toán và nhập mã số thuế công ty.", 15},
		{"USER", "Mình đặt rồi nhưng chưa thấy hóa đơn về email.", 40},
	}},
	{"thinh.vo.duc@gmail.com", 0, false, []chatLine{
		{"USER", "Shop ơi, đèn hậu Hyundai Accent còn hàng không?", 0},
	}},
	{"minhphat.garage@phutungotokv.vn", 2, false, []chatLine{
		{"USER", "Em là gara Minh Phát bên Đà Nẵng, đơn công nợ tháng này cho em xin bảng đối chiếu.", 0},
		{"ADMIN", "Chào anh Phát, bên em sẽ gửi bảng đối chiếu công nợ qua email trong chiều nay.", 25},
		{"USER", "Cảm ơn bạn. Hạn mức của gara em có nâng lên được không?", 11},
	}},
	{"haiau.cantho@phutungotokv.vn", 4, false, []chatLine{
		{"USER", "Hồ sơ đăng ký đối tác của xưởng mình đã được duyệt chưa ạ?", 0},
		{"ADMIN", "Hồ sơ của xưởng đang chờ kế toán đối chiếu giấy phép kinh doanh, dự kiến 1-2 ngày làm việc.", 30},
	}},
}

func (s *seeder) seedChat() error {
	for _, sc := range chatScripts {
		if err := s.seedConversation(sc); err != nil {
			return err
		}
	}
	return s.flush("chat")
}

func (s *seeder) seedConversation(sc chatScript) error {
	var uid [16]byte
	if err := s.pool.QueryRow(s.ctx, `SELECT id FROM users WHERE email = $1`, sc.userSel).Scan(&uid); err != nil {
		return fmt.Errorf("chat user %s: %w", sc.userSel, err)
	}
	start := s.daysAgo(sc.daysAgo, 9, 5)
	if start.After(s.now.Add(-time.Hour)) {
		start = s.now.Add(-90 * time.Minute)
	}
	cid := sid("conv", sc.userSel)
	at := start
	last, lastText := start, ""
	trailingUser, trailingAdmin := 0, 0
	s.exec(`INSERT INTO support_conversations (id, user_id, created_at) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING`, cid, uid, start)
	for i, l := range sc.lines {
		at = at.Add(time.Duration(l.gapMin) * time.Minute)
		s.exec(`INSERT INTO support_messages (id, conversation_id, sender_id, sender_role, message_type, content, created_at)
			VALUES ($1,(SELECT id FROM support_conversations WHERE user_id = $2),
				CASE WHEN $3::text = 'USER' THEN $2::uuid ELSE (SELECT id FROM users WHERE email = 'anhkhoa@gmail.com') END,$3::text,'TEXT',$4,$5) ON CONFLICT (id) DO NOTHING`,
			sid("msg", fmt.Sprintf("%s:%d", sc.userSel, i)), uid, l.role, l.text, at)
		last, lastText = at, l.text
		if l.role == "USER" {
			trailingUser, trailingAdmin = trailingUser+1, 0
		} else {
			trailingUser, trailingAdmin = 0, trailingAdmin+1
		}
	}
	if sc.card {
		last = s.orderCard(uid, sc.userSel, last)
	}
	s.exec(`UPDATE support_conversations SET last_message_preview = $2, last_message_at = $3, updated_at = $3, unread_admin_count = $4, unread_user_count = $5 WHERE user_id = $1`,
		uid, lastText, last, trailingUser, trailingAdmin)
	return nil
}

// orderCard attaches the buyer's latest real order so the snapshot always matches the orders table.
func (s *seeder) orderCard(uid [16]byte, key string, after time.Time) time.Time {
	var code, status, pay string
	var total int64
	var created time.Time
	var items int
	err := s.pool.QueryRow(s.ctx, `SELECT o.order_code, o.status, o.payment_method, o.total_amount, o.created_at, (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id)
		FROM orders o WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT 1`, uid).Scan(&code, &status, &pay, &total, &created, &items)
	if err != nil {
		return after
	}
	snap, _ := json.Marshal(map[string]any{"order_code": code, "total_amount": total, "status": status, "payment_method": pay, "items_count": items, "created_at": created.Format(time.RFC3339)})
	s.exec(`INSERT INTO support_messages (id, conversation_id, sender_id, sender_role, message_type, content, order_code, order_snapshot, created_at)
		VALUES ($1,(SELECT id FROM support_conversations WHERE user_id = $2),NULL,'SYSTEM','ORDER_CARD',$3::text,$3::text,$4,$5) ON CONFLICT (id) DO NOTHING`,
		sid("msg", key+":card"), uid, code, snap, after.Add(-time.Second))
	return after
}
