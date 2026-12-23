package main

import "fmt"

type postSeed struct {
	slug, title, excerpt, content, category, author string
	daysAgo, views                                  int
	published                                       bool
	skus                                            []string
}

var postSeeds = []postSeed{
	{"khi-nao-nen-thay-dau-dong-co-xe-xang", "Khi nào nên thay dầu động cơ xe xăng: theo km hay theo thời gian?",
		"Hãng xe thường khuyến cáo 5.000-10.000 km hoặc 6 tháng, nhưng điều kiện đường phố đông đúc làm rút ngắn chu kỳ đáng kể.",
		"Dầu động cơ xuống cấp theo cả quãng đường và thời gian. Xe thường xuyên chạy dịch vụ, kẹt xe nội thành hoặc chạy quãng ngắn nên thay sớm ở mốc 5.000 km.\n\nVới dầu bán tổng hợp 10W-40, mốc an toàn là 6.000-7.000 km. Dầu tổng hợp toàn phần 5W-30 có thể kéo dài tới 10.000 km nếu chạy đường trường. Luôn thay lọc dầu cùng lúc để tránh cặn bẩn trộn vào dầu mới.",
		"BAO_DUONG", "Kỹ Sư Trần Văn Hưng (KV Tech)", 34, 1286, true, []string{"OIL-CAS-EDGE5W30", "OIL-MOT-6100-10W40", "ENG-TOY-90915YZZD4"}},
	{"dau-hieu-giam-xoc-bi-hong-tren-ford-ranger", "Năm dấu hiệu giảm xóc Ford Ranger đã xuống cấp cần thay sớm",
		"Xe bị nhún nhiều sau ổ gà, nghiêng mạnh khi vào cua hoặc lốp mòn không đều là các dấu hiệu thường gặp.",
		"Ranger thường xuyên chở tải nặng nên giảm xóc sau xuống cấp nhanh hơn xe con. Dấu hiệu rõ nhất là thân xe còn nhún 2-3 nhịp sau khi qua gờ giảm tốc.\n\nNếu thấy dầu rò quanh ty giảm xóc hoặc nghe tiếng cốc cốc ở gầm, nên thay cả cặp để hai bên cân bằng. Nên kiểm tra thêm rotuyn và cao su càng A trong cùng lần bảo dưỡng.",
		"KY_THUAT", "Chủ xưởng Lê Quang Vũ", 28, 942, true, []string{"SUS-KYB-341481", "SUS-TOY-48157-0K020"}},
	{"bao-duong-he-thong-dieu-hoa-truoc-mua-nang-nong", "Bảo dưỡng điều hòa ô tô trước mùa nắng nóng: vệ sinh dàn lạnh và thay lọc gió",
		"Điều hòa kém mát, có mùi hôi khi bật là hai lỗi phổ biến nhất sau mùa mưa, thường do lọc gió cabin và dàn lạnh bám bẩn.",
		"Nên thay lọc gió điều hòa mỗi 10.000-15.000 km. Lọc than hoạt tính giúp hấp thụ mùi và bụi mịn PM2.5, đặc biệt hữu ích khi di chuyển trong thành phố.\n\nNếu gió ra yếu dù đã thay lọc, hãy kiểm tra gas lạnh và dàn nóng. Không tự nạp gas khi chưa đo áp suất vì dễ làm hỏng lốc lạnh.",
		"BAO_DUONG", "Ban Kỹ Thuật Phụ Tùng Ô Tô KV", 21, 758, true, []string{"ELE-MAN-CUK2243", "ELE-DEN-10S11C", "ELE-VAL-AC815"}},
	{"xe-dien-vinfast-co-can-thay-ma-phanh-khong", "Xe điện VinFast có cần thay má phanh thường xuyên không?",
		"Nhờ phanh tái sinh, má phanh xe điện mòn chậm hơn xe xăng, nhưng đĩa phanh dễ rỉ do ít được sử dụng.",
		"Với VF 8 và VF 9, má phanh có thể đi được 60.000-80.000 km nếu chủ yếu dùng phanh tái sinh. Tuy vậy nên kiểm tra mỗi 20.000 km vì bề mặt đĩa dễ đóng gỉ khi để xe lâu.\n\nKhi thay, ưu tiên má phanh gốm ceramic ít bụi và êm. Kiểm tra dầu phanh sau mỗi 2 năm bất kể quãng đường.",
		"XE_DIEN", "Ban Kỹ Thuật Phụ Tùng Ô Tô KV", 15, 1104, true, []string{"BRK-BOS-0986VFE8", "ELE-MAN-CUK2243"}},
	{"bugi-iridium-co-dang-tien-khong", "Bugi Iridium có thực sự đáng tiền so với bugi thường?",
		"Bugi Iridium đắt gấp 3-4 lần nhưng bền gấp 4-5 lần, đánh lửa ổn định và tiết kiệm nhiên liệu nhẹ.",
		"Bugi thường cần thay mỗi 20.000-30.000 km, trong khi Iridium kéo dài 80.000-100.000 km. Tính theo tổng chi phí vòng đời, chênh lệch không quá lớn và đỡ phải mở nắp máy nhiều lần.\n\nLưu ý chọn đúng khe hở bugi theo hãng xe. Xe đã chạy trên 150.000 km nên kiểm tra thêm bô-bin trước khi đổi sang bugi Iridium.",
		"KY_THUAT", "Kỹ Sư Trần Văn Hưng (KV Tech)", 12, 689, true, []string{"ENG-DEN-IK20TT", "ENG-NGK-BKR6E11", "ENG-DEN-SC20HR11"}},
	{"uu-dai-bao-duong-cuoi-nam-giam-15-phan-tram", "Ưu đãi bảo dưỡng cuối năm: giảm 15% tối đa 300.000đ với mã BAODUONG15",
		"Áp dụng cho đơn từ 800.000đ gồm dầu nhớt, lọc và má phanh. Số lượng mã có hạn, hết hạn sau 20 ngày.",
		"Chương trình áp dụng cho khách lẻ và gara đối tác khi đặt trực tuyến. Mã giảm 15%, tối đa 300.000đ cho mỗi đơn, mỗi tài khoản dùng một lần.\n\nĐơn từ 1.000.000đ được miễn phí vận chuyển nội thành. Xem điều kiện chi tiết tại trang giỏ hàng.",
		"KHUYEN_MAI", "Ban Kỹ Thuật Phụ Tùng Ô Tô KV", 5, 412, true, []string{"OIL-CAS-EDGE5W30", "BRK-DEN-04465"}},
	{"cach-doc-ma-oem-va-tra-cuu-phu-tung-theo-vin", "Cách đọc mã OEM và tra cứu phụ tùng chính xác theo số VIN",
		"Số VIN 17 ký tự cho biết đời xe, động cơ và nhà máy, giúp loại trừ sai mã phụ tùng khi đặt hàng.",
		"Ký tự thứ 10 của VIN là năm sản xuất, ký tự 4-8 mô tả dòng xe và động cơ. Khi nhập VIN, hệ thống đối chiếu với ma trận tương thích để chỉ hiển thị phụ tùng lắp vừa.\n\nMã OEM là mã gốc của hãng xe; hàng thay thế cùng chất lượng thường ghi kèm mã tương đương. Nếu nghi ngờ, hãy gửi ảnh tem phụ tùng cho tư vấn viên.",
		"KY_THUAT", "Ban Kỹ Thuật Phụ Tùng Ô Tô KV", 40, 1534, true, []string{}},
	{"huong-dan-quy-trinh-bao-hanh-doi-tra-rma", "Hướng dẫn quy trình bảo hành đổi trả RMA (bản nháp)",
		"Các bước gửi yêu cầu, duyệt, vận chuyển về kho, kiểm tra và hoàn tất bảo hành điện tử.",
		"Bản nháp đang chờ phòng kỹ thuật rà soát trước khi đăng công khai. Quy trình gồm 7 bước từ gửi yêu cầu có ảnh lỗi, duyệt, nhận hàng, kiểm tra đến trả hàng hoặc đổi mới.",
		"KY_THUAT", "Ban Kỹ Thuật Phụ Tùng Ô Tô KV", 1, 0, false, []string{}},
}

type commentSeed struct {
	post, key, author, role, content string
	daysAfter                        int
	hidden                           bool
	reply                            int
}

var commentSeeds = []commentSeed{
	{"khi-nao-nen-thay-dau-dong-co-xe-xang", "p1c1", "Nguyễn Thị Lan Anh", "CUSTOMER", "Xe mình chạy Grab nội thành thì nên thay mốc 5.000 km đúng không ạ?", 1, false, -1},
	{"khi-nao-nen-thay-dau-dong-co-xe-xang", "p1c2", "Kỹ Thuật Viên KV", "ADMIN", "Đúng rồi chị, xe dịch vụ kẹt xe nhiều nên thay ở 5.000 km kèm lọc dầu là an toàn nhất ạ.", 1, false, 0},
	{"khi-nao-nen-thay-dau-dong-co-xe-xang", "p1c3", "Gara Ô Tô Minh Phát", "GARAGE", "Gara mình thấy dầu tổng hợp 5W-30 chạy đường trường 8.000 km vẫn ổn, nhưng đi phố thì nên rút ngắn.", 3, false, -1},
	{"dau-hieu-giam-xoc-bi-hong-tren-ford-ranger", "p2c1", "Bùi Quốc Huy", "CUSTOMER", "Xe mình đi 90.000 km, nhún nhiều khi chở nặng. Thay KYB cả bốn bánh hết khoảng bao nhiêu vậy?", 2, false, -1},
	{"dau-hieu-giam-xoc-bi-hong-tren-ford-ranger", "p2c2", "Chủ xưởng Lê Quang Vũ", "GARAGE", "Giảm xóc sau KYB Excel-G khoảng 1,64 triệu/cái giá sỉ. Anh ghé xưởng mình kiểm tra trước nhé.", 2, false, 0},
	{"bao-duong-he-thong-dieu-hoa-truoc-mua-nang-nong", "p3c1", "Phạm Thanh Hằng", "CUSTOMER", "Lọc gió điều hòa của Mazda CX-5 thay bao lâu một lần vậy ạ?", 1, false, -1},
	{"bao-duong-he-thong-dieu-hoa-truoc-mua-nang-nong", "p3c2", "Spam Link", "CUSTOMER", "Mua hàng giá rẻ tại website khác, bấm vào link để nhận quà.", 2, true, -1},
	{"xe-dien-vinfast-co-can-thay-ma-phanh-khong", "p4c1", "Hoàng Gia Bảo", "CUSTOMER", "Mình dùng VF 8 được 25.000 km, kiểm tra đĩa phanh thấy hơi rỉ mép. Có sao không?", 1, false, -1},
	{"xe-dien-vinfast-co-can-thay-ma-phanh-khong", "p4c2", "Kỹ Thuật Viên KV", "ADMIN", "Rỉ bề mặt nhẹ là bình thường, chạy vài lần phanh dứt khoát sẽ sạch. Nếu rỉ sâu thì nên mài hoặc thay đĩa anh nhé.", 1, false, 0},
	{"bugi-iridium-co-dang-tien-khong", "p5c1", "Đỗ Văn Tài", "CUSTOMER", "Cảm ơn bài viết, mình đã đổi sang Iridium cho Camry và thấy máy êm hơn hẳn.", 2, false, -1},
	{"cach-doc-ma-oem-va-tra-cuu-phu-tung-theo-vin", "p7c1", "Ngô Phương Thảo", "CUSTOMER", "Hướng dẫn rất rõ ràng, mình tra đúng mã cho Kia Seltos ngay lần đầu.", 3, false, -1},
}

func (s *seeder) seedCommunity() error {
	for _, p := range postSeeds {
		created := s.daysAgo(p.daysAgo, 9, 30)
		s.exec(`INSERT INTO community_posts (id, title, slug, excerpt, content, category, recommended_product_ids, author_name, views_count, is_published, created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,$6,COALESCE((SELECT array_agg(id) FROM products WHERE sku = ANY($7)), '{}'),$8,$9,$10,$11,$11)
			ON CONFLICT (slug) DO UPDATE SET excerpt = EXCLUDED.excerpt, content = EXCLUDED.content, recommended_product_ids = EXCLUDED.recommended_product_ids`,
			sid("post", p.slug), p.title, p.slug, p.excerpt, p.content, p.category, p.skus, p.author, p.views, p.published, created)
	}
	s.exec(`UPDATE community_posts SET views_count = 874 WHERE slug = 'khi-nao-can-thay-ma-phanh-ceramic-toyota-vios' AND views_count = 0`)
	s.exec(`UPDATE community_posts SET views_count = 1342 WHERE slug = 'bao-duong-dinh-ky-xe-dien-vinfast-vf5-vf8' AND views_count = 0`)
	if err := s.flush("posts"); err != nil {
		return err
	}
	s.seedComments()
	s.seedLikes()
	return s.flush("community")
}

func (s *seeder) seedComments() {
	for i, c := range commentSeeds {
		var parent any
		if c.reply >= 0 {
			parent = sid("comment", commentSeeds[c.reply].key)
		}
		s.exec(`INSERT INTO post_comments (id, post_id, author_name, author_role, content, is_hidden, created_at, parent_id)
			SELECT $1, p.id, $2, $3, $4, $5, p.created_at + make_interval(days => $6, mins => $7), $8 FROM community_posts p WHERE p.slug = $9
			ON CONFLICT (id) DO NOTHING`, sid("comment", c.key), c.author, c.role, c.content, c.hidden, c.daysAfter, 20+i*17, parent, c.post)
	}
	s.exec(`UPDATE post_comments pc SET user_id = u.id FROM users u WHERE pc.user_id IS NULL AND pc.author_role = 'CUSTOMER' AND pc.author_name = u.full_name`)
}

func (s *seeder) seedLikes() {
	voters := []string{"c01", "c02", "c03", "c04", "c05", "c06", "c07", "c08", "c09", "c10", "c11"}
	for pi, p := range postSeeds {
		if !p.published {
			continue
		}
		n := 3 + (pi*5)%8
		for v := 0; v < n && v < len(voters); v++ {
			uid := userID(voters[(v+pi)%len(voters)])
			s.exec(`INSERT INTO community_post_likes (id, post_id, visitor_key, user_id, created_at)
				SELECT $1, id, $2, $3, created_at + interval '2 hours' FROM community_posts WHERE slug = $4 ON CONFLICT DO NOTHING`,
				sid("plike", fmt.Sprintf("%s:%d", p.slug, v)), "user:"+uid.String(), uid, p.slug)
		}
	}
	for ci, c := range commentSeeds {
		if c.hidden || ci%2 == 1 {
			continue
		}
		uid := userID(voters[ci%len(voters)])
		s.exec(`INSERT INTO community_comment_likes (id, comment_id, visitor_key, user_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
			sid("clike", c.key), sid("comment", c.key), "user:"+uid.String(), uid)
	}
}
