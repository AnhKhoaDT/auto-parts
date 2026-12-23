package main

import (
	"encoding/json"
	"time"
)

type quoteSeed struct {
	code, garage, phone, vehicle, parts, status, reply, userKey string
	daysAgo, replyAfterHours                                    int
	urgent                                                      bool
}

var quoteSeeds = []quoteSeed{
	{"QUOTE-2026-2103", "Gara Ô Tô Minh Phát", "0905118820", "Toyota Fortuner 2.4L 2019", "1. Má phanh trước Toyota Genuine — SL: 4 bộ\n2. Rotuyn cân bằng — SL: 8 cái", "PENDING", "", "g06", 0, 0, true},
	{"QUOTE-2026-2087", "Gara AutoCare Tân Bình", "0973333217", "Hyundai Accent 1.4 AT 2021", "1. Đèn hậu trái Mobis — SL: 2\n2. Má phanh trước Mobis — SL: 6 bộ", "PENDING", "", "", 1, 0, false},
	{"QUOTE-2026-2064", "Xưởng Dịch Vụ Auto Spa Hà Nội", "0918888920", "Mazda CX-5 2.0 Premium 2020", "1. Máy phát Valeo 12V 120A — SL: 1\n2. Má phanh sau Bosch — SL: 2 bộ", "REPLIED", "Báo giá sỉ: Máy phát Valeo 5.050.000đ/cái, má phanh sau Bosch 680.000đ/bộ. Có sẵn kho Hà Nội, giao trong ngày.", "", 3, 5, true},
	{"QUOTE-2026-2031", "Garage Ô Tô Quang Vũ", "0909999112", "Ford Ranger Wildtrak 2.0 Bi-Turbo 2022", "1. Giảm xóc sau KYB Excel-G — SL: 4\n2. Dây curoa tổng Gates — SL: 3\n3. Nước làm mát Castrol 4L — SL: 12", "REPLIED", "Báo giá: KYB 1.640.000đ/cái, dây curoa 270.000đ/sợi, nước làm mát 225.000đ/can. Miễn phí vận chuyển nội thành.", "", 6, 3, false},
	{"QUOTE-2026-2012", "Trung Tâm Chăm Sóc Xe CarPro Sài Gòn", "0937777554", "VinFast VF 8 Plus 2023", "1. Má phanh trước VF 8 — SL: 3 bộ\n2. Lọc gió điều hòa Mann CUK 2243 — SL: 10", "CLOSED", "Báo giá: má phanh Bosch 1.310.000đ/bộ, lọc gió điều hòa 205.000đ/cái. Khách đã chốt đơn.", "", 9, 2, false},
	{"QUOTE-2026-1975", "Gara Hải Âu Cần Thơ", "0292355671", "Mitsubishi Xpander 2022", "1. Dầu Motul 6100 10W-40 — SL: 20 can\n2. Bugi NGK BKR6E — SL: 40", "REPLIED", "Báo giá: dầu Motul 590.000đ/can, bugi NGK 48.000đ/cái. Đơn trên 5 triệu tặng kèm 2 lọc dầu.", "", 12, 6, false},
	{"QUOTE-2026-1940", "Nguyễn Thị Lan Anh", "0903456781", "Honda CR-V L 2021", "Bộ má phanh trước Brembo, cặp gạt mưa Bosch", "CLOSED", "Báo giá: má phanh Brembo 1.290.000đ/bộ, gạt mưa Bosch 420.000đ/cặp. Báo giá hết hạn sau 7 ngày, chưa nhận được phản hồi.", "c01", 16, 8, false},
	{"QUOTE-2026-1911", "Gara Ô Tô Minh Phát", "0905118820", "Toyota Innova Cross 2023", "Bơm nước Aisin WPT-200, cao su chân máy Aisin", "REPLIED", "Báo giá: bơm nước 920.000đ/cái, cao su chân máy 730.000đ/cái, tồn kho hiện còn ít, đặt trước 1 ngày.", "g06", 20, 4, true},
	{"QUOTE-2026-1872", "Trần Minh Quân", "0912778345", "Kia Seltos 1.4 Turbo 2022", "Bóng đèn LED Philips H4, gạt mưa", "PENDING", "", "c02", 2, 0, false},
}

func (s *seeder) seedQuotes() error {
	for _, q := range quoteSeeds {
		created := s.daysAgo(q.daysAgo, 9+len(q.code)%5, (q.daysAgo*7)%60)
		if created.After(s.now) {
			created = s.now.Add(-3 * time.Hour)
		}
		var replied *time.Time
		if q.reply != "" {
			t := created.Add(time.Duration(q.replyAfterHours) * time.Hour)
			replied = &t
		}
		userKey := q.userKey
		if userKey == "" {
			userKey = guessQuoteUser(q.garage)
		}
		var user any
		if userKey != "" {
			user = userID(userKey)
		}
		images, _ := json.Marshal([]string{})
		if q.urgent {
			images, _ = json.Marshal(claimMedia[:2])
		}
		updated := created
		if replied != nil {
			updated = *replied
		}
		s.exec(`INSERT INTO quote_requests (id, code, garage_name, phone, vehicle_info, part_list, is_urgent, image_urls, status, admin_reply, replied_at, user_id, created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (code) DO NOTHING`,
			sid("quote", q.code), q.code, q.garage, q.phone, q.vehicle, q.parts, q.urgent, images, q.status, nullable(q.reply), replied, user, created, updated)
	}
	s.exec(`UPDATE quote_requests SET vehicle_info = 'VinFast VF 3 Eco 2024' WHERE code = 'QUOTE-2026-1737' AND vehicle_info = 'VinFast VF3'`)
	s.exec(`UPDATE quote_requests SET garage_name = 'Trần Anh Khoa' WHERE code = 'QUOTE-2026-1737' AND garage_name = 'Anh Khoa'`)
	return s.flush("quotes")
}

func nullable(v string) any {
	if v == "" {
		return nil
	}
	return v
}

func guessQuoteUser(garage string) string {
	m := map[string]string{"Gara Hải Âu Cần Thơ": "g08"}
	if k, ok := m[garage]; ok {
		return k
	}
	return ""
}
