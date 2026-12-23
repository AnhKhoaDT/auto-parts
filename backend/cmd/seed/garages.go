package main

type garageSeed struct {
	code, name, manager, phone, address, tier, status, province, userKey string
	discount                                                             int
	limit                                                                int64
}

var newGarages = []garageSeed{
	{"KV-GAR-06", "Gara Ô Tô Minh Phát", "Phan Minh Phát", "0905118820", "112 Nguyễn Hữu Thọ, Q. Cẩm Lệ, Đà Nẵng", "SILVER", "ACTIVE", "Đà Nẵng", "g06", 12, 40000000},
	{"KV-GAR-07", "Trung Tâm Dịch Vụ Ô Tô Thành Đạt", "Lâm Thành Đạt", "0274388129", "Số 9 Đại lộ Bình Dương, TP. Thủ Dầu Một, Bình Dương", "GOLD", "SUSPENDED", "Bình Dương", "g07", 15, 20000000},
	{"KV-GAR-08", "Xưởng Dịch Vụ Hải Âu Cần Thơ", "Trương Hải Âu", "0292355671", "27 Trần Hưng Đạo, Q. Ninh Kiều, Cần Thơ", "SILVER", "PENDING", "Cần Thơ", "g08", 10, 25000000},
}

func (s *seeder) seedGarages() error {
	for _, g := range newGarages {
		s.exec(`INSERT INTO b2b_garages (id, code, name, manager_name, phone, address, tier, discount_percent, credit_limit, current_debt, status, province, user_id, created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$10,$11,$12,$13,$13)
			ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, status = EXCLUDED.status, credit_limit = EXCLUDED.credit_limit`,
			sid("garage", g.code), g.code, g.name, g.manager, g.phone, g.address, g.tier, g.discount, g.limit, g.status, g.province,
			userID(g.userKey), s.daysAgo(60, 10, 0))
	}
	s.exec(`UPDATE b2b_garages SET province = 'Hà Nội' WHERE code = 'KV-GAR-03' AND (province IS NULL OR province = '')`)
	return s.flush("b2b")
}
