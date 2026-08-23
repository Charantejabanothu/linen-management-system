-- Linen Management System sample data for MySQL.
-- Run after starting the backend once so tables are created:
--   mysql -u root -p linen < scripts/linen-store-sample-data.sql
--
-- Demo logins:
--   ADMINDEMO / Admin@123
--   SUPPORTDEMO / Support@123
--   USERDEMO / User@123

INSERT INTO users
  (full_name, email, phone, user_id, role, password_hash, password_salt)
VALUES
  (
    'Demo Admin',
    'admin.demo@linen.local',
    '9000000001',
    'ADMINDEMO',
    'admin',
    'aac602076d8223719eeb420ba3e3d20c1ca9a724bdcd24ce97354070928b6e2ab2fca85b58cd13dafe835fcc6c777da87e936a4f37c034238d551808acd5d36d',
    '11111111111111111111111111111111'
  ),
  (
    'Nandhini Demo',
    'user.demo@linen.local',
    '9000000003',
    'USERDEMO',
    'user',
    '2426415784a47163c691b234ff40d7ed31d018b313b551c3d9773ff38f3ce262b1d37cda3106c373484753f352329b62241cb65b10753d79920deebf4ee6ec87',
    '33333333333333333333333333333333'
  )
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  email = VALUES(email),
  phone = VALUES(phone),
  role = VALUES(role),
  password_hash = VALUES(password_hash),
  password_salt = VALUES(password_salt);

INSERT INTO support_staff
  (full_name, email, phone, user_id, password_hash, password_salt)
VALUES
  (
    'Support Staff Demo',
    'support.demo@linen.local',
    '9000000002',
    'SUPPORTDEMO',
    '80a445110326890440a4f290f9a0e9282623bd9d866a42d091493851b7c90a2b29fca40e74b9ad8f746f74e1adf0efcc56e8c27f5a8b52d7816f3eb89dfc8f9a',
    '22222222222222222222222222222222'
  )
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  email = VALUES(email),
  phone = VALUES(phone),
  password_hash = VALUES(password_hash),
  password_salt = VALUES(password_salt);

DELETE FROM linen WHERE user_name IN ('Nandhini Demo', 'Sanvi Demo');
DELETE FROM complaints WHERE user_id IN ('USERDEMO', 'USERSANVI123');
DELETE FROM feedback WHERE user_id IN ('USERDEMO', 'USERSANVI123');
DELETE FROM dirty_collections WHERE support_staff_id = 'SUPPORTDEMO';

INSERT INTO linen
  (user_name, room_no, item, quantity, priority, location, desired_date, notes, status, created_at)
VALUES
  ('Nandhini Demo', '203', 'Ward Bed Sheets (Single) x3, Standard Pillowcases x6', 9, 'High', 'Pediatrics', CURDATE(), 'Needed before evening round.', 'Accepted', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
  ('Nandhini Demo', '256', 'Patient Gowns (Standard Unisex) x5', 5, 'Normal', 'General Ward', CURDATE(), 'For new admissions.', 'Issued', DATE_SUB(NOW(), INTERVAL 1 HOUR)),
  ('Sanvi Demo', '325', 'Thermal Blankets x4', 4, 'Urgent', 'ICU', CURDATE(), 'Patient transfer support.', 'Pending', DATE_SUB(NOW(), INTERVAL 25 MINUTE)),
  ('Sanvi Demo', '410', 'Sterile OR Towels (Heavy) x8', 8, 'High', 'Surgery', DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Keep packed separately.', 'Rejected', DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO complaints
  (user_name, user_id, room_no, item, quantity, location, description, response_message, responded_at, status, created_at)
VALUES
  ('Nandhini Demo', 'USERDEMO', '203', 'Ward Bed Sheets (Single)', 2, 'Pediatrics', 'Two requested bedsheets have not arrived.', NULL, NULL, 'Open', DATE_SUB(NOW(), INTERVAL 40 MINUTE)),
  ('Sanvi Demo', 'USERSANVI123', '325', 'Thermal Blankets', 1, 'ICU', 'One thermal blanket is missing from the delivery.', 'Sorry for this mistake, our team will deliver it soon.', DATE_SUB(NOW(), INTERVAL 20 MINUTE), 'In Review', DATE_SUB(NOW(), INTERVAL 2 HOUR));

INSERT INTO feedback
  (user_name, user_id, rating, comments, created_at)
VALUES
  ('Nandhini Demo', 'USERDEMO', 5, 'Fast linen delivery and clean packing.', DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Sanvi Demo', 'USERSANVI123', 4, 'Good service, towels can be packed better.', DATE_SUB(NOW(), INTERVAL 2 DAY));

INSERT INTO dirty_collections
  (item_type, department, collected_by, support_staff_id, quantity, collected_at)
VALUES
  ('Ward Bed Sheets (Single)', 'Pediatrics', 'Support Staff Demo', 'SUPPORTDEMO', 18, DATE_SUB(NOW(), INTERVAL 4 HOUR)),
  ('Thermal Blankets', 'ICU', 'Support Staff Demo', 'SUPPORTDEMO', 12, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
  ('Patient Gowns (Standard Unisex)', 'General Ward', 'Support Staff Demo', 'SUPPORTDEMO', 16, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
  ('Standard Pillowcases', 'Pediatrics', 'Support Staff Demo', 'SUPPORTDEMO', 24, DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Surgical Scrubs (Teal - M)', 'Surgery', 'Support Staff Demo', 'SUPPORTDEMO', 10, DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO operational_state (state_key, state_json)
VALUES
  (
    'items',
    JSON_ARRAY(
      JSON_OBJECT('id', 'linen-1', 'name', 'Ward Bed Sheets (Single)', 'type', 'bedding', 'total', 450, 'available', 360, 'inUse', 36, 'dirty', 54, 'parLevel', 450, 'category', 'Bedding', 'clean', 360),
      JSON_OBJECT('id', 'linen-2', 'name', 'ICU Heavy-Duty Sheets', 'type', 'bedding', 'total', 180, 'available', 132, 'inUse', 18, 'dirty', 30, 'parLevel', 180, 'category', 'Bedding', 'clean', 132),
      JSON_OBJECT('id', 'linen-3', 'name', 'Thermal Blankets', 'type', 'bedding', 'total', 120, 'available', 76, 'inUse', 20, 'dirty', 24, 'parLevel', 120, 'category', 'Bedding', 'clean', 76),
      JSON_OBJECT('id', 'linen-4', 'name', 'Patient Gowns (Standard Unisex)', 'type', 'apparel', 'total', 400, 'available', 286, 'inUse', 58, 'dirty', 56, 'parLevel', 400, 'category', 'Apparel', 'clean', 286),
      JSON_OBJECT('id', 'linen-5', 'name', 'Surgical Scrubs (Teal - M)', 'type', 'apparel', 'total', 220, 'available', 152, 'inUse', 28, 'dirty', 40, 'parLevel', 220, 'category', 'Apparel', 'clean', 152),
      JSON_OBJECT('id', 'linen-6', 'name', 'Surgical Scrubs (Teal - L)', 'type', 'apparel', 'total', 200, 'available', 138, 'inUse', 24, 'dirty', 38, 'parLevel', 200, 'category', 'Apparel', 'clean', 138),
      JSON_OBJECT('id', 'linen-7', 'name', 'Sterile OR Towels (Heavy)', 'type', 'towels', 'total', 250, 'available', 196, 'inUse', 26, 'dirty', 28, 'parLevel', 250, 'category', 'Towels', 'clean', 196),
      JSON_OBJECT('id', 'linen-8', 'name', 'Standard Pillowcases', 'type', 'bedding', 'total', 550, 'available', 438, 'inUse', 52, 'dirty', 60, 'parLevel', 550, 'category', 'Bedding', 'clean', 438)
    )
  ),
  (
    'staff',
    JSON_ARRAY(
      JSON_OBJECT('id', 'staff-1', 'name', 'Support Staff Demo', 'role', 'Supervisor', 'status', 'active', 'efficiency', 92, 'completedToday', 7, 'avatarColor', 'bg-blue-500 text-white'),
      JSON_OBJECT('id', 'staff-2', 'name', 'Sarah Jenkins', 'role', 'Operator', 'status', 'active', 'efficiency', 86, 'completedToday', 5, 'avatarColor', 'bg-emerald-500 text-white'),
      JSON_OBJECT('id', 'staff-3', 'name', 'Marcus Brody', 'role', 'Transporter', 'status', 'break', 'efficiency', 78, 'completedToday', 3, 'avatarColor', 'bg-violet-500 text-white')
    )
  ),
  (
    'batches',
    JSON_ARRAY(
      JSON_OBJECT(
        'id', 'B-DEMO-101', 'weight', 18, 'itemCount', 18, 'type', 'Ward Bed Sheets (Single)', 'status', 'washing',
        'assignedTo', 'Support Staff Demo', 'machineId', 'Washer #1', 'startedAt', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 35 MINUTE), '%Y-%m-%dT%H:%i:%s.000Z'),
        'estimatedMinutes', 90, 'elapsedMinutes', 35, 'inventoryDeducted', true,
        'inventoryAllocations', JSON_ARRAY(JSON_OBJECT('itemId', 'linen-1', 'itemName', 'Ward Bed Sheets (Single)', 'quantity', 18))
      ),
      JSON_OBJECT(
        'id', 'B-DEMO-102', 'weight', 12, 'itemCount', 12, 'type', 'Thermal Blankets', 'status', 'drying',
        'assignedTo', 'Sarah Jenkins', 'machineId', 'Dryer #3', 'startedAt', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 65 MINUTE), '%Y-%m-%dT%H:%i:%s.000Z'),
        'estimatedMinutes', 105, 'elapsedMinutes', 65, 'inventoryDeducted', true,
        'inventoryAllocations', JSON_ARRAY(JSON_OBJECT('itemId', 'linen-3', 'itemName', 'Thermal Blankets', 'quantity', 12))
      ),
      JSON_OBJECT(
        'id', 'B-DEMO-103', 'weight', 10, 'itemCount', 10, 'type', 'Standard Pillowcases', 'status', 'completed',
        'assignedTo', 'Support Staff Demo', 'estimatedMinutes', 70, 'elapsedMinutes', 70, 'inventoryDeducted', true, 'cleaningRecorded', true,
        'inventoryAllocations', JSON_ARRAY(JSON_OBJECT('itemId', 'linen-8', 'itemName', 'Standard Pillowcases', 'quantity', 10))
      )
    )
  ),
  (
    'cleaningRecords',
    JSON_ARRAY(
      JSON_OBJECT('id', 'clean-demo-1', 'itemType', 'Standard Pillowcases', 'cleanedBy', 'Support Staff Demo', 'quantity', 10, 'cleanedAt', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 30 MINUTE), '%Y-%m-%dT%H:%i:%s.000Z')),
      JSON_OBJECT('id', 'clean-demo-2', 'itemType', 'Patient Gowns (Standard Unisex)', 'cleanedBy', 'Sarah Jenkins', 'quantity', 14, 'cleanedAt', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%s.000Z'))
    )
  ),
  (
    'storeSubmissions',
    JSON_ARRAY(
      JSON_OBJECT('id', 'store-demo-1', 'batchId', 'B-DEMO-090', 'itemType', 'Patient Gowns (Standard Unisex)', 'submittedBy', 'Support Staff Demo', 'quantity', 8, 'submittedAt', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%s.000Z'))
    )
  ),
  (
    'logs',
    JSON_ARRAY(
      JSON_OBJECT('id', 'log-demo-1', 'timestamp', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 25 MINUTE), '%Y-%m-%dT%H:%i:%s.000Z'), 'type', 'success', 'message', 'Sample data loaded for linen store demo.', 'actor', 'Seed Script'),
      JSON_OBJECT('id', 'log-demo-2', 'timestamp', DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 1 HOUR), '%Y-%m-%dT%H:%i:%s.000Z'), 'type', 'info', 'message', 'Demo dirty cloths collected and ready for washing.', 'actor', 'Support Staff Demo')
    )
  ),
  ('cycleTimingRules', JSON_ARRAY(JSON_OBJECT('start', 0, 'end', 35, 'status', 'washing'), JSON_OBJECT('start', 36, 'end', 70, 'status', 'drying'), JSON_OBJECT('start', 71, 'end', 95, 'status', 'folding'), JSON_OBJECT('start', 96, 'end', 100, 'status', 'completed'))),
  ('requestInventoryAssignments', JSON_ARRAY()),
  ('dirtyCollectionInventoryAssignments', JSON_ARRAY())
ON DUPLICATE KEY UPDATE
  state_json = VALUES(state_json);
