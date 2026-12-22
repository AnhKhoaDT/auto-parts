package main

import (
	"encoding/json"
	"fmt"
)

type auditAct struct {
	action, entity, desc, status, actor string
}

var auditPool = []auditAct{
	{"PRODUCT_UPDATE", "PRODUCT", "Cập nhật giá bán và tồn kho sản phẩm", "SUCCESS", "admin"},
	{"SETTINGS_UPDATE", "SETTINGS", "Cập nhật cấu hình phí vận chuyển và hotline", "SUCCESS", "admin"},
	{"COUPON_CREATE", "COUPON", "Tạo mã giảm giá mới", "SUCCESS", "admin"},
	{"B2B_GARAGE_UPDATE", "GARAGE", "Điều chỉnh hạn mức công nợ gara đối tác", "SUCCESS", "admin"},
	{"COMMENT_MODERATE", "COMMENT", "Ẩn bình luận vi phạm nội dung quảng cáo", "SUCCESS", "admin"},
	{"QUOTE_REPLY", "QUOTE", "Phản hồi báo giá cho gara", "SUCCESS", "admin"},
	{"AUTH_ADMIN_LOGIN", "USER", "Quản trị viên đăng nhập", "SUCCESS", "admin"},
	{"AUTH_LOGIN", "USER", "Đăng nhập thành công", "SUCCESS", "customer"},
	{"AUTH_LOGIN", "USER", "Đăng nhập thất bại: sai mật khẩu", "FAILED", "customer"},
	{"AUTH_LOGIN", "USER", "Đăng nhập thất bại: tài khoản bị khóa", "FAILED", "customer"},
	{"AUTH_LOGIN", "USER", "Garage đăng nhập thành công", "SUCCESS", "garage"},
	{"ORDER_CREATE", "ORDER", "Tạo đơn hàng mới từ website", "SUCCESS", "customer"},
	{"MEDIA_UPLOAD", "MEDIA", "Tải ảnh sản phẩm lên kho lưu trữ", "SUCCESS", "admin"},
	{"MEDIA_UPLOAD", "MEDIA", "Tải ảnh thất bại: định dạng không được hỗ trợ", "FAILED", "admin"},
}

var auditIPs = []string{"113.161.42.18", "14.241.120.77", "27.69.201.5", "171.250.88.140", "42.115.33.9", "118.69.64.220"}

func (s *seeder) seedAudit() error {
	for i := 0; i < 70; i++ {
		a := auditPool[i%len(auditPool)]
		var email, role string
		var key string
		switch a.actor {
		case "admin":
			email, role = "anhkhoa@gmail.com", "ADMIN"
		case "garage":
			email, role = "autocare.tanbinh@phutungotokv.vn", "GARAGE"
		default:
			c := customers[(i*7)%(len(customers)-1)]
			email, role, key = c.email, "CUSTOMER", c.key
		}
		meta, _ := json.Marshal(map[string]any{"seed": true, "request_id": fmt.Sprintf("req-%06d", 100000+i*37)})
		var actor any
		if key != "" {
			actor = userID(key)
		}
		s.exec(`INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, description, metadata, ip_address, status, created_at)
			VALUES ($1, COALESCE($2::uuid, (SELECT id FROM users WHERE email = $3)), $3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) DO NOTHING`,
			sid("audit", fmt.Sprintf("%d", i)), actor, email, role, a.action, a.entity, a.entity+"-"+fmt.Sprintf("%04d", 100+i), a.desc, meta,
			auditIPs[i%len(auditIPs)], a.status, s.clamp(s.daysAgo(i/3, 8+i%12, (i*11)%60), s.daysAgo(40, 0, 0)))
	}
	s.exec(`INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, description, metadata, ip_address, status, created_at)
		SELECT md5('audit:order:' || h.id::text)::uuid, (SELECT id FROM users WHERE email = 'anhkhoa@gmail.com'), 'anhkhoa@gmail.com', 'ADMIN', 'ORDER_STATUS_UPDATE', 'ORDER',
			o.order_code, 'Chuyển đơn ' || o.order_code || ' sang trạng thái ' || h.status, jsonb_build_object('status', h.status, 'note', h.note), '113.161.42.18', 'SUCCESS', h.created_at
		FROM order_status_history h JOIN orders o ON o.id = h.order_id WHERE h.actor = 'ADMIN' ON CONFLICT (id) DO NOTHING`)
	s.exec(`INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, description, metadata, ip_address, status, created_at)
		SELECT md5('audit:claim:' || h.id::text)::uuid, (SELECT id FROM users WHERE email = 'anhkhoa@gmail.com'), 'anhkhoa@gmail.com', 'ADMIN', 'RMA_STATUS_UPDATED', 'WARRANTY_CLAIM',
			c.rma_code, 'Cập nhật yêu cầu ' || c.rma_code || ' sang ' || h.status, jsonb_build_object('status', h.status), '113.161.42.18', 'SUCCESS', h.created_at
		FROM warranty_claim_history h JOIN warranty_claims c ON c.id = h.claim_id WHERE h.actor = 'ADMIN' ON CONFLICT (id) DO NOTHING`)
	return s.flush("audit")
}
