package main

import "strings"

// cleanup removes junk rows left by manual testing. A full export must exist in .agents/backups first.
func (s *seeder) cleanup() error {
	for _, c := range chatScripts[:2] {
		s.exec(`DELETE FROM support_messages WHERE conversation_id IN (
			SELECT sc.id FROM support_conversations sc JOIN users u ON u.id = sc.user_id WHERE u.email = $1)
			AND NOT EXISTS (SELECT 1 FROM support_messages WHERE id = $2)`, c.userSel, sid("msg", c.userSel+":0"))
	}
	s.exec(`DELETE FROM support_conversations c WHERE NOT EXISTS (SELECT 1 FROM support_messages m WHERE m.conversation_id = c.id)
		AND c.user_id IN (SELECT id FROM users WHERE role = 'ADMIN')`)
	s.exec(`UPDATE user_vehicles SET vin = 'RLUVF3A21RN004512', nickname = 'VinFast VF 3 đi làm' WHERE vin = '12345678901234679'`)
	s.exec(`DELETE FROM post_comments WHERE content ~* '^(test|abc|asdf|lorem|xxx)'`)
	s.exec(`DELETE FROM password_reset_otps WHERE status <> 'PENDING' OR expires_at < NOW()`)
	s.exec(`DELETE FROM refresh_tokens WHERE expires_at < NOW() OR revoked_at IS NOT NULL`)
	return s.flush("cleanup")
}

func fitPair(spec string) (string, string) {
	parts := strings.SplitN(spec, ":", 2)
	return parts[0], parts[1]
}

func (s *seeder) seedFitment() error {
	link := func(sku, spec, position string) {
		make_, model := fitPair(spec)
		s.exec(`INSERT INTO product_vehicle_compatibilities (id, product_id, vehicle_id, position, notes)
			SELECT gen_random_uuid(), p.id, v.id, $4, $5 FROM products p, vehicles v
			WHERE p.sku = $1 AND v.make = $2 AND v.model = $3
			ON CONFLICT (product_id, vehicle_id) DO NOTHING`, sku, make_, model, position, "Tra theo số VIN trước khi lắp")
	}
	for sku, fits := range existingFits {
		for _, f := range fits {
			link(sku, f, positionFor(sku))
		}
	}
	for _, p := range newParts {
		for _, f := range p.fits {
			link(p.sku, f, positionFor(p.sku))
		}
	}
	return s.flush("fitment")
}

func positionFor(sku string) string {
	switch {
	case strings.Contains(sku, "BRK"):
		return "Trục trước"
	case strings.Contains(sku, "SUS"):
		return "Gầm trước"
	case strings.Contains(sku, "ENG"), strings.Contains(sku, "OIL"), strings.Contains(sku, "CLT"):
		return "Khoang động cơ"
	default:
		return "Toàn xe"
	}
}
