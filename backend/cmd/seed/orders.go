package main

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
)

type tierRow struct {
	id, productID                     uuid.UUID
	productName, oem, brand, key, sku string
	retail, wholesale                 int64
	warranty                          int
	stock                             int
}

type garageRow struct {
	id                uuid.UUID
	userID            uuid.UUID
	code, name, phone string
	address, status   string
	limit, debt       int64
}

type fitRow struct {
	make, model, engine string
	from, to            int
}

type orderCtx struct {
	tiers   []tierRow
	byProd  map[uuid.UUID][]tierRow
	fits    map[uuid.UUID][]fitRow
	byModel map[string][]uuid.UUID
	garages []garageRow
}

func (s *seeder) loadOrderCtx() (*orderCtx, error) {
	oc := &orderCtx{byProd: map[uuid.UUID][]tierRow{}, fits: map[uuid.UUID][]fitRow{}, byModel: map[string][]uuid.UUID{}}
	rows, err := s.pool.Query(s.ctx, `SELECT t.id, t.product_id, p.name, p.oem_number, b.name, t.tier_key, p.sku, t.retail_price, t.wholesale_price, t.warranty_months, t.stock_quantity
		FROM product_tiers t JOIN products p ON p.id = t.product_id JOIN brands b ON b.id = p.brand_id
		WHERE p.is_active ORDER BY p.sku, t.sort_order`)
	if err != nil {
		return nil, fmt.Errorf("load tiers: %w", err)
	}
	for rows.Next() {
		var t tierRow
		if err := rows.Scan(&t.id, &t.productID, &t.productName, &t.oem, &t.brand, &t.key, &t.sku, &t.retail, &t.wholesale, &t.warranty, &t.stock); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan tier: %w", err)
		}
		oc.tiers = append(oc.tiers, t)
		oc.byProd[t.productID] = append(oc.byProd[t.productID], t)
	}
	rows.Close()
	frows, err := s.pool.Query(s.ctx, `SELECT c.product_id, v.make, v.model, v.engine, v.year_from, v.year_to
		FROM product_vehicle_compatibilities c JOIN vehicles v ON v.id = c.vehicle_id ORDER BY v.make, v.model, v.year_from`)
	if err != nil {
		return nil, fmt.Errorf("load fits: %w", err)
	}
	for frows.Next() {
		var pid uuid.UUID
		var f fitRow
		if err := frows.Scan(&pid, &f.make, &f.model, &f.engine, &f.from, &f.to); err != nil {
			frows.Close()
			return nil, fmt.Errorf("scan fit: %w", err)
		}
		oc.fits[pid] = append(oc.fits[pid], f)
		key := f.make + "|" + f.model
		if l := oc.byModel[key]; len(l) == 0 || l[len(l)-1] != pid {
			oc.byModel[key] = append(l, pid)
		}
	}
	frows.Close()
	grows, err := s.pool.Query(s.ctx, `SELECT id, user_id, code, name, phone, address, status, credit_limit FROM b2b_garages
		WHERE user_id IS NOT NULL ORDER BY code`)
	if err != nil {
		return nil, fmt.Errorf("load garages: %w", err)
	}
	for grows.Next() {
		var g garageRow
		if err := grows.Scan(&g.id, &g.userID, &g.code, &g.name, &g.phone, &g.address, &g.status, &g.limit); err != nil {
			grows.Close()
			return nil, fmt.Errorf("scan garage: %w", err)
		}
		oc.garages = append(oc.garages, g)
	}
	grows.Close()
	return oc, nil
}

type genItem struct {
	t   tierRow
	qty int
}

type genOrder struct {
	code, name, phone, address, vin, ship, pay, status, coupon string
	user                                                       uuid.UUID
	garage                                                     *uuid.UUID
	created                                                    time.Time
	expires                                                    *time.Time
	items                                                      []genItem
	subtotal, shipFee, discount, total                         int64
	vat                                                        []byte
}

type couponRule struct {
	code     string
	pct      bool
	value    int64
	max, min int64
}

var couponRules = []couponRule{
	{"KVWELCOME10", true, 10, 150000, 300000},
	{"GARA50K", false, 50000, 50000, 500000},
	{"BAODUONG15", true, 15, 300000, 800000},
}

func (s *seeder) pickItems(oc *orderCtx, garage bool) ([]genItem, *fitRow) {
	k := []int{1, 1, 1, 1, 1, 2, 2, 2, 3, 3}[s.rng.Intn(10)]
	seen := map[uuid.UUID]bool{}
	var items []genItem
	var veh *fitRow
	for len(items) < k {
		base := oc.tiers[s.rng.Intn(len(oc.tiers))]
		if veh != nil && s.rng.Intn(100) < 92 {
			pool := oc.byModel[veh.make+"|"+veh.model]
			base = oc.byProd[pool[s.rng.Intn(len(pool))]][0]
		}
		if seen[base.productID] {
			if len(seen) >= len(oc.byProd) {
				break
			}
			continue
		}
		seen[base.productID] = true
		opts := oc.byProd[base.productID]
		t := opts[s.rng.Intn(len(opts))]
		if s.rng.Intn(100) < 50 {
			t = opts[1%len(opts)]
		}
		if veh == nil && !garage && len(oc.fits[base.productID]) > 0 {
			f := oc.fits[base.productID][s.rng.Intn(len(oc.fits[base.productID]))]
			veh = &f
		}
		items = append(items, genItem{t: t, qty: s.qtyFor(t, garage)})
	}
	return items, veh
}

func (s *seeder) qtyFor(t tierRow, garage bool) int {
	switch {
	case t.retail >= 2000000:
		return 1
	case t.retail >= 300000:
		return 1 + s.rng.Intn(2)
	case garage:
		return 2 + s.rng.Intn(7)
	default:
		return 2 + s.rng.Intn(4)
	}
}

func (s *seeder) vinNote(f *fitRow) string {
	if f == nil {
		return ""
	}
	hi := f.to
	if hi > 2026 {
		hi = 2026
	}
	return fmt.Sprintf("%s %s (%d) %s", f.make, f.model, f.from+s.rng.Intn(hi-f.from+1), f.engine)
}

func (s *seeder) applyPricing(o *genOrder, garage bool) {
	for _, it := range o.items {
		price := it.t.retail
		if garage {
			price = it.t.wholesale
		}
		o.subtotal += price * int64(it.qty)
	}
	if !garage && o.subtotal < 1000000 {
		o.shipFee = 25000
		if o.ship == "EXPRESS" {
			o.shipFee = 45000
		}
	}
	if s.rng.Intn(100) < 22 {
		for _, c := range couponRules {
			if (c.code == "GARA50K") != garage || o.subtotal < c.min {
				continue
			}
			d := c.value
			if c.pct {
				d = o.subtotal * c.value / 100
			}
			if d > c.max {
				d = c.max
			}
			o.coupon, o.discount = c.code, d
			break
		}
	}
	o.total = o.subtotal + o.shipFee - o.discount
}

func (s *seeder) pickStatus(o *genOrder, d int) {
	r := s.rng.Intn(100)
	switch {
	case d == 0 && o.pay == "VIETQR" && r < 40:
		o.status = "CHO_THANH_TOAN"
	case d == 0:
		o.status = []string{"DANG_XU_LY", "DANG_XU_LY", "DANG_GIAO_2H"}[s.rng.Intn(3)]
	case d == 1 && r < 15:
		o.status = "DA_HUY"
	case d == 1 && r < 50:
		o.status = "HOAN_THANH"
	case d == 1:
		o.status = []string{"DANG_XU_LY", "DANG_GIAO_2H"}[s.rng.Intn(2)]
	case r < 85:
		o.status = "HOAN_THANH"
	default:
		o.status = "DA_HUY"
	}
}

func (s *seeder) buildOrder(oc *orderCtx, i int, debt map[uuid.UUID]int64) genOrder {
	d := []int{0, 0, 0, 0, 1, 1, 1}[min(i, 6)]
	if i >= 7 {
		d = 2 + (i-7)*36/65
	}
	o := genOrder{code: fmt.Sprintf("KV-2026-%04d", 2100+i*13)}
	garageOrder := i%5 == 2 || i%5 == 4
	var g *garageRow
	if garageOrder {
		cands := []*garageRow{}
		for k := range oc.garages {
			c := &oc.garages[k]
			if c.status == "ACTIVE" || (c.status == "SUSPENDED" && d >= 25) {
				cands = append(cands, c)
			}
		}
		g = cands[s.rng.Intn(len(cands))]
	}
	var veh *fitRow
	o.items, veh = s.pickItems(oc, g != nil)
	o.ship = []string{"EXPRESS", "STANDARD", "EXPRESS"}[s.rng.Intn(3)]
	s.fillBuyer(&o, g, veh)
	s.applyPricing(&o, g != nil)
	s.fillPayment(&o, g, debt)
	s.pickStatus(&o, d)
	s.fillTimes(&o, d)
	return o
}

func (s *seeder) fillBuyer(o *genOrder, g *garageRow, veh *fitRow) {
	if g != nil {
		gid := g.id
		o.garage, o.user, o.name, o.phone, o.address = &gid, g.userID, g.name, g.phone, g.address
		if s.rng.Intn(100) < 35 {
			o.vat, _ = json.Marshal(map[string]string{"companyName": strings.ToUpper(g.name), "taxCode": fmt.Sprintf("03%08d", 10000000+s.rng.Intn(89999999)), "companyAddress": g.address, "email": "ketoan@" + strings.ToLower(strings.ReplaceAll(g.code, "-", "")) + ".vn"})
		}
		return
	}
	c := customers[s.rng.Intn(len(customers)-1)]
	o.user, o.name, o.phone, o.address = userID(c.key), c.name, c.phone, c.address
	o.vin = s.vinNote(veh)
}

func (s *seeder) fillPayment(o *genOrder, g *garageRow, debt map[uuid.UUID]int64) {
	o.pay = []string{"VIETQR", "COD", "VIETQR"}[s.rng.Intn(3)]
	if g == nil {
		return
	}
	o.pay = "VIETQR"
	capacity := g.limit * 65 / 100
	if g.status == "SUSPENDED" {
		capacity = g.limit * 95 / 100
	}
	if s.rng.Intn(100) < 70 && debt[g.id]+o.total <= capacity {
		o.pay = "DEBT"
		debt[g.id] += o.total
	}
}

func (s *seeder) fillTimes(o *genOrder, d int) {
	o.created = s.daysAgo(d, 8+s.rng.Intn(13), s.rng.Intn(60))
	minutes := time.Duration(1 + s.rng.Intn(8))
	if o.status == "CHO_THANH_TOAN" {
		o.created = s.now.Add(-minutes * time.Minute)
	} else if o.created.After(s.now.Add(-30 * time.Minute)) {
		o.created = s.now.Add(-(minutes + 30) * time.Minute)
	}
	if o.pay == "VIETQR" {
		exp := o.created.Add(10 * time.Minute)
		o.expires = &exp
	}
	if o.pay != "VIETQR" && o.status == "CHO_THANH_TOAN" {
		o.status = "DANG_XU_LY"
	}
}

func (s *seeder) seedOrders() error {
	s.fixExistingOrders()
	if err := s.flush("order-fix"); err != nil {
		return err
	}
	oc, err := s.loadOrderCtx()
	if err != nil {
		return err
	}
	existing, err := s.existingOrderCodes()
	if err != nil {
		return err
	}
	debt := map[uuid.UUID]int64{}
	for i := 0; i < 72; i++ {
		if o := s.buildOrder(oc, i, debt); !existing[o.code] {
			s.insertOrder(o)
		}
	}
	for _, o := range append(s.oldOrders(oc), s.suspendedGarageOrders(oc)...) {
		if !existing[o.code] {
			s.insertOrder(o)
		}
	}
	s.seedCoupons()
	if err := s.flush("orders"); err != nil {
		return err
	}
	return s.seedOrderHistory()
}

// oldOrders creates completed orders from over a year ago so some warranties are legitimately expired.
func (s *seeder) oldOrders(oc *orderCtx) []genOrder {
	var out []genOrder
	short := []tierRow{}
	for _, t := range oc.tiers {
		if t.warranty <= 6 && t.key == "OEM_GENUINE" {
			short = append(short, t)
		}
	}
	for i := 0; i < 5 && len(short) > 0; i++ {
		c := customers[(i*3)%len(customers)]
		t := short[i%len(short)]
		o := genOrder{code: fmt.Sprintf("KV-2025-%04d", 3100+i*17), user: userID(c.key), name: c.name, phone: c.phone, address: c.address,
			ship: "STANDARD", pay: "VIETQR", status: "HOAN_THANH", items: []genItem{{t: t, qty: 1 + i%2}},
			created: s.daysAgo(330+i*25, 10, 20)}
		if fits := oc.fits[t.productID]; len(fits) > 0 {
			o.vin = s.vinNote(&fits[0])
		}
		s.applyPricing(&o, false)
		out = append(out, o)
	}
	return out
}

func (s *seeder) insertOrder(o genOrder) {
	oid := sid("order", o.code)
	var vat any
	if o.vat != nil {
		vat = o.vat
	}
	var coupon any
	if o.coupon != "" {
		coupon = o.coupon
	}
	s.exec(`INSERT INTO orders (id, order_code, user_id, garage_id, customer_name, phone, address, vin_note, total_amount, shipping_method,
			shipping_fee, discount_amount, coupon_code, payment_method, status, payment_expires_at, vat_info, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18)
		ON CONFLICT (order_code) DO NOTHING`,
		oid, o.code, o.user, o.garage, o.name, o.phone, o.address, o.vin, o.total, o.ship, o.shipFee, o.discount, coupon, o.pay, o.status,
		o.expires, vat, o.created)
	for idx, it := range o.items {
		price := it.t.retail
		if o.garage != nil {
			price = it.t.wholesale
		}
		s.exec(`INSERT INTO order_items (id, order_id, product_id, product_name, oem_number, quantity, unit_price, tier_id, created_at)
			SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9 WHERE EXISTS (SELECT 1 FROM orders WHERE id = $2)
			ON CONFLICT (id) DO NOTHING`,
			sid("item", fmt.Sprintf("%s:%d", o.code, idx)), oid, it.t.productID, it.t.productName, it.t.oem, it.qty, price, it.t.id, o.created)
	}
}

func (s *seeder) fixExistingOrders() {
	fixes := []struct{ code, name, garage, user string }{
		{"KV-2026-9110", "Gara Ô Tô Quang Vũ", "KV-GAR-02", "quangvu.garage@phutungotokv.vn"},
		{"KV-2026-9812", "Gara AutoCare Tân Bình", "KV-GAR-01", "autocare.tanbinh@phutungotokv.vn"},
		{"KV-2026-8410", "Gara Ô Tô Minh Phát", "KV-GAR-06", "minhphat.garage@phutungotokv.vn"},
		{"KV-2026-8412", "Xưởng Dịch Vụ Auto Spa Hà Nội", "KV-GAR-03", "autospa.hanoi@phutungotokv.vn"},
	}
	for _, f := range fixes {
		s.exec(`UPDATE orders SET customer_name = $2, garage_id = (SELECT id FROM b2b_garages WHERE code = $3),
			user_id = (SELECT id FROM users WHERE email = $4) WHERE order_code = $1`, f.code, f.name, f.garage, f.user)
	}
	s.exec(`INSERT INTO order_items (id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at)
		SELECT $1, o.id, p.id, p.name, p.oem_number, 1, p.wholesale_price, o.created_at FROM orders o, products p
		WHERE o.order_code = 'KV-2026-8410' AND p.sku = 'BRK-BRM-09A532' ON CONFLICT (id) DO NOTHING`, sid("item", "fix8410"))
	s.exec(`INSERT INTO order_items (id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at)
		SELECT $1, o.id, p.id, p.name, p.oem_number, 1, p.wholesale_price, o.created_at FROM orders o, products p
		WHERE o.order_code = 'KV-2026-8412' AND p.sku = $2 ON CONFLICT (id) DO NOTHING`, sid("item", "fix8412a"), "OIL-MOT-8100-5W30")
	s.exec(`INSERT INTO order_items (id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at)
		SELECT $1, o.id, p.id, p.name, p.oem_number, 1, p.wholesale_price, o.created_at FROM orders o, products p
		WHERE o.order_code = 'KV-2026-8412' AND p.sku = $2 ON CONFLICT (id) DO NOTHING`, sid("item", "fix8412b"), "ENG-DEN-SC20HR11")
	s.exec(`UPDATE orders SET shipping_method = 'STANDARD', shipping_fee = 25000 WHERE order_code = 'KV-2026-8412'`)
	s.exec(`UPDATE orders o SET total_amount = (SELECT SUM(quantity * unit_price) FROM order_items WHERE order_id = o.id) + shipping_fee - discount_amount
		WHERE o.order_code IN ('KV-2026-8410','KV-2026-8412')`)
}

func (s *seeder) seedCoupons() {
	type cp struct {
		code, desc, typ string
		value, max, min int64
		limit           int
		start, end      *time.Time
		active          bool
	}
	past, soon, later := s.daysAgo(45, 0, 0), s.daysAgo(-20, 0, 0), s.daysAgo(-14, 0, 0)
	longAgo := s.daysAgo(5, 0, 0)
	list := []cp{
		{"BAODUONG15", "Giảm 15% tối đa 300.000đ cho đơn bảo dưỡng từ 800.000đ", "PERCENT", 15, 300000, 800000, 200, &past, &soon, true},
		{"HE2026", "Ưu đãi hè: giảm 100.000đ cho đơn từ 1.000.000đ (đã kết thúc)", "FIXED", 100000, 100000, 1000000, 150, &past, &longAgo, true},
		{"TET2027", "Ưu đãi Tết: giảm 8% tối đa 200.000đ, áp dụng từ 2 tuần tới", "PERCENT", 8, 200000, 1000000, 400, &later, nil, true},
		{"KVVIP100K", "Mã nội bộ khách VIP: giảm 100.000đ, đã tạm ngưng", "FIXED", 100000, 100000, 600000, 50, nil, nil, false},
	}
	for _, c := range list {
		s.exec(`INSERT INTO coupons (id, code, description, discount_type, discount_value, max_discount, min_order_amount, usage_limit, starts_at, expires_at, is_active)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (UPPER(code)) WHERE seller_id IS NULL DO UPDATE SET description = EXCLUDED.description,
			expires_at = EXCLUDED.expires_at, starts_at = EXCLUDED.starts_at, is_active = EXCLUDED.is_active`,
			sid("coupon", c.code), c.code, c.desc, c.typ, c.value, c.max, c.min, c.limit, c.start, c.end, c.active)
	}
}

func (s *seeder) existingOrderCodes() (map[string]bool, error) {
	rows, err := s.pool.Query(s.ctx, `SELECT order_code FROM orders`)
	if err != nil {
		return nil, fmt.Errorf("existing order codes: %w", err)
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var c string
		if err := rows.Scan(&c); err != nil {
			return nil, fmt.Errorf("scan order code: %w", err)
		}
		out[c] = true
	}
	return out, rows.Err()
}

// suspendedGarageOrders builds the unpaid debt orders that justify the SUSPENDED garage status.
func (s *seeder) suspendedGarageOrders(oc *orderCtx) []genOrder {
	var g *garageRow
	for i := range oc.garages {
		if oc.garages[i].code == "KV-GAR-07" {
			g = &oc.garages[i]
		}
	}
	oem := map[string]tierRow{}
	for _, t := range oc.tiers {
		if t.key == "OEM_GENUINE" {
			oem[t.sku] = t
		}
	}
	plans := []struct {
		code string
		day  int
		skus map[string]int
	}{
		{"KV-2026-3200", 41, map[string]int{"ELE-VAL-TG12S2": 1, "ELE-VAL-AC815": 1}},
		{"KV-2026-3201", 33, map[string]int{"SUS-KYB-341481": 2, "SUS-TOY-48157-0K020": 4}},
		{"KV-2026-3202", 27, map[string]int{"BRK-TOY-04465-0K300": 3, "ENG-AIS-WPT200": 2}},
	}
	var out []genOrder
	for _, p := range plans {
		if g == nil {
			return nil
		}
		gid := g.id
		o := genOrder{code: p.code, user: g.userID, garage: &gid, name: g.name, phone: g.phone, address: g.address,
			ship: "EXPRESS", pay: "DEBT", status: "HOAN_THANH", created: s.daysAgo(p.day, 10, 10)}
		for sku, qty := range p.skus {
			o.items = append(o.items, genItem{t: oem[sku], qty: qty})
		}
		sort.Slice(o.items, func(i, j int) bool { return o.items[i].t.sku < o.items[j].t.sku })
		s.applyPricing(&o, true)
		out = append(out, o)
	}
	return out
}
