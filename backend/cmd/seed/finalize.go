package main

import "fmt"

// finalize recomputes every derived counter from the rows so charts and tables reconcile exactly.
func (s *seeder) finalize() error {
	s.exec(`UPDATE product_tiers t SET reserved_quantity = COALESCE((
			SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id = oi.order_id
			WHERE oi.tier_id = t.id AND o.status = 'CHO_THANH_TOAN'), 0)`)
	s.exec(`UPDATE products p SET stock_quantity = x.stock, reserved_quantity = x.reserved
		FROM (SELECT product_id, SUM(stock_quantity) AS stock, SUM(reserved_quantity) AS reserved FROM product_tiers GROUP BY product_id) x
		WHERE x.product_id = p.id`)
	s.exec(`UPDATE coupons c SET used_count = (SELECT COUNT(*) FROM orders o WHERE o.coupon_code = c.code)`)
	s.exec(`UPDATE b2b_garages g SET current_debt = COALESCE((SELECT SUM(total_amount) FROM orders o
		WHERE o.garage_id = g.id AND o.payment_method = 'DEBT' AND o.status <> 'DA_HUY'), 0), updated_at = NOW()`)
	s.exec(`UPDATE b2b_garages SET credit_limit = GREATEST(5000000, CEIL(current_debt / 0.98 / 1000000.0)::bigint * 1000000) WHERE status = 'SUSPENDED'`)
	s.exec(`UPDATE warranties SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at < NOW()`)
	s.exec(`UPDATE community_posts p SET likes_count = (SELECT COUNT(*) FROM community_post_likes l WHERE l.post_id = p.id)`)
	s.exec(`UPDATE post_comments c SET likes_count = (SELECT COUNT(*) FROM community_comment_likes l WHERE l.comment_id = c.id)`)
	s.exec(`UPDATE support_conversations SET last_message_preview = '' WHERE last_message_preview IS NULL`)
	s.seedVehiclesAndLogs()
	s.seedNotifications()
	if err := s.flush("finalize"); err != nil {
		return err
	}
	return s.report()
}

type vehSeed struct {
	key, email, make, model, engine, plate, vin, nick string
	year                                              int
	def                                               bool
}

var vehSeeds = []vehSeed{
	{"v1", "lananh.nguyen88@gmail.com", "Mazda", "Mazda 3", "SkyActiv-G 1.5L", "51K-482.19", "JM7BP2W7A00123456", "Mazda 3 đi làm", 2020, true},
	{"v2", "quan.tran.minh@gmail.com", "Kia", "Seltos", "Smartstream 1.4 Turbo", "51L-936.20", "KNAKU811DN5123456", "Seltos gia đình", 2022, true},
	{"v3", "hoangnam.le91@gmail.com", "Toyota", "Camry", "2.5Q Dynamic Force", "30H-761.45", "JTNBF3HK203123456", "Camry công ty", 2021, true},
	{"v4", "giabao.hoang@gmail.com", "VinFast", "VF 8", "Điện 2 động cơ 300kW", "30K-228.91", "RLUVF8E11PN123456", "VF 8 Plus", 2023, true},
	{"v5", "tai.do.van@gmail.com", "Ford", "Ranger", "Bi-Turbo 2.0L", "65C-118.77", "MNCLMFF40MW123456", "Ranger Wildtrak", 2022, true},
	{"v6", "thao.ngo.phuong@gmail.com", "Hyundai", "Accent", "Smartstream 1.4L", "43A-532.08", "RLUBB41CAMN123456", "Accent 1.4 AT", 2021, true},
}

type logSeed struct {
	vkey                        string
	daysAgo, km                 int
	title, items, garage, notes string
	cost                        int64
}

var logSeeds = []logSeed{
	{"v1", 150, 28500, "Bảo dưỡng 30.000 km", `["Thay dầu động cơ 5W-30","Thay lọc dầu","Kiểm tra phanh"]`, "Gara AutoCare Tân Bình", "Má phanh còn 60%", 1850000},
	{"v1", 40, 36200, "Thay bugi và lọc gió", `["Thay bugi Iridium","Thay lọc gió động cơ"]`, "Gara AutoCare Tân Bình", "", 1090000},
	{"v2", 90, 18400, "Bảo dưỡng 20.000 km", `["Thay dầu 5W-30","Thay lọc dầu","Vệ sinh họng ga"]`, "Garage Ô Tô Quang Vũ", "", 1640000},
	{"v3", 60, 48800, "Thay má phanh trước", `["Thay má phanh trước","Làm sạch cụm phanh"]`, "Garage Ô Tô Quang Vũ", "Đĩa phanh còn trong dung sai", 2140000},
	{"v4", 30, 22100, "Kiểm tra định kỳ 20.000 km", `["Kiểm tra pin cao áp","Thay lọc gió điều hòa"]`, "Trung Tâm Chăm Sóc Xe CarPro Sài Gòn", "", 780000},
	{"v5", 120, 61500, "Thay giảm xóc sau", `["Thay 2 giảm xóc sau KYB","Cân chỉnh góc đặt bánh xe"]`, "Garage Ô Tô Quang Vũ", "", 4380000},
	{"v6", 75, 31200, "Bảo dưỡng 30.000 km", `["Thay dầu 10W-40","Thay lọc dầu","Thay nước làm mát"]`, "Xưởng Dịch Vụ Auto Spa Hà Nội", "", 1460000},
}

func (s *seeder) seedVehiclesAndLogs() {
	for _, v := range vehSeeds {
		s.exec(`INSERT INTO user_vehicles (id, user_id, vehicle_id, make, model, year, engine, license_plate, vin, nickname, is_default)
			SELECT $1, u.id, (SELECT id FROM vehicles WHERE make = $3 AND model = $4 AND year_from <= $5 AND year_to >= $5 ORDER BY year_from DESC LIMIT 1),
				$3,$4,$5,$6,$7,$8,$9,$10 FROM users u WHERE u.email = $2 ON CONFLICT (id) DO NOTHING`,
			sid("uveh", v.key), v.email, v.make, v.model, v.year, v.engine, v.plate, v.vin, v.nick, v.def)
	}
	for i, l := range logSeeds {
		s.exec(`INSERT INTO vehicle_service_logs (id, user_id, user_vehicle_id, service_date, mileage, title, service_items, garage_name, cost, notes)
			SELECT $1, v.user_id, v.id::text, $2::date, $3, $4, $5::jsonb, $6, $7, $8 FROM user_vehicles v WHERE v.id = $9 ON CONFLICT (id) DO NOTHING`,
			sid("slog", fmt.Sprintf("%d", i)), s.daysAgo(l.daysAgo, 0, 0).Format("2006-01-02"), l.km, l.title, l.items, l.garage, l.cost, l.notes, sid("uveh", l.vkey))
	}
}

func (s *seeder) seedNotifications() {
	s.exec(`INSERT INTO admin_notifications (id, type, title, message, is_read, link_tab, created_at)
		SELECT md5('notif:order:' || o.id::text)::uuid, 'order', 'Đơn hàng mới ' || o.order_code || ' đang chờ xử lý',
			'Khách ' || o.customer_name || ' đặt đơn ' || o.total_amount || 'đ, thanh toán ' || o.payment_method || '.', false, 'orders', o.created_at
		FROM orders o WHERE o.status IN ('CHO_THANH_TOAN','DANG_XU_LY') ON CONFLICT (id) DO NOTHING`)
	s.exec(`INSERT INTO admin_notifications (id, type, title, message, is_read, link_tab, created_at)
		SELECT md5('notif:stock:' || p.id::text)::uuid, 'inventory', 'Cảnh báo tồn kho: ' || p.name,
			'Còn ' || p.stock_quantity || ' sản phẩm, ngưỡng tối thiểu ' || p.min_stock_threshold || '.', false, 'inventory', NOW() - interval '3 hours'
		FROM products p WHERE p.is_active AND p.stock_quantity <= p.min_stock_threshold ON CONFLICT (id) DO NOTHING`)
	s.exec(`INSERT INTO admin_notifications (id, type, title, message, is_read, link_tab, created_at)
		SELECT md5('notif:claim:' || c.id::text)::uuid, 'warranty', 'Yêu cầu bảo hành ' || c.rma_code || ' chờ duyệt',
			'Bảo hành ' || c.warranty_code || ' cần xử lý.', false, 'warranty', c.created_at
		FROM warranty_claims c WHERE c.status = 'PENDING_APPROVAL' ON CONFLICT (id) DO NOTHING`)
	s.exec(`INSERT INTO admin_notifications (id, type, title, message, is_read, link_tab, created_at)
		SELECT md5('notif:garage:' || g.id::text)::uuid, 'b2b', 'Hồ sơ đối tác ' || g.name || ' chờ duyệt',
			'Gara mới đăng ký tại ' || g.province || ', hạn mức đề xuất ' || g.credit_limit || 'đ.', false, 'b2b', g.created_at
		FROM b2b_garages g WHERE g.status = 'PENDING' ON CONFLICT (id) DO NOTHING`)
}

func (s *seeder) report() error {
	tables := []string{"users", "brands", "categories", "products", "product_tiers", "vehicles", "product_vehicle_compatibilities", "orders", "order_items",
		"order_status_history", "coupons", "b2b_garages", "warranties", "warranty_claims", "warranty_claim_history", "quote_requests", "support_conversations",
		"support_messages", "community_posts", "post_comments", "community_post_likes", "audit_logs", "admin_notifications", "user_vehicles", "vehicle_service_logs"}
	for _, t := range tables {
		var n int
		if err := s.pool.QueryRow(s.ctx, fmt.Sprintf(`SELECT COUNT(*) FROM %s`, t)).Scan(&n); err != nil {
			return fmt.Errorf("count %s: %w", t, err)
		}
		fmt.Printf("  %-34s %d\n", t, n)
	}
	return nil
}
