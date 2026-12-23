package main

import (
	"fmt"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

const seedPassword = "KhachHang2026@"

type person struct {
	key, name, email, phone, role, address string
	daysOld                                int
	active                                 bool
}

var customers = []person{
	{"c01", "Nguyễn Thị Lan Anh", "lananh.nguyen88@gmail.com", "0903456781", "CUSTOMER", "45 Nguyễn Thị Minh Khai, P. Bến Nghé, Q.1, TP.HCM", 120, true},
	{"c02", "Trần Minh Quân", "quan.tran.minh@gmail.com", "0912778345", "CUSTOMER", "128 Lê Văn Việt, P. Hiệp Phú, TP. Thủ Đức, TP.HCM", 96, true},
	{"c03", "Lê Hoàng Nam", "hoangnam.le91@gmail.com", "0937421906", "CUSTOMER", "22 Trần Phú, P. Điện Biên, Q. Ba Đình, Hà Nội", 88, true},
	{"c04", "Phạm Thanh Hằng", "hang.pham.thanh@gmail.com", "0978213654", "CUSTOMER", "310 Nguyễn Văn Linh, Q. Hải Châu, Đà Nẵng", 75, true},
	{"c05", "Võ Đức Thịnh", "thinh.vo.duc@gmail.com", "0986345127", "CUSTOMER", "17 Phạm Văn Đồng, P. Linh Tây, TP. Thủ Đức, TP.HCM", 66, true},
	{"c06", "Đặng Thu Trang", "trang.dang.thu@gmail.com", "0868912340", "CUSTOMER", "56 Lạch Tray, Q. Ngô Quyền, Hải Phòng", 58, true},
	{"c07", "Bùi Quốc Huy", "huy.bui.quoc@gmail.com", "0355671289", "CUSTOMER", "8 Hoàng Hoa Thám, P.6, Q. Bình Thạnh, TP.HCM", 49, true},
	{"c08", "Hoàng Gia Bảo", "giabao.hoang@gmail.com", "0944128765", "CUSTOMER", "91 Cầu Giấy, P. Quan Hoa, Q. Cầu Giấy, Hà Nội", 41, true},
	{"c09", "Ngô Phương Thảo", "thao.ngo.phuong@gmail.com", "0919284431", "CUSTOMER", "203 Ngô Quyền, P. An Hải Bắc, Q. Sơn Trà, Đà Nẵng", 33, true},
	{"c10", "Đỗ Văn Tài", "tai.do.van@gmail.com", "0702345918", "CUSTOMER", "14 Mậu Thân, P. An Hòa, Q. Ninh Kiều, Cần Thơ", 27, true},
	{"c11", "Lý Kim Ngân", "ngan.ly.kim@gmail.com", "0834419072", "CUSTOMER", "66 Võ Thị Sáu, P. Quyết Thắng, TP. Biên Hòa, Đồng Nai", 19, true},
	{"c12", "Dương Tuấn Kiệt", "kiet.duong.tuan@gmail.com", "0326778410", "CUSTOMER", "5 Điện Biên Phủ, P. Phú Hội, TP. Huế", 90, false},
}

var garageUsers = []person{
	{"g06", "Chủ gara Phan Minh Phát", "minhphat.garage@phutungotokv.vn", "0905118820", "GARAGE", "112 Nguyễn Hữu Thọ, Q. Cẩm Lệ, Đà Nẵng", 70, true},
	{"g07", "Quản lý Lâm Thành Đạt", "thanhdat.service@phutungotokv.vn", "0274388129", "GARAGE", "Số 9 Đại lộ Bình Dương, P. Phú Thọ, TP. Thủ Dầu Một, Bình Dương", 64, true},
	{"g08", "Chủ xưởng Trương Hải Âu", "haiau.cantho@phutungotokv.vn", "0292355671", "GARAGE", "27 Trần Hưng Đạo, Q. Ninh Kiều, Cần Thơ", 45, true},
}

func (s *seeder) seedUsers() error {
	hash, err := bcrypt.GenerateFromPassword([]byte(seedPassword), 12)
	if err != nil {
		return fmt.Errorf("hash seed password: %w", err)
	}
	for _, p := range append(append([]person{}, customers...), garageUsers...) {
		created := s.daysAgo(p.daysOld, 9, 15)
		s.exec(`INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
			ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, is_active = EXCLUDED.is_active`,
			sid("user", p.key), p.email, string(hash), p.name, p.phone, p.role, p.active, created)
	}
	return s.flush("users")
}

func userID(key string) uuid.UUID { return sid("user", key) }
