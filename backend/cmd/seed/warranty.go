package main

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

var claimMedia = []string{
	"https://pub-0051c06ddac04697b4a076e559e47a81.r2.dev/quotes/20261212-5cdd9083.webp",
	"https://pub-0051c06ddac04697b4a076e559e47a81.r2.dev/quotes/20261212-8662ce14.webp",
	"https://pub-0051c06ddac04697b4a076e559e47a81.r2.dev/quotes/20261212-310529a6.png",
}

func (s *seeder) seedWarranties() error {
	s.exec(`INSERT INTO warranties (id, warranty_code, order_id, order_item_id, order_code, user_id, product_id, part_name, oem_number, brand_name,
			warranty_months, status, vehicle_model, license_plate, vin, odometer_km, installed_garage, activated_at, expires_at, created_at, updated_at, quantity)
		SELECT md5('warranty:' || oi.id::text)::uuid,
			'KV-WAR-' || to_char(o.created_at, 'YYYY') || '-' || upper(left(replace(oi.id::text, '-', ''), 8)),
			o.id, oi.id, o.order_code, o.user_id, oi.product_id, oi.product_name, oi.oem_number, b.name,
			COALESCE(t.warranty_months, p.warranty_months),
			CASE WHEN o.status = 'DA_HUY' THEN 'VOIDED'
			     WHEN h.created_at + make_interval(months => COALESCE(t.warranty_months, p.warranty_months)) < NOW() THEN 'EXPIRED'
			     ELSE 'ACTIVE' END,
			o.vin_note,
			CASE WHEN o.garage_id IS NULL AND o.vin_note <> '' THEN
				(ARRAY['51','59','29','30','43','61','65'])[1 + abs(hashtext(o.order_code)) % 7] || (ARRAY['A','F','G','H','K','L','M'])[1 + abs(hashtext(o.order_code || 'p')) % 7]
				|| '-' || lpad((abs(hashtext(o.order_code || 'n')) % 1000)::text, 3, '0') || '.' || lpad((abs(hashtext(o.order_code || 'm')) % 100)::text, 2, '0')
			ELSE '' END,
			'', CASE WHEN o.vin_note <> '' THEN (6000 + abs(hashtext(o.order_code || 'k')) % 90000)::text ELSE '' END,
			CASE WHEN o.garage_id IS NOT NULL THEN o.customer_name ELSE '' END,
			CASE WHEN o.status = 'HOAN_THANH' THEN h.created_at END,
			CASE WHEN o.status = 'HOAN_THANH' THEN h.created_at + make_interval(months => COALESCE(t.warranty_months, p.warranty_months)) END,
			o.created_at, COALESCE(h.created_at, o.updated_at), oi.quantity
		FROM order_items oi
		JOIN orders o ON o.id = oi.order_id
		JOIN products p ON p.id = oi.product_id
		JOIN brands b ON b.id = p.brand_id
		LEFT JOIN product_tiers t ON t.id = oi.tier_id
		LEFT JOIN order_status_history h ON h.order_id = o.id AND h.status = 'HOAN_THANH'
		WHERE o.status IN ('HOAN_THANH', 'DA_HUY')
		  AND NOT EXISTS (SELECT 1 FROM warranties w WHERE w.order_item_id = oi.id)`)
	s.exec(`UPDATE warranties w SET user_id = o.user_id FROM orders o WHERE w.order_id = o.id AND w.user_id IS NULL`)
	if err := s.flush("warranties"); err != nil {
		return err
	}
	return s.seedClaims()
}

type claimPlan struct {
	status, defect, resolution string
	path                       []string
}

var claimPlans = []claimPlan{
	{"PENDING_APPROVAL", "MANUFACTURING_DEFECT", "", []string{"PENDING_APPROVAL"}},
	{"PENDING_APPROVAL", "FITMENT_ISSUE", "", []string{"PENDING_APPROVAL"}},
	{"APPROVED_WAIT_SHIP", "NO_POWER_OR_SIGNAL", "", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP"}},
	{"IN_TRANSIT_TO_HUB", "LEAKAGE_OR_PRESSURE", "", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB"}},
	{"RECEIVED_INSPECTING", "MANUFACTURING_DEFECT", "", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING"}},
	{"QUOTE_PENDING", "OTHER", "REPAIR", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING", "QUOTE_PENDING"}},
	{"REPLACING", "MANUFACTURING_DEFECT", "REPLACEMENT", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING", "REPLACING"}},
	{"SHIPPING_BACK", "NO_POWER_OR_SIGNAL", "REPLACEMENT", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING", "REPLACING", "SHIPPING_BACK"}},
	{"COMPLETED", "MANUFACTURING_DEFECT", "REPLACEMENT", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING", "REPLACING", "SHIPPING_BACK", "COMPLETED"}},
	{"COMPLETED", "LEAKAGE_OR_PRESSURE", "REPAIR", []string{"PENDING_APPROVAL", "APPROVED_WAIT_SHIP", "IN_TRANSIT_TO_HUB", "RECEIVED_INSPECTING", "REPAIRING", "SHIPPING_BACK", "COMPLETED"}},
	{"REJECTED", "OTHER", "REJECTED", []string{"PENDING_APPROVAL", "REJECTED"}},
	{"CANCELLED", "FITMENT_ISSUE", "", []string{"PENDING_APPROVAL", "CANCELLED"}},
}

var defectText = map[string]string{
	"MANUFACTURING_DEFECT": "Sau vài tuần sử dụng xuất hiện tiếng kêu bất thường, nghi lỗi vật liệu từ nhà sản xuất.",
	"FITMENT_ISSUE":        "Phụ tùng không khớp vị trí bắt vít so với chi tiết zin trên xe, đã kiểm tra lại số VIN.",
	"NO_POWER_OR_SIGNAL":   "Chi tiết không còn hoạt động sau khi lắp, đo thông mạch không đạt.",
	"LEAKAGE_OR_PRESSURE":  "Rò rỉ dầu/khí tại mối nối sau 2 tuần vận hành, mất áp suất.",
	"OTHER":                "Hiệu suất giảm rõ rệt so với chi tiết cũ, cần kỹ thuật viên kiểm tra.",
}

type warrantyRow struct {
	id, user      uuid.UUID
	code, vehicle string
	garage, plate string
	qty           int
	activated     time.Time
	odo, vin      string
	status        string
}

func (s *seeder) seedClaims() error {
	rows, err := s.pool.Query(s.ctx, `SELECT w.id, w.warranty_code, w.user_id, w.quantity, w.activated_at, w.vehicle_model, w.license_plate, w.installed_garage, w.odometer_km, w.vin, c.id, w.status
		FROM warranties w LEFT JOIN warranty_claims c ON c.warranty_id = w.id
		WHERE w.status IN ('ACTIVE','EXPIRED') AND w.user_id IS NOT NULL AND w.activated_at IS NOT NULL AND w.created_at > NOW() - interval '120 days'
		ORDER BY md5(w.warranty_code)`)
	if err != nil {
		return fmt.Errorf("claim candidates: %w", err)
	}
	var list []warrantyRow
	for rows.Next() {
		var w warrantyRow
		var existing *uuid.UUID
		if err := rows.Scan(&w.id, &w.code, &w.user, &w.qty, &w.activated, &w.vehicle, &w.plate, &w.garage, &w.odo, &w.vin, &existing, &w.status); err != nil {
			rows.Close()
			return fmt.Errorf("scan warranty: %w", err)
		}
		if (existing == nil || *existing == sid("claim", w.code)) && len(list) < len(claimPlans) && w.status == "ACTIVE" {
			list = append(list, w)
		}
	}
	rows.Close()
	for i, w := range list {
		s.insertClaim(i, w, claimPlans[i%len(claimPlans)])
	}
	return s.flush("claims")
}

func (s *seeder) insertClaim(i int, w warrantyRow, p claimPlan) {
	cid := sid("claim", w.code)
	at := s.clamp(w.activated.Add(time.Duration(30+s.rng.Intn(200))*time.Hour), w.activated)
	var steps []hist
	for k, st := range p.path {
		at = s.clamp(at.Add(time.Duration(4+s.rng.Intn(30))*time.Hour), at)
		actor := "ADMIN"
		if k == 0 || st == "CANCELLED" {
			actor = "USER"
		}
		steps = append(steps, hist{st, claimNote(st), actor, at})
	}
	created, updated := steps[0].at, steps[len(steps)-1].at
	var quote int64
	var inbound, outbound, serial, reject, quoteNote string
	if p.resolution == "REPAIR" {
		quote, quoteNote = int64(150000+s.rng.Intn(9)*50000), "Phí công và vật tư sửa chữa ngoài phạm vi bảo hành"
	}
	if len(p.path) >= 3 {
		inbound = fmt.Sprintf("GHN%09d", 100000000+s.rng.Intn(899999999))
	}
	if p.status == "SHIPPING_BACK" || p.status == "COMPLETED" {
		outbound = fmt.Sprintf("GHN%09d", 100000000+s.rng.Intn(899999999))
	}
	if p.resolution == "REPLACEMENT" && p.status == "COMPLETED" {
		serial = fmt.Sprintf("SN-%s-%05d", w.code[len(w.code)-4:], s.rng.Intn(99999))
	}
	if p.status == "REJECTED" {
		reject = "Phát hiện dấu hiệu lắp đặt sai kỹ thuật và va đập ngoại lực, không thuộc phạm vi bảo hành."
	}
	s.exec(`INSERT INTO warranty_claims (id, rma_code, warranty_id, warranty_code, user_id, status, defect_group, description, media_urls, return_method,
			inbound_tracking_code, outbound_tracking_code, quote_amount, quote_note, resolution_type, replacement_serial, reject_reason, admin_note,
			created_at, updated_at, claim_quantity, vehicle_model, license_plate, vin, odometer_km, installed_garage)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'',$18,$19,1,$20,$21,$22,$23,$24) ON CONFLICT DO NOTHING`,
		cid, fmt.Sprintf("RMA-%s-%s", created.Format("20060102"), upperHex(cid)), w.id, w.code, w.user, p.status, p.defect, defectText[p.defect],
		claimMedia[:1+i%3], []string{"SELF_SHIP", "STORE_DROP_OFF", "PICKUP_REQUEST"}[i%3], inbound, outbound, quote, quoteNote, p.resolution, serial, reject,
		created, updated, w.vehicle, w.plate, w.vin, w.odo, w.garage)
	for k, h := range steps {
		s.exec(`INSERT INTO warranty_claim_history (id, claim_id, status, note, actor, created_at)
			SELECT $1,$2,$3,$4,$5,$6 WHERE EXISTS (SELECT 1 FROM warranty_claims WHERE id = $2) ON CONFLICT (id) DO NOTHING`,
			sid("claimhist", fmt.Sprintf("%s:%d", w.code, k)), cid, h.status, h.note, h.actor, h.at)
	}
}

func upperHex(id uuid.UUID) string { return fmt.Sprintf("%X", id[:3]) }

func claimNote(status string) string {
	switch status {
	case "PENDING_APPROVAL":
		return "Khách gửi yêu cầu bảo hành kèm ảnh lỗi"
	case "APPROVED_WAIT_SHIP":
		return "Đã duyệt yêu cầu, chờ khách gửi hàng về kho"
	case "IN_TRANSIT_TO_HUB":
		return "Khách đã gửi hàng, đang vận chuyển về kho"
	case "RECEIVED_INSPECTING":
		return "Kho đã nhận hàng, kỹ thuật đang kiểm tra"
	case "QUOTE_PENDING":
		return "Lỗi ngoài phạm vi bảo hành, chờ khách duyệt báo giá sửa chữa"
	case "REPAIRING":
		return "Đang sửa chữa tại xưởng đối tác"
	case "REPLACING":
		return "Đủ điều kiện đổi mới, đang chuẩn bị hàng thay thế"
	case "SHIPPING_BACK":
		return "Đã gửi trả hàng cho khách"
	case "COMPLETED":
		return "Khách xác nhận đã nhận hàng, hoàn tất bảo hành"
	case "REJECTED":
		return "Từ chối bảo hành sau khi kiểm tra"
	default:
		return "Khách tự hủy yêu cầu"
	}
}
