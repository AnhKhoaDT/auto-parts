package main

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

type hist struct {
	status, note, actor string
	at                  time.Time
}

type histOrder struct {
	id           uuid.UUID
	code, status string
	pay          string
	created      time.Time
	expires      *time.Time
}

func (s *seeder) clamp(t, floor time.Time) time.Time {
	if t.After(s.now.Add(-time.Minute)) {
		t = s.now.Add(-time.Minute)
	}
	if t.Before(floor) {
		t = floor
	}
	return t
}

func (s *seeder) lifecycle(o histOrder) []hist {
	var out []hist
	add := func(st, note, actor string, at time.Time) {
		floor := o.created
		if len(out) > 0 {
			floor = out[len(out)-1].at
		}
		out = append(out, hist{st, note, actor, s.clamp(at, floor)})
	}
	t := o.created
	if o.pay == "VIETQR" {
		add("CHO_THANH_TOAN", "Đơn hàng được tạo, chờ thanh toán VietQR", "SYSTEM", t)
	}
	switch o.status {
	case "CHO_THANH_TOAN":
		return out
	case "DA_HUY":
		return s.cancelled(o, out, add)
	}
	if o.pay == "VIETQR" {
		t = t.Add(time.Duration(3+s.rng.Intn(22)) * time.Minute)
		add("DANG_XU_LY", "Đã nhận thanh toán VietQR", "SYSTEM", t)
	} else {
		note := "Đơn COD được xác nhận qua điện thoại"
		if o.pay == "DEBT" {
			note = "Ghi nhận vào công nợ gara"
		}
		add("DANG_XU_LY", note, "ADMIN", t.Add(time.Duration(5+s.rng.Intn(40))*time.Minute))
	}
	if o.status == "DANG_XU_LY" {
		return out
	}
	t = t.Add(time.Duration(60+s.rng.Intn(120)) * time.Minute)
	add("DANG_GIAO_2H", "Đã bàn giao cho đơn vị vận chuyển", "ADMIN", t)
	if o.status == "HOAN_THANH" {
		delay := time.Duration(35+s.rng.Intn(80)) * time.Minute
		if s.rng.Intn(100) < 12 {
			delay = time.Duration(125+s.rng.Intn(180)) * time.Minute
		}
		add("HOAN_THANH", "Khách đã nhận hàng", "SYSTEM", t.Add(delay))
	}
	return out
}

func (s *seeder) cancelled(o histOrder, out []hist, add func(string, string, string, time.Time)) []hist {
	if o.pay == "VIETQR" && o.expires != nil && s.rng.Intn(100) < 60 {
		add("DA_HUY", "Quá hạn thanh toán, hệ thống tự hủy", "SYSTEM", *o.expires)
		return out
	}
	if len(out) == 0 {
		add("DANG_XU_LY", "Đơn được tạo", "SYSTEM", o.created)
	}
	reason := []string{"Khách yêu cầu hủy đơn", "Khách đặt nhầm mã phụ tùng", "Hết hàng tạm thời tại kho, khách đồng ý hủy"}[s.rng.Intn(3)]
	add("DA_HUY", reason, "ADMIN", o.created.Add(time.Duration(1+s.rng.Intn(20))*time.Hour))
	return out
}

func (s *seeder) seedOrderHistory() error {
	rows, err := s.pool.Query(s.ctx, `SELECT id, order_code, status, payment_method, created_at, payment_expires_at FROM orders o
		WHERE NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id) ORDER BY created_at, order_code`)
	if err != nil {
		return fmt.Errorf("orders without history: %w", err)
	}
	var list []histOrder
	for rows.Next() {
		var h histOrder
		if err := rows.Scan(&h.id, &h.code, &h.status, &h.pay, &h.created, &h.expires); err != nil {
			rows.Close()
			return fmt.Errorf("scan order: %w", err)
		}
		list = append(list, h)
	}
	rows.Close()
	for _, o := range list {
		steps := s.lifecycle(o)
		for i, h := range steps {
			s.exec(`INSERT INTO order_status_history (id, order_id, status, note, actor, created_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
				sid("hist", fmt.Sprintf("%s:%d", o.code, i)), o.id, h.status, h.note, h.actor, h.at)
		}
		if len(steps) > 0 {
			s.exec(`UPDATE orders SET updated_at = $2 WHERE id = $1`, o.id, steps[len(steps)-1].at)
		}
	}
	s.exec(`INSERT INTO order_status_history (id, order_id, status, note, actor, created_at)
		SELECT md5('hist:gap:' || o.id::text)::uuid, o.id, o.status, 'Cập nhật trạng thái đơn hàng', 'SYSTEM', o.updated_at FROM orders o
		WHERE NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id AND h.status = o.status) ON CONFLICT (id) DO NOTHING`)
	return s.flush("order-hist")
}
