package catalog

import (
	"context"
	"encoding/json"
	"fmt"
)

// GetSiteSettings reads website CMS configuration from PostgreSQL or falls back safely.
func (r *pgRepo) GetSiteSettings(ctx context.Context) (*SiteSettings, error) {
	r.ensureSettingsTable(ctx)
	query := `
		SELECT id, hotline, zalo, working_hours, announcement, headquarters_address, warehouse_address, copyright_text, value_props, updated_at
		FROM system_settings
		WHERE id = 'default'
		LIMIT 1`

	var s SiteSettings
	var valuePropsBytes []byte
	err := r.pool.QueryRow(ctx, query).Scan(
		&s.ID, &s.Hotline, &s.Zalo, &s.WorkingHours, &s.Announcement,
		&s.HeadquartersAddress, &s.WarehouseAddress, &s.CopyrightText,
		&valuePropsBytes, &s.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("get site settings: %w", err)
	}

	if len(valuePropsBytes) > 0 {
		var items []ValuePropItem
		if err := json.Unmarshal(valuePropsBytes, &items); err == nil {
			s.ValueProps = items
		}
	}
	if s.ValueProps == nil {
		s.ValueProps = make([]ValuePropItem, 0)
	}

	return &s, nil
}

// UpdateSiteSettings persists CMS configuration with an atomic upsert.
func (r *pgRepo) UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error) {
	current, err := r.GetSiteSettings(ctx)
	if err != nil {
		return nil, fmt.Errorf("get site settings: %w", err)
	}

	if in.Hotline != nil {
		current.Hotline = *in.Hotline
	}
	if in.Zalo != nil {
		current.Zalo = *in.Zalo
	}
	if in.WorkingHours != nil {
		current.WorkingHours = *in.WorkingHours
	}
	if in.Announcement != nil {
		current.Announcement = *in.Announcement
	}
	if in.HeadquartersAddress != nil {
		current.HeadquartersAddress = *in.HeadquartersAddress
	}
	if in.WarehouseAddress != nil {
		current.WarehouseAddress = *in.WarehouseAddress
	}
	if in.CopyrightText != nil {
		current.CopyrightText = *in.CopyrightText
	}
	if in.ValueProps != nil {
		current.ValueProps = *in.ValueProps
	}

	valuePropsJSON, err := json.Marshal(current.ValueProps)
	if err != nil {
		return nil, fmt.Errorf("marshal value props: %w", err)
	}

	query := `
		INSERT INTO system_settings (
			id, hotline, zalo, working_hours, announcement,
			headquarters_address, warehouse_address, copyright_text, value_props, updated_at
		) VALUES (
			'default', $1, $2, $3, $4, $5, $6, $7, $8, NOW()
		)
		ON CONFLICT (id) DO UPDATE SET
			hotline = EXCLUDED.hotline,
			zalo = EXCLUDED.zalo,
			working_hours = EXCLUDED.working_hours,
			announcement = EXCLUDED.announcement,
			headquarters_address = EXCLUDED.headquarters_address,
			warehouse_address = EXCLUDED.warehouse_address,
			copyright_text = EXCLUDED.copyright_text,
			value_props = EXCLUDED.value_props,
			updated_at = NOW()
		RETURNING updated_at`

	err = r.pool.QueryRow(
		ctx, query,
		current.Hotline, current.Zalo, current.WorkingHours, current.Announcement,
		current.HeadquartersAddress, current.WarehouseAddress, current.CopyrightText, valuePropsJSON,
	).Scan(&current.UpdatedAt)
	if err != nil {
		return nil, fmt.Errorf("update site settings: %w", err)
	}

	return current, nil
}

// ensureSettingsTable creates the system_settings table if it does not exist yet.
func (r *pgRepo) ensureSettingsTable(ctx context.Context) {
	ddl := `
	CREATE TABLE IF NOT EXISTS system_settings (
		id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
		hotline VARCHAR(50) NOT NULL DEFAULT '097 3333 217',
		zalo VARCHAR(50) NOT NULL DEFAULT '097 3333 217',
		working_hours VARCHAR(100) NOT NULL DEFAULT 'T2 - T7: 8:00 - 17:30',
		announcement VARCHAR(255) NOT NULL DEFAULT '100% Phụ tùng chính hãng & OEM chuẩn mã',
		headquarters_address TEXT NOT NULL DEFAULT '467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh',
		warehouse_address TEXT NOT NULL DEFAULT 'Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội',
		copyright_text TEXT NOT NULL DEFAULT '© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.',
		value_props JSONB NOT NULL DEFAULT '[]'::jsonb,
		updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
	);`
	_, _ = r.pool.Exec(ctx, ddl)
}

