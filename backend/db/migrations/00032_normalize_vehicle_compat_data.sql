-- +goose Up
-- Normalize vehicle models, product grades, compatibility positions, and add confidence flag.

ALTER TABLE product_vehicle_compatibilities
    ADD COLUMN IF NOT EXISTS confidence VARCHAR(20) NOT NULL DEFAULT 'unknown';

ALTER TABLE product_vehicle_compatibilities
    DROP CONSTRAINT IF EXISTS chk_compat_confidence;

ALTER TABLE product_vehicle_compatibilities
    ADD CONSTRAINT chk_compat_confidence CHECK (confidence IN ('verified', 'seller_declared', 'unknown'));

UPDATE product_vehicle_compatibilities
SET position = CASE
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('FRONT_AXLE', 'FRONT', 'TRUOC', 'TRƯỚC', 'PHANH TRƯỚC', 'BÁNH TRƯỚC') THEN 'FRONT_AXLE'
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('REAR_AXLE', 'REAR', 'SAU', 'PHANH SAU', 'BÁNH SAU') THEN 'REAR_AXLE'
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('ENGINE_BAY', 'ENGINE', 'ĐỘNG CƠ', 'DONG CO', 'KHOANG MÁY') THEN 'ENGINE_BAY'
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('FRONT_SUSPENSION', 'GẦM TRƯỚC', 'GAM TRUOC', 'GIẢM XÓC TRƯỚC') THEN 'FRONT_SUSPENSION'
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('REAR_SUSPENSION', 'GẦM SAU', 'GAM SAU', 'GIẢM XÓC SAU') THEN 'REAR_SUSPENSION'
    WHEN UPPER(TRIM(COALESCE(position, ''))) IN ('CABIN', 'INTERIOR', 'NỘI THẤT', 'ĐIỀU HÒA', 'LỌC GIÓ ĐIỀU HÒA') THEN 'CABIN'
    ELSE 'FULL_VEHICLE'
END
WHERE position IS NULL
   OR UPPER(TRIM(position)) NOT IN (
       'FRONT_AXLE', 'REAR_AXLE', 'ENGINE_BAY',
       'FRONT_SUSPENSION', 'REAR_SUSPENSION', 'CABIN', 'FULL_VEHICLE'
   );

-- Remove duplicated make prefix such as "Mazda Mazda 2" -> "Mazda 2".
UPDATE vehicles
SET model = TRIM(SUBSTRING(model FROM LENGTH(make) + 2))
WHERE LOWER(model) LIKE LOWER(make || ' ' || make || '%')
  AND LENGTH(TRIM(SUBSTRING(model FROM LENGTH(make) + 2))) > 0;

UPDATE products
SET grade = CASE
    WHEN UPPER(TRIM(COALESCE(grade, ''))) IN ('GENUINE', 'OEM_GENUINE', 'CHÍNH HÃNG', 'CHINH HANG') THEN 'GENUINE'
    WHEN UPPER(TRIM(COALESCE(grade, ''))) IN ('OEM') THEN 'OEM'
    ELSE 'AFTERMARKET_PREMIUM'
END
WHERE grade IS NULL
   OR UPPER(TRIM(grade)) NOT IN ('GENUINE', 'OEM', 'AFTERMARKET_PREMIUM');

-- +goose Down
ALTER TABLE product_vehicle_compatibilities
    DROP CONSTRAINT IF EXISTS chk_compat_confidence;

ALTER TABLE product_vehicle_compatibilities
    DROP COLUMN IF EXISTS confidence;
