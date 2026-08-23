-- Linen master dataset and related tables for MySQL.
-- The FastAPI backend creates these automatically on startup.
-- Manual run:
--   mysql -u root -p linen < scripts/linen-master-dataset.sql

CREATE TABLE IF NOT EXISTS linen_types (
  type_key VARCHAR(60) NOT NULL,
  type_name VARCHAR(100) NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (type_key),
  UNIQUE KEY unique_linen_type_name (type_name)
);

CREATE TABLE IF NOT EXISTS linen_master (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  linen_code VARCHAR(60) NULL,
  item_name VARCHAR(160) NOT NULL,
  item_type VARCHAR(60) NOT NULL DEFAULT 'bedding',
  size_label VARCHAR(60) NULL,
  available INT UNSIGNED NOT NULL DEFAULT 0,
  in_use INT UNSIGNED NOT NULL DEFAULT 0,
  dirty INT UNSIGNED NOT NULL DEFAULT 0,
  in_laundry INT UNSIGNED NOT NULL DEFAULT 0,
  damaged INT UNSIGNED NOT NULL DEFAULT 0,
  total INT UNSIGNED NOT NULL DEFAULT 0,
  par_level INT UNSIGNED NOT NULL DEFAULT 0,
  department_default VARCHAR(100) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY unique_linen_master_code (linen_code),
  UNIQUE KEY unique_linen_master_item_name (item_name)
);

CREATE TABLE IF NOT EXISTS department_linen_usage (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  department VARCHAR(100) NOT NULL,
  linen_master_id INT UNSIGNED NOT NULL,
  par_level INT UNSIGNED NOT NULL DEFAULT 0,
  usual_daily_usage INT UNSIGNED NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY unique_department_linen (department, linen_master_id),
  KEY department_linen_usage_linen_idx (linen_master_id)
);

CREATE TABLE IF NOT EXISTS linen_movements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  linen_master_id INT UNSIGNED NULL,
  item_name VARCHAR(160) NOT NULL,
  movement_type ENUM('received', 'issued', 'dirty_collected', 'laundry_in', 'laundry_out', 'store_submitted', 'damaged', 'lost', 'adjustment') NOT NULL,
  department VARCHAR(100) NULL,
  quantity INT UNSIGNED NOT NULL,
  actor VARCHAR(120) NULL,
  reference_type VARCHAR(60) NULL,
  reference_id VARCHAR(80) NULL,
  movement_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY linen_movements_linen_idx (linen_master_id),
  KEY linen_movements_type_idx (movement_type),
  KEY linen_movements_date_idx (movement_at)
);

CREATE TABLE IF NOT EXISTS linen_loss_damage (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  linen_master_id INT UNSIGNED NULL,
  item_name VARCHAR(160) NOT NULL,
  department VARCHAR(100) NULL,
  quantity INT UNSIGNED NOT NULL,
  reason ENUM('damaged', 'lost', 'discarded') NOT NULL DEFAULT 'damaged',
  reported_by VARCHAR(120) NULL,
  notes TEXT NULL,
  reported_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY linen_loss_damage_linen_idx (linen_master_id),
  KEY linen_loss_damage_reason_idx (reason)
);

INSERT IGNORE INTO linen_types (type_key, type_name, description)
VALUES
  ('bedding', 'Bedding', 'Bed sheets, pillow covers, draw sheets, and ICU sheets'),
  ('towels', 'Towels', 'Bath towels, OR towels, and utility towels'),
  ('patient_wear', 'Patient Wear', 'Patient gowns, robes, and ward clothing'),
  ('staff_wear', 'Staff Wear', 'Scrubs, coats, aprons, and staff uniforms'),
  ('surgical_linen', 'Surgical Linen', 'Sterile theatre and procedure linen'),
  ('blankets', 'Blankets', 'Thermal blankets and ward blankets'),
  ('housekeeping', 'Housekeeping Linen', 'Cleaning cloths and housekeeping linen');

INSERT IGNORE INTO linen_master
  (linen_code, item_name, item_type, size_label, available, in_use, dirty, in_laundry, damaged, total, par_level, department_default)
VALUES
  ('LIN-BED-001', 'Ward Bed Sheets (Single)', 'bedding', 'Single', 360, 36, 54, 0, 0, 450, 450, 'General Ward'),
  ('LIN-BED-002', 'ICU Heavy-Duty Sheets', 'bedding', 'ICU', 132, 18, 30, 0, 0, 180, 180, 'ICU'),
  ('LIN-BLK-001', 'Thermal Blankets', 'blankets', 'Standard', 76, 20, 24, 0, 0, 120, 120, 'ICU'),
  ('LIN-PAT-001', 'Patient Gowns (Standard Unisex)', 'patient_wear', 'Standard', 286, 58, 56, 0, 0, 400, 400, 'General Ward'),
  ('LIN-STA-001', 'Surgical Scrubs (Teal - M)', 'staff_wear', 'M', 152, 28, 40, 0, 0, 220, 220, 'Surgery'),
  ('LIN-STA-002', 'Surgical Scrubs (Teal - L)', 'staff_wear', 'L', 138, 24, 38, 0, 0, 200, 200, 'Surgery'),
  ('LIN-SUR-001', 'Sterile OR Towels (Heavy)', 'surgical_linen', 'Heavy', 196, 26, 28, 0, 0, 250, 250, 'Surgery'),
  ('LIN-BED-003', 'Standard Pillowcases', 'bedding', 'Standard', 438, 52, 60, 0, 0, 550, 550, 'General Ward');

INSERT IGNORE INTO department_linen_usage
  (department, linen_master_id, par_level, usual_daily_usage, notes)
SELECT department_default, id, par_level, GREATEST(1, ROUND(total * 0.08)),
       CONCAT('Default usage plan for ', item_name)
FROM linen_master
WHERE department_default IS NOT NULL AND department_default <> '';

SELECT
  COALESCE(t.type_name, m.item_type) AS linen_type,
  COUNT(m.id) AS item_count,
  SUM(m.total) AS total_linen,
  SUM(m.available) AS available_clean,
  SUM(m.in_use) AS in_use,
  SUM(m.dirty) AS dirty,
  SUM(m.in_laundry) AS in_laundry,
  SUM(m.damaged) AS damaged
FROM linen_master m
LEFT JOIN linen_types t ON t.type_key = m.item_type
GROUP BY COALESCE(t.type_name, m.item_type)
ORDER BY linen_type;
