package main

import (
	"fmt"
	"strings"
)

type brandSeed struct {
	slug, name, country string
	oem                 bool
}

var newBrands = []brandSeed{
	{"kyb", "KYB Japan", "Japan", true},
	{"castrol", "Castrol UK", "United Kingdom", false},
	{"gates", "Gates Belgium", "Belgium", false},
	{"valeo", "Valeo France", "France", true},
	{"mann", "Mann-Filter Germany", "Germany", true},
	{"philips", "Philips Netherlands", "Netherlands", false},
}

type partSeed struct {
	sku, oem, name, brand, cat, grade string
	retail, wholesale                 int64
	warranty, stock, minStock         int
	loc                               string
	fits                              []string
}

var newParts = []partSeed{
	{"BRK-TOY-04465-0K300", "04465-0K300", "Bộ Má Phanh Trước Toyota Genuine Hilux/Fortuner", "toyota", "BRK", "GENUINE", 1350000, 1120000, 12, 36, 8, "HCM-A2-K05", []string{"Toyota:Hilux", "Toyota:Fortuner"}},
	{"BRK-MOB-58101-C1A00", "58101-C1A00", "Bộ Má Phanh Trước Hyundai Mobis Accent/Creta", "mobis", "BRK", "OEM_GENUINE", 780000, 640000, 12, 52, 10, "HCM-A2-K06", []string{"Hyundai:Accent", "Hyundai:Creta"}},
	{"BRK-BOS-0986AB2312", "0986-AB2-312", "Má Phanh Sau Bosch Ceramic Mazda 3/CX-5", "bosch", "BRK", "AFTERMARKET_PREMIUM", 820000, 680000, 12, 41, 8, "HN-A2-K07", []string{"Mazda:Mazda 3", "Mazda:CX-5"}},
	{"BRK-BRM-P83124", "P 83 124", "Má Phanh Trước Brembo Honda CR-V", "brembo", "BRK", "AFTERMARKET_PREMIUM", 1290000, 1060000, 12, 18, 6, "HCM-A3-K02", []string{"Honda:CR-V", "Honda:CR-V e:HEV", "Honda:HR-V"}},
	{"BRK-BOS-0986VFE8", "0986-VF8-210", "Má Phanh Trước Bosch Ceramic VinFast VF 8/VF 9", "bosch", "BRK", "AFTERMARKET_PREMIUM", 1580000, 1310000, 12, 14, 6, "HCM-A3-K04", []string{"VinFast:VF 8", "VinFast:VF 9"}},
	{"ENG-NGK-BKR6E11", "BKR6E-11", "Bugi NGK Standard BKR6E-11", "ngk", "ENG", "GENUINE", 65000, 48000, 12, 320, 60, "HCM-B1-K02", []string{"Suzuki:Swift", "Suzuki:XL7", "Mitsubishi:Attrage", "Mitsubishi:Xpander"}},
	{"ENG-DEN-IK20TT", "90919-01210", "Bugi Iridium TT Denso IK20TT", "denso", "ENG", "OEM_GENUINE", 185000, 150000, 24, 210, 40, "HCM-B1-K09", []string{"Toyota:Camry", "Toyota:Innova Cross", "Toyota:Yaris Cross"}},
	{"ENG-MAN-C25114", "C 25 114", "Lọc Gió Động Cơ Mann-Filter C 25 114", "mann", "ENG", "OEM_GENUINE", 215000, 170000, 6, 96, 20, "HN-C3-K03", []string{"Hyundai:SantaFe", "Hyundai:Tucson", "Kia:Sportage"}},
	{"ENG-MAN-HU7008Z", "HU 7008 z", "Lọc Dầu Mann-Filter HU 7008 z", "mann", "ENG", "OEM_GENUINE", 195000, 155000, 6, 74, 15, "HN-C3-K05", []string{"BMW:320i / 330i (G20)", "BMW:X3 (G01)", "Mercedes-Benz:GLC 200 / 300"}},
	{"ENG-TOY-90915YZZD4", "90915-YZZD4", "Lọc Dầu Toyota Genuine Vios/Raize/Veloz", "toyota", "ENG", "GENUINE", 120000, 92000, 6, 180, 30, "HCM-C1-K01", []string{"Toyota:Vios", "Toyota:Raize", "Toyota:Veloz Cross"}},
	{"ENG-GAT-5PK1135", "5PK1135", "Dây Curoa Tổng Gates Micro-V 5PK1135", "gates", "ENG", "AFTERMARKET_PREMIUM", 340000, 270000, 12, 44, 10, "HCM-C2-K04", []string{"Ford:Ranger", "Ford:Everest"}},
	{"ENG-AIS-WPT200", "16100-0E010", "Bơm Nước Động Cơ Aisin WPT-200", "aisin", "ENG", "OEM", 1150000, 920000, 12, 9, 8, "HCM-C2-K07", []string{"Toyota:Innova Cross", "Toyota:Camry"}},
	{"SUS-KYB-341481", "E4301-EG13", "Giảm Xóc Sau KYB Excel-G Ford Ranger", "kyb", "SUS", "OEM_GENUINE", 1980000, 1640000, 12, 20, 6, "HN-A1-K08", []string{"Ford:Ranger", "Ford:Everest"}},
	{"SUS-TOY-48157-0K020", "48157-0K020", "Rotuyn Cân Bằng Toyota Genuine Fortuner/Hilux", "toyota", "SUS", "GENUINE", 480000, 390000, 12, 33, 8, "HCM-D2-K03", []string{"Toyota:Fortuner", "Toyota:Hilux"}},
	{"SUS-MOB-54830-D3000", "54830-D3000", "Rotuyn Lái Ngoài Hyundai Mobis Tucson/SantaFe", "mobis", "SUS", "OEM_GENUINE", 560000, 450000, 12, 27, 8, "HCM-D2-K05", []string{"Hyundai:Tucson", "Hyundai:SantaFe"}},
	{"SUS-AIS-SMT0K", "12361-0K010", "Cao Su Chân Máy Aisin Toyota Innova/Fortuner", "aisin", "SUS", "OEM", 890000, 730000, 12, 5, 6, "HCM-D2-K09", []string{"Toyota:Innova Cross", "Toyota:Fortuner"}},
	{"ELE-VAL-TG12S2", "TG12S2", "Máy Phát Điện Valeo 12V 120A Mazda CX-5", "valeo", "ELE", "OEM_GENUINE", 5900000, 5050000, 12, 6, 3, "HCM-E2-K01", []string{"Mazda:CX-5", "Mazda:Mazda 6"}},
	{"ELE-BOS-S455B", "0092S4E080", "Ắc Quy Bosch S4 12V 55Ah Honda City/Toyota Vios", "bosch", "ELE", "OEM", 1980000, 1690000, 12, 22, 6, "HCM-E1-K04", []string{"Honda:City", "Toyota:Vios", "Toyota:Yaris Cross"}},
	{"ELE-DEN-IGNCAMRY", "90919-02258", "Mô-bin Sườn Denso Toyota Camry 2.5Q", "denso", "ELE", "OEM_GENUINE", 1120000, 930000, 12, 15, 5, "HCM-E2-K06", []string{"Toyota:Camry", "Lexus:ES 250 / 300h"}},
	{"ELE-VAL-AC815", "88450-0K010", "Dàn Nóng Điều Hòa Valeo Mazda 3", "valeo", "ELE", "OEM_GENUINE", 3650000, 3100000, 12, 4, 3, "HN-E1-K02", []string{"Mazda:Mazda 3", "Mazda:CX-3"}},
	{"OIL-CAS-EDGE5W30", "15669E", "Dầu Động Cơ Castrol Edge 5W-30 SN (4L)", "castrol", "OIL", "AFTERMARKET_PREMIUM", 1150000, 940000, 6, 140, 24, "HCM-F1-K02", []string{"Toyota:Vios", "Toyota:Camry", "Honda:City", "Honda:Civic e:HEV", "Mazda:Mazda 3", "Kia:Seltos"}},
	{"OIL-MOT-6100-10W40", "MT6100-10W40", "Dầu Động Cơ Motul 6100 Synergie+ 10W-40 (4L)", "motul", "OIL", "AFTERMARKET_PREMIUM", 720000, 590000, 6, 95, 20, "HCM-F1-K04", []string{"Mitsubishi:Xpander", "Suzuki:XL7", "Suzuki:Swift", "Toyota:Raize"}},
	{"OIL-MOT-ATFMULTI1L", "MT-ATF-1L", "Dầu Hộp Số Tự Động Motul Multi ATF (1L)", "motul", "OIL", "AFTERMARKET_PREMIUM", 235000, 190000, 6, 8, 12, "HCM-F1-K06", []string{"Toyota:Camry", "Honda:CR-V", "Mazda:CX-5", "Hyundai:Tucson"}},
	{"OIL-CAS-RADICOOL4L", "CAS-RC-4L", "Nước Làm Mát Castrol Radicool Si OAT (4L)", "castrol", "OIL", "AFTERMARKET_PREMIUM", 285000, 225000, 6, 64, 15, "HCM-F2-K01", []string{"Toyota:Fortuner", "Ford:Ranger", "Isuzu:D-Max", "Mitsubishi:Triton"}},
	{"BDY-BOS-AEROTWIN2416", "3397118557", "Cặp Gạt Mưa Bosch Aerotwin 24\"/16\"", "bosch", "BDY", "AFTERMARKET_PREMIUM", 420000, 335000, 6, 85, 20, "HCM-G1-K01", []string{"Toyota:Vios", "Honda:City", "Mazda:Mazda 2", "Kia:Seltos"}},
	{"BDY-PHI-ULTINONH4", "12342ULX2", "Bóng Đèn Pha LED Philips Ultinon Essential H4 (Cặp)", "philips", "BDY", "AFTERMARKET_PREMIUM", 1350000, 1090000, 12, 30, 8, "HN-G1-K04", []string{"Mitsubishi:Xpander", "Kia:Seltos", "Suzuki:XL7"}},
	{"BDY-MOB-92401-J9000", "92401-J9000", "Đèn Hậu Trái Hyundai Mobis Accent", "mobis", "BDY", "GENUINE", 2250000, 1890000, 12, 7, 4, "HCM-G2-K03", []string{"Hyundai:Accent"}},
	{"ELE-MAN-CUK2243", "CUK 2243", "Lọc Gió Điều Hòa Than Hoạt Tính Mann-Filter CUK 2243", "mann", "ELE", "OEM_GENUINE", 260000, 205000, 6, 58, 12, "HN-E1-K07", []string{"VinFast:VF 5 Plus", "VinFast:VF 6", "VinFast:VF 8", "VinFast:VF e34"}},
}

var existingFits = map[string][]string{
	"BRK-DEN-04465":     {"Toyota:Vios", "Toyota:Yaris Cross", "Toyota:Raize"},
	"ENG-DEN-SC20HR11":  {"Toyota:Vios", "Toyota:Corolla Cross", "Toyota:Camry"},
	"ENG-BOS-AF3018":    {"Toyota:Vios", "Honda:City", "Hyundai:Accent"},
	"SUS-KYB-333338":    {"Toyota:Vios", "Toyota:Yaris Cross"},
	"ELE-DEN-10S11C":    {"Toyota:Vios", "Toyota:Corolla Cross"},
	"BRK-BRM-09A532":    {"Toyota:Vios", "Toyota:Camry", "Honda:Civic e:HEV"},
	"ENG-NGK-ILZKAR8":   {"Toyota:Corolla Cross", "Mazda:Mazda 3", "Honda:City"},
	"CLT-AIS-WPT190":    {"Honda:City", "Honda:Civic e:HEV", "Honda:BR-V"},
	"BOD-MOB-92101":     {"Hyundai:Accent", "Hyundai:Creta"},
	"SUS-TOY-48068":     {"Toyota:Fortuner", "Toyota:Hilux", "Toyota:Innova Cross"},
	"ELE-BOS-AGM70":     {"Ford:Ranger", "Ford:Everest", "Mazda:CX-5"},
	"OIL-MOT-8100-5W30": {"Toyota:Camry", "Mazda:CX-5", "Honda:CR-V", "Hyundai:Tucson", "Kia:Sportage"},
}

func (s *seeder) seedCatalog() error {
	for _, b := range newBrands {
		s.exec(`INSERT INTO brands (id, name, slug, country, logo_url, is_oem) VALUES ($1,$2,$3,$4,$5,$6)
			ON CONFLICT (slug) DO NOTHING`, sid("brand", b.slug), b.name, b.slug, b.country, "/brands/"+b.slug+".svg", b.oem)
	}
	s.exec(`UPDATE products SET brand_id = (SELECT id FROM brands WHERE slug='kyb') WHERE sku = 'SUS-KYB-333338'`)
	s.exec(`UPDATE products SET name = 'Cặp Phuộc Nhún Giảm Xóc Trước KYB Excel-G Gas' WHERE sku = 'SUS-KYB-333338'`)
	for _, p := range newParts {
		s.exec(`INSERT INTO products (id, oem_number, sku, name, slug, brand_id, category_id, grade, retail_price, wholesale_price,
				stock_quantity, warranty_months, description, is_active, min_stock_threshold, warehouse_location, original_price,
				created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,(SELECT id FROM brands WHERE slug=$6),(SELECT id FROM categories WHERE code=$7),$8,$9,$10,
				$11,$12,$13,true,$14,$15,$16,$17,$17)
			ON CONFLICT (seller_id, sku) DO UPDATE SET name = EXCLUDED.name, retail_price = EXCLUDED.retail_price,
				wholesale_price = EXCLUDED.wholesale_price, description = EXCLUDED.description`,
			sid("product", p.sku), p.oem, p.sku, p.name, strings.ToLower(p.sku), p.brand, p.cat, p.grade, p.retail, p.wholesale,
			p.stock, p.warranty, describe(p), p.minStock, p.loc, p.retail*115/100, s.daysAgo(100, 10, 0))
	}
	s.exec(`UPDATE products SET description = 'Phụ tùng ' || lower(name) || ' mã OEM ' || oem_number || ', nhập chính ngạch, kèm tem bảo hành điện tử.'
		WHERE description IS NULL OR description = ''`)
	if err := s.flush("catalog"); err != nil {
		return err
	}
	return s.seedTiers()
}

func describe(p partSeed) string {
	return fmt.Sprintf("%s. Mã OEM %s, bảo hành %d tháng, kiểm tra tương thích theo đời xe trước khi giao. Lắp đặt tại gara đối tác toàn quốc.", p.name, p.oem, p.warranty)
}

// seedTiers gives every product without tiers three price tiers and re-syncs product stock from tiers.
func (s *seeder) seedTiers() error {
	rows, err := s.pool.Query(s.ctx, `SELECT id, retail_price, wholesale_price, stock_quantity, warranty_months FROM products
		WHERE NOT EXISTS (SELECT 1 FROM product_tiers t WHERE t.product_id = products.id)`)
	if err != nil {
		return fmt.Errorf("products without tiers: %w", err)
	}
	type pr struct {
		id                [16]byte
		retail, wholesale int64
		stock, warranty   int
	}
	var list []pr
	for rows.Next() {
		var p pr
		if err := rows.Scan(&p.id, &p.retail, &p.wholesale, &p.stock, &p.warranty); err != nil {
			rows.Close()
			return fmt.Errorf("scan product: %w", err)
		}
		list = append(list, p)
	}
	rows.Close()
	for _, p := range list {
		defs := []struct {
			key, name, badge, durability string
			rn, rd, share, extra         int
		}{
			{"GENUINE", "Chính Hãng (Genuine)", "Nguyên bản hãng xe", "Tuổi thọ tối đa theo tiêu chuẩn hãng", 150, 100, 25, 0},
			{"OEM_GENUINE", "OEM Cung Ứng Hãng (Khuyên Dùng)", "Khuyên dùng", "Tương đương chính hãng, giá hợp lý", 100, 100, 45, 0},
			{"AFTERMARKET_PREMIUM", "Thay Thế Tiết Kiệm (Aftermarket)", "Tiết kiệm", "Phù hợp nhu cầu di chuyển phổ thông", 65, 100, 30, 0},
		}
		for i, d := range defs {
			stock := p.stock * d.share / 100
			if stock == 0 && p.stock > 0 {
				stock = 1
			}
			wsp := p.wholesale * int64(d.rn) / 100
			s.exec(`INSERT INTO product_tiers (id, product_id, tier_key, name, badge, brand_name, country, retail_price, wholesale_price,
					original_price, stock_quantity, warranty_months, durability, description, is_recommended, sort_order)
				VALUES ($1,$2,$3,$4,$5,'', '', $6,$7,$8,$9,$10,$11,$12,$13,$14)
				ON CONFLICT DO NOTHING`,
				sid("tier", fmt.Sprintf("%x:%s", p.id, d.key)), p.id, d.key, d.name, d.badge, roundK(p.retail*int64(d.rn)/100), roundK(wsp),
				roundK(p.retail*int64(d.rn)/100*115/100), stock, p.warranty, d.durability, d.name, d.key == "OEM_GENUINE", i)
		}
	}
	return s.flush("tiers")
}

func roundK(v int64) int64 { return (v + 500) / 1000 * 1000 }
