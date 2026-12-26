package catalog

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// defaultFallbackSettings provides safe initial state if database record is missing.
func defaultFallbackSettings() *SiteSettings {
	return &SiteSettings{
		ID:                  "default",
		Hotline:             "097 3333 217",
		Zalo:                "097 3333 217",
		WorkingHours:        "T2 - T7: 8:00 - 17:30",
		Announcement:        "100% Phụ tùng chính hãng & OEM chuẩn mã",
		CompanyName:         "CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV",
		SupportEmail:        "hotro@phutungotokv.vn",
		HeadquartersAddress: "467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh",
		WarehouseAddress:    "Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội",
		CopyrightText:       "© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.",
		PaymentDesc:         "Thanh toán chuyển khoản VietQR, COD khi nhận hàng hoặc ghi công nợ cho Gara đối tác.",
		PaymentMethods:      []string{"VietQR", "COD"},
		CustomerSupportLinks: []FooterLinkItem{
			{Title: "Hướng dẫn tra 17 ký tự số khung VIN", URL: "/chinh-sach/tra-cuu-vin"},
			{Title: "Chính sách kích hoạt bảo hành QR", URL: "/bao-hanh"},
			{Title: "Chính sách đổi trả trong 7 ngày", URL: "/chinh-sach/doi-tra"},
			{Title: "Chính sách giao hàng", URL: "/chinh-sach/giao-hang"},
		},
		AboutLinks: []FooterLinkItem{
			{Title: "Giới thiệu giải pháp số hóa phụ tùng", URL: "/chinh-sach/gioi-thieu"},
			{Title: "Cam kết phân cấp chuẩn OEM 100%", URL: "/chinh-sach/cam-ket-chat-luong"},
			{Title: "Mạng lưới Gara đối tác toàn quốc", URL: "/chinh-sach/gara-doi-tac"},
			{Title: "Tuyển dụng kỹ sư phụ tùng", URL: "/chinh-sach/tuyen-dung"},
		},
		ValueProps: []ValuePropItem{
			{ID: "vp1", Title: "Chuẩn mã lắp vừa 100%", Description: "Đối soát chéo dữ liệu EPC hãng trước khi giao", Icon: "ShieldCheck"},
			{ID: "vp2", Title: "Giao hỏa tốc nội thành", Description: "Dự kiến khoảng 2 giờ, chỉ tại nội thành TP.HCM và Hà Nội", Icon: "Zap"},
			{ID: "vp3", Title: "Bảo hành QR điện tử", Description: "Kích hoạt bằng mã QR dán trên từng chi tiết", Icon: "CheckCircle2"},
			{ID: "vp4", Title: "Đổi trả 7 ngày", Description: "Đổi mới lập tức nếu có bất kỳ sai lệch kích thước", Icon: "Clock"},
		},
		ExpressShippingFee:  45000,
		StandardShippingFee: 25000,
		FreeShipThreshold:   1000000,
		BankCode:            "ICB",
		BankName:            "VietinBank (Ngân hàng Công Thương Việt Nam)",
		BankAccountNumber:   "102876693333",
		BankAccountName:     "CONG TY TNHH PHU TUNG O TO KV",
		WarrantyPolicies: []string{
			"1 đổi 1 ngay lập tức trong 7 ngày nếu phụ tùng có lỗi kỹ thuật từ nhà sản xuất",
			"Bảo hành điện tử minh bạch theo số serial và tem QR, không cần giữ lại vỏ hộp hay giấy tờ",
			"Hỗ trợ kiểm tra kỹ thuật tại Gara đối tác",
			"Bảo hành đúng thông số tải và điều kiện vận hành chuẩn của hãng xe",
		},
		FeatureFlags: map[string]bool{
			"b2b_garage":     false,
			"b2b_fast_quote": true,
		},
		LegalLinks: defaultLegalLinks(),
		LegalInfo:  map[string]string{"return_window": "7 ngày"},
		UpdatedAt:  time.Now(),
	}
}

func defaultLegalLinks() []FooterLinkItem {
	return []FooterLinkItem{
		{Title: "Thông tin doanh nghiệp", URL: "/chinh-sach/thong-tin-cong-ty"},
		{Title: "Quy chế hoạt động", URL: "/chinh-sach/dieu-khoan"},
		{Title: "Chính sách bảo mật", URL: "/chinh-sach/bao-mat"},
		{Title: "Chính sách thanh toán", URL: "/chinh-sach/thanh-toan"},
		{Title: "Giải quyết khiếu nại", URL: "/chinh-sach/khieu-nai"},
		{Title: "Quy định dành cho người bán", URL: "/chinh-sach/quy-che-nguoi-ban"},
	}
}

// GetSiteSettings reads website CMS configuration from PostgreSQL or falls back safely.
func (r *pgRepo) GetSiteSettings(ctx context.Context) (*SiteSettings, error) {
	r.ensureSettingsTable(ctx)
	query := `
		SELECT 
			id, hotline, zalo, working_hours, announcement, company_name, support_email,
			headquarters_address, warehouse_address, copyright_text, payment_desc,
			payment_methods, customer_support_links, about_links, value_props,
			express_shipping_fee, standard_shipping_fee, free_ship_threshold,
			COALESCE(bank_code, 'ICB'), COALESCE(bank_name, ''), COALESCE(bank_account_number, ''), COALESCE(bank_account_name, ''),
			COALESCE(warranty_policies, '[]'::jsonb),
			COALESCE(feature_flags, '{"b2b_garage": false, "b2b_fast_quote": true}'::jsonb),
			COALESCE(legal_links, '[]'::jsonb), COALESCE(legal_info, '{}'::jsonb),
			updated_at
		FROM system_settings
		WHERE id = 'default'
		LIMIT 1`

	var s SiteSettings
	var paymentMethodsBytes, supportLinksBytes, aboutLinksBytes, valuePropsBytes, warrantyPoliciesBytes, featureFlagsBytes, legalLinksBytes, legalInfoBytes []byte

	err := r.pool.QueryRow(ctx, query).Scan(
		&s.ID, &s.Hotline, &s.Zalo, &s.WorkingHours, &s.Announcement,
		&s.CompanyName, &s.SupportEmail,
		&s.HeadquartersAddress, &s.WarehouseAddress, &s.CopyrightText,
		&s.PaymentDesc,
		&paymentMethodsBytes, &supportLinksBytes, &aboutLinksBytes, &valuePropsBytes,
		&s.ExpressShippingFee, &s.StandardShippingFee, &s.FreeShipThreshold,
		&s.BankCode, &s.BankName, &s.BankAccountNumber, &s.BankAccountName,
		&warrantyPoliciesBytes,
		&featureFlagsBytes,
		&legalLinksBytes, &legalInfoBytes,
		&s.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return defaultFallbackSettings(), nil
		}
		return nil, fmt.Errorf("get site settings: %w", err)
	}

	if len(paymentMethodsBytes) > 0 {
		_ = json.Unmarshal(paymentMethodsBytes, &s.PaymentMethods)
	}
	if s.PaymentMethods == nil {
		s.PaymentMethods = []string{"VietQR", "COD"}
	}
	if len(warrantyPoliciesBytes) > 0 {
		_ = json.Unmarshal(warrantyPoliciesBytes, &s.WarrantyPolicies)
	}
	if s.WarrantyPolicies == nil {
		s.WarrantyPolicies = make([]string, 0)
	}
	if len(featureFlagsBytes) > 0 {
		_ = json.Unmarshal(featureFlagsBytes, &s.FeatureFlags)
	}
	if s.FeatureFlags == nil {
		s.FeatureFlags = map[string]bool{
			"b2b_garage":     false,
			"b2b_fast_quote": true,
		}
	}

	if len(supportLinksBytes) > 0 {
		_ = json.Unmarshal(supportLinksBytes, &s.CustomerSupportLinks)
	}
	if s.CustomerSupportLinks == nil {
		s.CustomerSupportLinks = make([]FooterLinkItem, 0)
	}

	if len(aboutLinksBytes) > 0 {
		_ = json.Unmarshal(aboutLinksBytes, &s.AboutLinks)
	}
	if s.AboutLinks == nil {
		s.AboutLinks = make([]FooterLinkItem, 0)
	}

	if len(valuePropsBytes) > 0 {
		_ = json.Unmarshal(valuePropsBytes, &s.ValueProps)
	}
	if s.ValueProps == nil {
		s.ValueProps = make([]ValuePropItem, 0)
	}

	if err := json.Unmarshal(legalLinksBytes, &s.LegalLinks); err != nil {
		return nil, fmt.Errorf("decode legal links: %w", err)
	}
	if err := json.Unmarshal(legalInfoBytes, &s.LegalInfo); err != nil {
		return nil, fmt.Errorf("decode legal info: %w", err)
	}

	return &s, nil
}

// UpdateSiteSettings persists CMS configuration with an atomic upsert.
func (r *pgRepo) UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error) {
	current, err := r.GetSiteSettings(ctx)
	if err != nil {
		current = defaultFallbackSettings()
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
	if in.CompanyName != nil {
		current.CompanyName = *in.CompanyName
	}
	if in.SupportEmail != nil {
		current.SupportEmail = *in.SupportEmail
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
	if in.PaymentDesc != nil {
		current.PaymentDesc = *in.PaymentDesc
	}
	if in.PaymentMethods != nil {
		current.PaymentMethods = *in.PaymentMethods
	}
	if in.CustomerSupportLinks != nil {
		current.CustomerSupportLinks = *in.CustomerSupportLinks
	}
	if in.AboutLinks != nil {
		current.AboutLinks = *in.AboutLinks
	}
	if in.ValueProps != nil {
		current.ValueProps = *in.ValueProps
	}
	if in.ExpressShippingFee != nil {
		current.ExpressShippingFee = *in.ExpressShippingFee
	}
	if in.StandardShippingFee != nil {
		current.StandardShippingFee = *in.StandardShippingFee
	}
	if in.FreeShipThreshold != nil {
		current.FreeShipThreshold = *in.FreeShipThreshold
	}
	if in.BankCode != nil {
		current.BankCode = *in.BankCode
	}
	if in.BankName != nil {
		current.BankName = *in.BankName
	}
	if in.BankAccountNumber != nil {
		current.BankAccountNumber = *in.BankAccountNumber
	}
	if in.BankAccountName != nil {
		current.BankAccountName = *in.BankAccountName
	}
	if in.WarrantyPolicies != nil {
		current.WarrantyPolicies = *in.WarrantyPolicies
	}
	if in.FeatureFlags != nil {
		current.FeatureFlags = *in.FeatureFlags
	}

	if in.LegalLinks != nil {
		current.LegalLinks = *in.LegalLinks
	}
	if in.LegalInfo != nil {
		current.LegalInfo = *in.LegalInfo
	}

	legalLinksJSON, err := json.Marshal(current.LegalLinks)
	if err != nil {
		return nil, fmt.Errorf("encode legal links: %w", err)
	}
	legalInfoJSON, err := json.Marshal(current.LegalInfo)
	if err != nil {
		return nil, fmt.Errorf("encode legal info: %w", err)
	}
	paymentMethodsJSON, _ := json.Marshal(current.PaymentMethods)
	supportLinksJSON, _ := json.Marshal(current.CustomerSupportLinks)
	aboutLinksJSON, _ := json.Marshal(current.AboutLinks)
	valuePropsJSON, _ := json.Marshal(current.ValueProps)
	warrantyPoliciesJSON, _ := json.Marshal(current.WarrantyPolicies)
	featureFlagsJSON, _ := json.Marshal(current.FeatureFlags)

	query := `
		INSERT INTO system_settings (
			id, hotline, zalo, working_hours, announcement, company_name, support_email,
			headquarters_address, warehouse_address, copyright_text, payment_desc,
			payment_methods, customer_support_links, about_links, value_props,
			express_shipping_fee, standard_shipping_fee, free_ship_threshold,
			bank_code, bank_name, bank_account_number, bank_account_name, warranty_policies, feature_flags, legal_links, legal_info, updated_at
		) VALUES (
			'default', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, NOW()
		)
		ON CONFLICT (id) DO UPDATE SET
			hotline = EXCLUDED.hotline,
			zalo = EXCLUDED.zalo,
			working_hours = EXCLUDED.working_hours,
			announcement = EXCLUDED.announcement,
			company_name = EXCLUDED.company_name,
			support_email = EXCLUDED.support_email,
			headquarters_address = EXCLUDED.headquarters_address,
			warehouse_address = EXCLUDED.warehouse_address,
			copyright_text = EXCLUDED.copyright_text,
			payment_desc = EXCLUDED.payment_desc,
			payment_methods = EXCLUDED.payment_methods,
			customer_support_links = EXCLUDED.customer_support_links,
			about_links = EXCLUDED.about_links,
			value_props = EXCLUDED.value_props,
			express_shipping_fee = EXCLUDED.express_shipping_fee,
			standard_shipping_fee = EXCLUDED.standard_shipping_fee,
			free_ship_threshold = EXCLUDED.free_ship_threshold,
			bank_code = EXCLUDED.bank_code,
			bank_name = EXCLUDED.bank_name,
			bank_account_number = EXCLUDED.bank_account_number,
			bank_account_name = EXCLUDED.bank_account_name,
			warranty_policies = EXCLUDED.warranty_policies,
			feature_flags = EXCLUDED.feature_flags,
			legal_links = EXCLUDED.legal_links,
			legal_info = EXCLUDED.legal_info,
			updated_at = NOW()
		RETURNING updated_at`

	err = r.pool.QueryRow(
		ctx, query,
		current.Hotline, current.Zalo, current.WorkingHours, current.Announcement,
		current.CompanyName, current.SupportEmail,
		current.HeadquartersAddress, current.WarehouseAddress, current.CopyrightText,
		current.PaymentDesc,
		paymentMethodsJSON, supportLinksJSON, aboutLinksJSON, valuePropsJSON,
		current.ExpressShippingFee, current.StandardShippingFee, current.FreeShipThreshold,
		current.BankCode, current.BankName, current.BankAccountNumber, current.BankAccountName,
		warrantyPoliciesJSON, featureFlagsJSON, legalLinksJSON, legalInfoJSON,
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
		company_name VARCHAR(255) NOT NULL DEFAULT 'CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV',
		support_email VARCHAR(100) NOT NULL DEFAULT 'hotro@phutungotokv.vn',
		headquarters_address TEXT NOT NULL DEFAULT '467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh',
		warehouse_address TEXT NOT NULL DEFAULT 'Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội',
		copyright_text TEXT NOT NULL DEFAULT '© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.',
		payment_desc TEXT NOT NULL DEFAULT 'Thanh toán chuyển khoản VietQR, COD khi nhận hàng hoặc ghi công nợ cho Gara đối tác.',
		payment_methods JSONB NOT NULL DEFAULT '["VietQR", "COD"]'::jsonb,
		customer_support_links JSONB NOT NULL DEFAULT '[]'::jsonb,
		about_links JSONB NOT NULL DEFAULT '[]'::jsonb,
		value_props JSONB NOT NULL DEFAULT '[]'::jsonb,
		updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
	);

	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS company_name VARCHAR(255) NOT NULL DEFAULT 'CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS support_email VARCHAR(100) NOT NULL DEFAULT 'hotro@phutungotokv.vn';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS payment_desc TEXT NOT NULL DEFAULT 'Thanh toán chuyển khoản VietQR, COD khi nhận hàng hoặc ghi công nợ cho Gara đối tác.';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS payment_methods JSONB NOT NULL DEFAULT '["VietQR", "COD"]'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS customer_support_links JSONB NOT NULL DEFAULT '[]'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS about_links JSONB NOT NULL DEFAULT '[]'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS express_shipping_fee BIGINT NOT NULL DEFAULT 45000;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS standard_shipping_fee BIGINT NOT NULL DEFAULT 25000;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS free_ship_threshold BIGINT NOT NULL DEFAULT 1000000;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS bank_code VARCHAR(32) NOT NULL DEFAULT 'ICB';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS bank_name VARCHAR(150) NOT NULL DEFAULT 'VietinBank (Ngân hàng Công Thương Việt Nam)';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(64) NOT NULL DEFAULT '102876693333';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS bank_account_name VARCHAR(150) NOT NULL DEFAULT 'CONG TY TNHH PHU TUNG O TO KV';
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS warranty_policies JSONB NOT NULL DEFAULT '["1 đổi 1 ngay lập tức trong 7 ngày nếu phụ tùng có lỗi kỹ thuật từ nhà sản xuất","Bảo hành điện tử minh bạch theo số serial và tem QR, không cần giữ lại vỏ hộp hay giấy tờ","Hỗ trợ kiểm tra kỹ thuật tại Gara đối tác","Bảo hành đúng thông số tải và điều kiện vận hành chuẩn của hãng xe"]'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS feature_flags JSONB NOT NULL DEFAULT '{"b2b_garage": false, "b2b_fast_quote": true}'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS legal_links JSONB NOT NULL DEFAULT '[]'::jsonb;
	ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS legal_info JSONB NOT NULL DEFAULT '{}'::jsonb;

	INSERT INTO system_settings (
		id, hotline, zalo, working_hours, announcement, company_name, support_email,
		headquarters_address, warehouse_address, copyright_text, payment_desc,
		payment_methods, customer_support_links, about_links, value_props
	) VALUES (
		'default', '097 3333 217', '097 3333 217', 'T2 - T7: 8:00 - 17:30',
		'100% Phụ tùng chính hãng & OEM chuẩn mã', 'CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV', 'hotro@phutungotokv.vn',
		'467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh',
		'Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội',
		'© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.',
		'Thanh toán chuyển khoản VietQR, COD khi nhận hàng hoặc ghi công nợ cho Gara đối tác.',
		'["VietQR", "COD"]'::jsonb,
		'[{"title":"Hướng dẫn tra 17 ký tự số khung VIN","url":"/chinh-sach/tra-cuu-vin"},{"title":"Chính sách kích hoạt bảo hành QR","url":"/bao-hanh"},{"title":"Chính sách đổi trả trong 7 ngày","url":"/chinh-sach/doi-tra"},{"title":"Chính sách giao hàng","url":"/chinh-sach/giao-hang"}]'::jsonb,
		'[{"title":"Giới thiệu giải pháp số hóa phụ tùng","url":"/chinh-sach/gioi-thieu"},{"title":"Cam kết phân cấp chuẩn OEM 100%","url":"/chinh-sach/cam-ket-chat-luong"},{"title":"Mạng lưới Gara đối tác toàn quốc","url":"/chinh-sach/gara-doi-tac"},{"title":"Tuyển dụng kỹ sư phụ tùng","url":"/chinh-sach/tuyen-dung"}]'::jsonb,
		'[{"id":"vp1","title":"Chuẩn mã lắp vừa 100%","description":"Đối soát chéo dữ liệu EPC hãng trước khi giao","icon":"ShieldCheck"},{"id":"vp2","title":"Giao hỏa tốc nội thành","description":"Dự kiến khoảng 2 giờ, chỉ tại nội thành TP.HCM và Hà Nội","icon":"Zap"},{"id":"vp3","title":"Bảo hành QR điện tử","description":"Kích hoạt bằng mã QR dán trên từng chi tiết","icon":"CheckCircle2"},{"id":"vp4","title":"Đổi trả 7 ngày","description":"Đổi mới lập tức nếu có bất kỳ sai lệch kích thước","icon":"Clock"}]'::jsonb
	) ON CONFLICT (id) DO NOTHING;
	`
	_, _ = r.pool.Exec(ctx, ddl)
}
