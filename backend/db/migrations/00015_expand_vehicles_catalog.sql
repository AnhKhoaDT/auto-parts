-- +goose Up
INSERT INTO vehicles (make, model, year_from, year_to, engine, fuel_type) VALUES
-- VinFast (EV & Legacy ICE)
('VinFast', 'VF e34', 2021, 2026, 'Motor Điện 110kW (LFP)', 'ELECTRIC'),
('VinFast', 'VF 6', 2023, 2026, 'Motor Điện 130kW / 150kW (LFP)', 'ELECTRIC'),
('VinFast', 'VF 7', 2024, 2026, 'Dual Motor AWD 260kW', 'ELECTRIC'),
('VinFast', 'Fadil', 2019, 2022, '1.4L 4-Cylinder (Xăng)', 'GASOLINE'),
('VinFast', 'Lux A2.0', 2019, 2022, '2.0L N20 Turbo (Xăng)', 'GASOLINE'),
('VinFast', 'Lux SA2.0', 2019, 2022, '2.0L N20 Turbo AWD (Xăng)', 'GASOLINE'),

-- BYD (EV & PHEV)
('BYD', 'Dolphin', 2024, 2026, 'Electric 70kW Blade Battery', 'ELECTRIC'),
('BYD', 'Seal', 2024, 2026, 'Dual Motor AWD 390kW Blade', 'ELECTRIC'),
('BYD', 'M6', 2024, 2026, 'Electric 120kW MPV', 'ELECTRIC'),

-- Toyota
('Toyota', 'Innova Cross', 2023, 2026, '2.0L Hybrid M20A-FXS', 'HYBRID'),
('Toyota', 'Yaris Cross', 2023, 2026, '1.5L 2NR-VEX Hybrid', 'HYBRID'),
('Toyota', 'Veloz Cross', 2022, 2026, '1.5L 2NR-VE (Xăng)', 'GASOLINE'),
('Toyota', 'Raize', 2021, 2026, '1.0L Turbo 1KR-VET (Xăng)', 'GASOLINE'),
('Toyota', 'Hilux', 2018, 2026, '2.4L / 2.8L GD Diesel', 'DIESEL'),

-- Honda
('Honda', 'BR-V', 2023, 2026, '1.5L DOHC i-VTEC (Xăng)', 'GASOLINE'),
('Honda', 'HR-V', 2022, 2026, '1.5L VTEC Turbo (Xăng)', 'GASOLINE'),
('Honda', 'CR-V e:HEV', 2023, 2026, '2.0L i-MMD Hybrid', 'HYBRID'),
('Honda', 'Civic e:HEV', 2024, 2026, '2.0L i-MMD Hybrid', 'HYBRID'),

-- Hyundai
('Hyundai', 'Tucson', 2022, 2026, '1.6L T-GDi / 2.0L Diesel', 'GASOLINE'),
('Hyundai', 'Creta', 2022, 2026, '1.5L Smartstream G1.5', 'GASOLINE'),
('Hyundai', 'Custin', 2023, 2026, '1.5L / 2.0L Turbo GDi', 'GASOLINE'),
('Hyundai', 'Stargazer', 2022, 2026, '1.5L Smartstream (Xăng)', 'GASOLINE'),
('Hyundai', 'Palisade', 2023, 2026, '2.2L CRDi Diesel AWD', 'DIESEL'),

-- Kia
('Kia', 'Carnival', 2021, 2026, '2.2L Smartstream Diesel', 'DIESEL'),
('Kia', 'Sportage', 2022, 2026, '1.6L Turbo / 2.0L Diesel', 'GASOLINE'),
('Kia', 'Sonet', 2021, 2026, '1.5L Smartstream (Xăng)', 'GASOLINE'),
('Kia', 'Sorento', 2021, 2026, '2.2L Diesel / 1.6L Hybrid', 'HYBRID'),
('Kia', 'EV6', 2023, 2026, 'Electric 77.4kWh AWD', 'ELECTRIC'),

-- Ford
('Ford', 'Everest', 2022, 2026, '2.0L Bi-Turbo Diesel', 'DIESEL'),
('Ford', 'Territory', 2022, 2026, '1.5L EcoBoost Turbo', 'GASOLINE'),
('Ford', 'Transit', 2019, 2026, '2.2L / 2.3L TDCi Diesel', 'DIESEL'),

-- Mitsubishi
('Mitsubishi', 'Xforce', 2024, 2026, '1.5L MIVEC (Xăng)', 'GASOLINE'),
('Mitsubishi', 'Outlander', 2018, 2025, '2.0L / 2.4L MIVEC', 'GASOLINE'),
('Mitsubishi', 'Triton', 2019, 2026, '2.4L MIVEC Diesel', 'DIESEL'),
('Mitsubishi', 'Attrage', 2018, 2025, '1.2L MIVEC 3A92', 'GASOLINE'),

-- Mazda
('Mazda', 'CX-3', 2021, 2026, '1.5L SkyActiv-G (Xăng)', 'GASOLINE'),
('Mazda', 'CX-8', 2019, 2026, '2.5L SkyActiv-G (Xăng)', 'GASOLINE'),
('Mazda', 'Mazda 2', 2018, 2025, '1.5L SkyActiv-G (Xăng)', 'GASOLINE'),
('Mazda', 'Mazda 6', 2018, 2025, '2.0L / 2.5L SkyActiv-G', 'GASOLINE'),

-- MG, Suzuki, Isuzu, BMW, Lexus, Mercedes-Benz
('MG', 'MG5', 2022, 2026, '1.5L DOHC (Xăng)', 'GASOLINE'),
('MG', 'ZS', 2021, 2026, '1.5L DOHC (Xăng)', 'GASOLINE'),
('MG', 'MG4 EV', 2024, 2026, 'Electric 125kW / 150kW', 'ELECTRIC'),
('Suzuki', 'XL7', 2020, 2026, '1.5L K15B / SHVS Hybrid', 'HYBRID'),
('Suzuki', 'Swift', 2018, 2025, '1.2L K12M (Xăng)', 'GASOLINE'),
('Isuzu', 'D-Max', 2021, 2026, '1.9L RZ4E-TC Diesel', 'DIESEL'),
('Isuzu', 'mu-X', 2021, 2026, '1.9L RZ4E-TC Diesel', 'DIESEL'),
('BMW', '320i / 330i (G20)', 2019, 2026, '2.0L TwinPower Turbo B48', 'GASOLINE'),
('BMW', 'X3 (G01)', 2019, 2026, '2.0L TwinPower Turbo B48', 'GASOLINE'),
('BMW', 'iX3', 2023, 2026, 'Electric 210kW (80kWh)', 'ELECTRIC'),
('Lexus', 'RX 350 / 350h', 2022, 2026, '2.4L Turbo / 2.5L Hybrid', 'HYBRID'),
('Lexus', 'ES 250 / 300h', 2019, 2026, '2.5L A25A-FKS / Hybrid', 'HYBRID'),
('Mercedes-Benz', 'GLC 200 / 300', 2020, 2026, '2.0L Mild-Hybrid M254', 'HYBRID'),
('Mercedes-Benz', 'E-Class (W213)', 2018, 2025, '2.0L M264 Turbo', 'GASOLINE'),
('Wuling', 'HongGuang MiniEV', 2023, 2026, 'Motor Điện 20kW (LFP)', 'ELECTRIC')
ON CONFLICT (make, model, year_from, year_to, engine) DO NOTHING;

-- +goose Down
-- Non-destructive seed migration
SELECT 1;
