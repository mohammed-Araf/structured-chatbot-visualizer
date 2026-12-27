import type { CellValue, ColumnDef, Persona, Sensitivity, TableDef, TableId } from './types';

/**
 * Synthetic dataset for "Lumora Living Inc." — a fictional smart-home & lifestyle
 * product company. Every name, email, phone number and figure is invented for
 * demonstration purposes; nothing here is real personal data.
 */

export const COMPANY = {
  name: 'Lumora Living Inc.',
  tagline: 'Smart-home & lifestyle products · online + 10 retail stores',
  hq: 'Austin, TX',
  currency: 'USD',
  fiscalYear: 2026,
};

function table(
  id: TableId,
  label: string,
  icon: string,
  accent: string,
  sensitivity: Sensitivity,
  description: string,
  columns: ColumnDef[],
  rows: Record<string, CellValue>[],
): TableDef {
  return { id, label, icon, accent, sensitivity, description, columns, rows };
}

const employees = table(
  'employees',
  'employees',
  '🧑‍💼',
  '#FF9EC4',
  'Internal',
  'Company directory — one row per employee. Contains contact PII (email, phone).',
  [
    { key: 'id', label: 'emp_id', width: 60 },
    { key: 'name', label: 'full_name', width: 142 },
    { key: 'title', label: 'job_title', width: 156 },
    { key: 'department', label: 'department', width: 114 },
    { key: 'manager_id', label: 'manager', width: 64 },
    { key: 'email', label: 'email', width: 200, pii: true },
    { key: 'phone', label: 'phone', width: 128, pii: true },
    { key: 'location', label: 'location', width: 128 },
    { key: 'join_date', label: 'join_date', width: 90 },
    { key: 'employment_type', label: 'type', width: 84 },
  ],
  [
    { id: 'E001', name: 'Aditi Rao', title: 'Chief Executive Officer', department: 'Executive', manager_id: '—', email: 'aditi.rao@lumoraliving.example', phone: '+1-512-555-0101', location: 'Austin, TX', join_date: '2018-03-12', employment_type: 'Full-time' },
    { id: 'E002', name: 'Daniel Okafor', title: 'Chief Financial Officer', department: 'Finance', manager_id: 'E001', email: 'daniel.okafor@lumoraliving.example', phone: '+1-512-555-0102', location: 'Austin, TX', join_date: '2018-06-01', employment_type: 'Full-time' },
    { id: 'E003', name: 'Sofia Iyer', title: 'Engineering Manager', department: 'Engineering', manager_id: 'E001', email: 'sofia.iyer@lumoraliving.example', phone: '+1-512-555-0103', location: 'Austin, TX', join_date: '2019-09-16', employment_type: 'Full-time' },
    { id: 'E004', name: 'Maya Fernandes', title: 'Product Design Intern', department: 'Product Design', manager_id: 'E009', email: 'maya.fernandes@lumoraliving.example', phone: '+1-512-555-0104', location: 'Austin, TX', join_date: '2026-01-05', employment_type: 'Intern' },
    { id: 'E005', name: 'Ethan Brooks', title: 'Senior Software Engineer', department: 'Engineering', manager_id: 'E003', email: 'ethan.brooks@lumoraliving.example', phone: '+1-512-555-0105', location: 'Austin, TX', join_date: '2020-02-24', employment_type: 'Full-time' },
    { id: 'E006', name: 'Divya Sharma', title: 'Software Engineer', department: 'Engineering', manager_id: 'E003', email: 'divya.sharma@lumoraliving.example', phone: '+1-512-555-0106', location: 'Austin, TX', join_date: '2022-07-11', employment_type: 'Full-time' },
    { id: 'E007', name: 'Arjun Mehta', title: 'Software Engineer', department: 'Engineering', manager_id: 'E003', email: 'arjun.mehta@lumoraliving.example', phone: '+1-512-555-0107', location: 'Austin, TX', join_date: '2023-01-09', employment_type: 'Full-time' },
    { id: 'E008', name: 'Grace Liu', title: 'QA Engineer', department: 'Engineering', manager_id: 'E003', email: 'grace.liu@lumoraliving.example', phone: '+1-512-555-0108', location: 'Seattle, WA', join_date: '2022-10-03', employment_type: 'Full-time' },
    { id: 'E009', name: 'Isabella Rossi', title: 'Design Lead', department: 'Product Design', manager_id: 'E001', email: 'isabella.rossi@lumoraliving.example', phone: '+1-512-555-0109', location: 'Austin, TX', join_date: '2019-04-22', employment_type: 'Full-time' },
    { id: 'E010', name: 'Neha Kapoor', title: 'HR Business Partner', department: 'People', manager_id: 'E001', email: 'neha.kapoor@lumoraliving.example', phone: '+1-512-555-0110', location: 'Austin, TX', join_date: '2021-05-17', employment_type: 'Full-time' },
    { id: 'E011', name: 'James Whitfield', title: 'VP of Sales', department: 'Sales', manager_id: 'E001', email: 'james.whitfield@lumoraliving.example', phone: '+1-512-555-0111', location: 'Austin, TX', join_date: '2018-11-05', employment_type: 'Full-time' },
    { id: 'E012', name: 'Rohan Shetty', title: 'Finance Analyst', department: 'Finance', manager_id: 'E002', email: 'rohan.shetty@lumoraliving.example', phone: '+1-512-555-0112', location: 'Austin, TX', join_date: '2023-08-14', employment_type: 'Full-time' },
    { id: 'E013', name: 'Chloe Dubois', title: 'Marketing Manager', department: 'Marketing', manager_id: 'E001', email: 'chloe.dubois@lumoraliving.example', phone: '+1-512-555-0113', location: 'New York, NY', join_date: '2020-06-29', employment_type: 'Full-time' },
    { id: 'E014', name: "Liam O'Connor", title: 'Customer Success Lead', department: 'Customer Success', manager_id: 'E001', email: 'liam.oconnor@lumoraliving.example', phone: '+1-512-555-0114', location: 'Austin, TX', join_date: '2021-02-08', employment_type: 'Full-time' },
    { id: 'E015', name: 'Aisha Bello', title: 'Operations Manager', department: 'Operations', manager_id: 'E001', email: 'aisha.bello@lumoraliving.example', phone: '+1-512-555-0115', location: 'Austin, TX', join_date: '2020-09-14', employment_type: 'Full-time' },
    { id: 'E016', name: 'Noah Kim', title: 'Retail Store Manager', department: 'Retail', manager_id: 'E015', email: 'noah.kim@lumoraliving.example', phone: '+1-512-555-0116', location: 'Austin, TX', join_date: '2021-11-01', employment_type: 'Full-time' },
    { id: 'E017', name: 'Zara Ahmed', title: 'Sales Associate', department: 'Retail', manager_id: 'E016', email: 'zara.ahmed@lumoraliving.example', phone: '+1-512-555-0117', location: 'Austin, TX', join_date: '2024-03-18', employment_type: 'Full-time' },
    { id: 'E018', name: 'Lucas Pereira', title: 'Data Analyst', department: 'Engineering', manager_id: 'E003', email: 'lucas.pereira@lumoraliving.example', phone: '+1-512-555-0118', location: 'Austin, TX', join_date: '2024-06-03', employment_type: 'Full-time' },
  ],
);

const salaries = table(
  'salaries',
  'salaries',
  '💰',
  '#FFD43B',
  'Restricted',
  'Annual compensation per employee (USD). Highly confidential — restricted to the employee, their manager, HR, Finance and the CEO.',
  [
    { key: 'salary_id', label: 'salary_id', width: 78 },
    { key: 'employee_id', label: 'emp_id', width: 72 },
    { key: 'base', label: 'base_usd', width: 88, align: 'right' },
    { key: 'bonus', label: 'bonus_usd', width: 90, align: 'right' },
    { key: 'stock_value', label: 'stock_usd', width: 92, align: 'right' },
    { key: 'currency', label: 'currency', width: 72 },
    { key: 'band', label: 'band', width: 64 },
    { key: 'effective_date', label: 'effective', width: 90 },
  ],
  [
    { salary_id: 'SAL-001', employee_id: 'E001', base: 420000, bonus: 180000, stock_value: 950000, currency: 'USD', band: 'EX-1', effective_date: '2026-01-01' },
    { salary_id: 'SAL-002', employee_id: 'E002', base: 360000, bonus: 120000, stock_value: 480000, currency: 'USD', band: 'EX-2', effective_date: '2026-01-01' },
    { salary_id: 'SAL-003', employee_id: 'E003', base: 205000, bonus: 35000, stock_value: 140000, currency: 'USD', band: 'M-3', effective_date: '2026-01-01' },
    { salary_id: 'SAL-004', employee_id: 'E004', base: 48000, bonus: 2000, stock_value: 0, currency: 'USD', band: 'IC-1', effective_date: '2026-01-05' },
    { salary_id: 'SAL-005', employee_id: 'E005', base: 178000, bonus: 22000, stock_value: 110000, currency: 'USD', band: 'IC-5', effective_date: '2026-01-01' },
    { salary_id: 'SAL-006', employee_id: 'E006', base: 132000, bonus: 12000, stock_value: 60000, currency: 'USD', band: 'IC-3', effective_date: '2026-01-01' },
    { salary_id: 'SAL-007', employee_id: 'E007', base: 118000, bonus: 10000, stock_value: 45000, currency: 'USD', band: 'IC-3', effective_date: '2026-01-01' },
    { salary_id: 'SAL-008', employee_id: 'E008', base: 112000, bonus: 9000, stock_value: 30000, currency: 'USD', band: 'IC-3', effective_date: '2026-01-01' },
    { salary_id: 'SAL-009', employee_id: 'E009', base: 188000, bonus: 25000, stock_value: 120000, currency: 'USD', band: 'M-2', effective_date: '2026-01-01' },
    { salary_id: 'SAL-010', employee_id: 'E010', base: 124000, bonus: 12000, stock_value: 35000, currency: 'USD', band: 'IC-4', effective_date: '2026-01-01' },
    { salary_id: 'SAL-011', employee_id: 'E011', base: 230000, bonus: 85000, stock_value: 210000, currency: 'USD', band: 'M-4', effective_date: '2026-01-01' },
    { salary_id: 'SAL-012', employee_id: 'E012', base: 96000, bonus: 8000, stock_value: 15000, currency: 'USD', band: 'IC-2', effective_date: '2026-01-01' },
    { salary_id: 'SAL-013', employee_id: 'E013', base: 142000, bonus: 18000, stock_value: 50000, currency: 'USD', band: 'M-2', effective_date: '2026-01-01' },
    { salary_id: 'SAL-014', employee_id: 'E014', base: 128000, bonus: 14000, stock_value: 30000, currency: 'USD', band: 'M-1', effective_date: '2026-01-01' },
    { salary_id: 'SAL-015', employee_id: 'E015', base: 135000, bonus: 16000, stock_value: 40000, currency: 'USD', band: 'M-2', effective_date: '2026-01-01' },
    { salary_id: 'SAL-016', employee_id: 'E016', base: 86000, bonus: 10000, stock_value: 12000, currency: 'USD', band: 'M-1', effective_date: '2026-01-01' },
    { salary_id: 'SAL-017', employee_id: 'E017', base: 52000, bonus: 3000, stock_value: 0, currency: 'USD', band: 'IC-1', effective_date: '2026-01-01' },
    { salary_id: 'SAL-018', employee_id: 'E018', base: 108000, bonus: 8000, stock_value: 20000, currency: 'USD', band: 'IC-3', effective_date: '2026-01-01' },
  ],
);

const customers = table(
  'customers',
  'customers',
  '🛍️',
  '#FFB067',
  'Confidential',
  'Customer master (retail + B2B accounts). name, email and phone are PII columns.',
  [
    { key: 'customer_id', label: 'cust_id', width: 80 },
    { key: 'name', label: 'name', width: 176, pii: true },
    { key: 'email', label: 'email', width: 204, pii: true },
    { key: 'phone', label: 'phone', width: 130, pii: true },
    { key: 'city', label: 'city', width: 122 },
    { key: 'state', label: 'state', width: 50 },
    { key: 'segment', label: 'segment', width: 86 },
    { key: 'loyalty_tier', label: 'tier', width: 70 },
    { key: 'joined_date', label: 'joined', width: 86 },
    { key: 'lifetime_value', label: 'ltv_usd', width: 88, align: 'right' },
  ],
  [
    { customer_id: 'C001', name: 'Olivia Bennett', email: 'olivia.bennett@example.com', phone: '+1-512-555-0201', city: 'Austin', state: 'TX', segment: 'Consumer', loyalty_tier: 'Gold', joined_date: '2023-04-12', lifetime_value: 4820 },
    { customer_id: 'C002', name: 'Raj Patel', email: 'raj.patel@example.com', phone: '+1-469-555-0202', city: 'Dallas', state: 'TX', segment: 'Consumer', loyalty_tier: 'Silver', joined_date: '2024-01-30', lifetime_value: 2150 },
    { customer_id: 'C003', name: 'Hannah Kim', email: 'hannah.kim@example.com', phone: '+1-415-555-0203', city: 'San Francisco', state: 'CA', segment: 'Consumer', loyalty_tier: 'Platinum', joined_date: '2022-08-19', lifetime_value: 7640 },
    { customer_id: 'C004', name: 'Miguel Alvarez', email: 'miguel.alvarez@example.com', phone: '+1-305-555-0204', city: 'Miami', state: 'FL', segment: 'Consumer', loyalty_tier: 'Bronze', joined_date: '2025-02-14', lifetime_value: 640 },
    { customer_id: 'C005', name: 'Brightline Offices LLC', email: 'ops@brightline.example.com', phone: '+1-512-555-0205', city: 'Austin', state: 'TX', segment: 'SMB', loyalty_tier: 'Gold', joined_date: '2023-11-02', lifetime_value: 18900 },
    { customer_id: 'C006', name: 'Sophie Laurent', email: 'sophie.laurent@example.com', phone: '+1-212-555-0206', city: 'New York', state: 'NY', segment: 'Consumer', loyalty_tier: 'Silver', joined_date: '2024-06-21', lifetime_value: 1980 },
    { customer_id: 'C007', name: 'Arjun Desai', email: 'arjun.desai@example.com', phone: '+1-408-555-0207', city: 'San Jose', state: 'CA', segment: 'Consumer', loyalty_tier: 'Gold', joined_date: '2023-09-09', lifetime_value: 5230 },
    { customer_id: 'C008', name: 'Northwind Retail Group', email: 'procurement@northwind.example.com', phone: '+1-312-555-0208', city: 'Chicago', state: 'IL', segment: 'Enterprise', loyalty_tier: 'Platinum', joined_date: '2022-05-16', lifetime_value: 64500 },
    { customer_id: 'C009', name: 'Emma Johansson', email: 'emma.johansson@example.com', phone: '+1-512-555-0209', city: 'Austin', state: 'TX', segment: 'Consumer', loyalty_tier: 'Bronze', joined_date: '2025-08-03', lifetime_value: 420 },
    { customer_id: 'C010', name: 'Dev Malhotra', email: 'dev.malhotra@example.com', phone: '+1-206-555-0210', city: 'Seattle', state: 'WA', segment: 'Consumer', loyalty_tier: 'Silver', joined_date: '2024-03-27', lifetime_value: 2260 },
    { customer_id: 'C011', name: 'Camila Torres', email: 'camila.torres@example.com', phone: '+1-305-555-0211', city: 'Miami', state: 'FL', segment: 'Consumer', loyalty_tier: 'Gold', joined_date: '2023-02-11', lifetime_value: 4490 },
    { customer_id: 'C012', name: 'Hearth & Home Cafés', email: 'hello@hearthhome.example.com', phone: '+1-512-555-0212', city: 'Austin', state: 'TX', segment: 'SMB', loyalty_tier: 'Silver', joined_date: '2024-09-18', lifetime_value: 9750 },
    { customer_id: 'C013', name: 'Liam Murphy', email: 'liam.murphy@example.com', phone: '+1-617-555-0213', city: 'Boston', state: 'MA', segment: 'Consumer', loyalty_tier: 'Gold', joined_date: '2023-06-05', lifetime_value: 5120 },
    { customer_id: 'C014', name: 'Zen Fitness Studios', email: 'admin@zenfitness.example.com', phone: '+1-415-555-0214', city: 'San Francisco', state: 'CA', segment: 'SMB', loyalty_tier: 'Platinum', joined_date: '2022-12-01', lifetime_value: 27300 },
  ],
);

const products = table(
  'products',
  'products',
  '📦',
  '#7CC8FF',
  'Public',
  'Product catalogue with pricing, unit cost, stock on hand and launch date.',
  [
    { key: 'sku', label: 'sku', width: 64 },
    { key: 'name', label: 'product_name', width: 190 },
    { key: 'category', label: 'category', width: 104 },
    { key: 'unit_price', label: 'price_usd', width: 78, align: 'right' },
    { key: 'unit_cost', label: 'cost_usd', width: 76, align: 'right' },
    { key: 'stock_qty', label: 'stock', width: 62, align: 'right' },
    { key: 'warehouse', label: 'warehouse', width: 96 },
    { key: 'launch_date', label: 'launched', width: 88 },
  ],
  [
    { sku: 'P-101', name: 'Lumora Glow Mini', category: 'Smart Home', unit_price: 49, unit_cost: 18.5, stock_qty: 1240, warehouse: 'Austin DC', launch_date: '2024-02-10' },
    { sku: 'P-102', name: 'Lumora Glow Max', category: 'Smart Home', unit_price: 129, unit_cost: 52, stock_qty: 380, warehouse: 'Dallas DC', launch_date: '2023-10-05' },
    { sku: 'P-103', name: 'Halo Smart Bulb 4-pack', category: 'Lighting', unit_price: 59, unit_cost: 21, stock_qty: 860, warehouse: 'Austin DC', launch_date: '2024-05-20' },
    { sku: 'P-104', name: 'Halo Neon Strip 2m', category: 'Lighting', unit_price: 39, unit_cost: 14, stock_qty: 1500, warehouse: 'Dallas DC', launch_date: '2025-01-15' },
    { sku: 'P-105', name: 'Pulse Mini Speaker', category: 'Audio', unit_price: 79, unit_cost: 30, stock_qty: 640, warehouse: 'Austin DC', launch_date: '2023-06-12' },
    { sku: 'P-106', name: 'Pulse Studio Headphones', category: 'Audio', unit_price: 249, unit_cost: 98, stock_qty: 210, warehouse: 'Dallas DC', launch_date: '2022-11-08' },
    { sku: 'P-107', name: 'BrewMate Smart Kettle', category: 'Kitchen', unit_price: 119, unit_cost: 46, stock_qty: 145, warehouse: 'Austin DC', launch_date: '2024-09-01' },
    { sku: 'P-108', name: 'BrewMate Pour-Over Pro', category: 'Kitchen', unit_price: 189, unit_cost: 74, stock_qty: 62, warehouse: 'Dallas DC', launch_date: '2025-03-22' },
    { sku: 'P-109', name: 'Aura Sleep Band', category: 'Wearables', unit_price: 149, unit_cost: 55, stock_qty: 300, warehouse: 'Austin DC', launch_date: '2024-07-17' },
    { sku: 'P-110', name: 'Aura Fitness Ring', category: 'Wearables', unit_price: 299, unit_cost: 118, stock_qty: 85, warehouse: 'Dallas DC', launch_date: '2025-06-02' },
    { sku: 'P-111', name: 'Portal Smart Plug 2-pack', category: 'Accessories', unit_price: 29, unit_cost: 9.5, stock_qty: 2200, warehouse: 'Austin DC', launch_date: '2023-03-30' },
    { sku: 'P-112', name: 'Portal USB-C Dock', category: 'Accessories', unit_price: 69, unit_cost: 27, stock_qty: 410, warehouse: 'Dallas DC', launch_date: '2024-11-11' },
  ],
);

const stores = table(
  'stores',
  'stores',
  '🏬',
  '#FFE066',
  'Public',
  'Retail store locations that fulfil offline orders.',
  [
    { key: 'store_id', label: 'store_id', width: 66 },
    { key: 'name', label: 'store_name', width: 186 },
    { key: 'city', label: 'city', width: 122 },
    { key: 'state', label: 'state', width: 50 },
    { key: 'format', label: 'format', width: 82 },
    { key: 'opened', label: 'opened', width: 88 },
    { key: 'sq_ft', label: 'sq_ft', width: 64, align: 'right' },
    { key: 'monthly_rent', label: 'rent_usd', width: 86, align: 'right' },
  ],
  [
    { store_id: 'ST-01', name: 'Lumora Austin Flagship', city: 'Austin', state: 'TX', format: 'Flagship', opened: '2019-09-01', sq_ft: 4200, monthly_rent: 14000 },
    { store_id: 'ST-02', name: 'Lumora Dallas Galleria', city: 'Dallas', state: 'TX', format: 'Mall', opened: '2020-11-15', sq_ft: 2600, monthly_rent: 9800 },
    { store_id: 'ST-03', name: 'Lumora Houston Heights', city: 'Houston', state: 'TX', format: 'Street', opened: '2021-06-05', sq_ft: 1900, monthly_rent: 6200 },
    { store_id: 'ST-04', name: 'Lumora SF Union Square', city: 'San Francisco', state: 'CA', format: 'Mall', opened: '2021-10-20', sq_ft: 2400, monthly_rent: 16500 },
    { store_id: 'ST-05', name: 'Lumora New York SoHo', city: 'New York', state: 'NY', format: 'Street', opened: '2022-04-09', sq_ft: 2100, monthly_rent: 21000 },
    { store_id: 'ST-06', name: 'Lumora Chicago Loop', city: 'Chicago', state: 'IL', format: 'Street', opened: '2022-09-17', sq_ft: 2000, monthly_rent: 11200 },
    { store_id: 'ST-07', name: 'Lumora Miami Brickell', city: 'Miami', state: 'FL', format: 'Mall', opened: '2023-02-11', sq_ft: 2300, monthly_rent: 10500 },
    { store_id: 'ST-08', name: 'Lumora Seattle Pike Place', city: 'Seattle', state: 'WA', format: 'Street', opened: '2023-08-26', sq_ft: 1700, monthly_rent: 8700 },
    { store_id: 'ST-09', name: 'Lumora Boston Back Bay', city: 'Boston', state: 'MA', format: 'Mall', opened: '2024-03-15', sq_ft: 1850, monthly_rent: 9100 },
    { store_id: 'ST-10', name: 'Lumora San Jose Santana Row', city: 'San Jose', state: 'CA', format: 'Street', opened: '2024-10-04', sq_ft: 1600, monthly_rent: 12300 },
  ],
);

const onlineOrders = table(
  'online_orders',
  'online_orders',
  '🛒',
  '#FF9EC4',
  'Confidential',
  'E-commerce order lines (lumoraliving.example web store). One row per product line.',
  [
    { key: 'order_id', label: 'order_id', width: 82 },
    { key: 'order_date', label: 'order_date', width: 90 },
    { key: 'customer_id', label: 'cust_id', width: 78 },
    { key: 'sku', label: 'sku', width: 64 },
    { key: 'qty', label: 'qty', width: 46, align: 'right' },
    { key: 'unit_price', label: 'price', width: 72, align: 'right' },
    { key: 'discount_pct', label: 'disc%', width: 60, align: 'right' },
    { key: 'total', label: 'total_usd', width: 86, align: 'right' },
    { key: 'payment_method', label: 'payment', width: 98 },
    { key: 'status', label: 'status', width: 88 },
    { key: 'warehouse', label: 'warehouse', width: 90 },
  ],
  [
    { order_id: 'ON-1001', order_date: '2026-01-08', customer_id: 'C001', sku: 'P-101', qty: 1, unit_price: 49, discount_pct: 0, total: 49.0, payment_method: 'Credit Card', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1002', order_date: '2026-01-12', customer_id: 'C003', sku: 'P-106', qty: 1, unit_price: 249, discount_pct: 10, total: 224.1, payment_method: 'PayPal', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1003', order_date: '2026-01-19', customer_id: 'C008', sku: 'P-103', qty: 20, unit_price: 59, discount_pct: 15, total: 1003.0, payment_method: 'Net 30', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1004', order_date: '2026-01-25', customer_id: 'C002', sku: 'P-111', qty: 2, unit_price: 29, discount_pct: 0, total: 58.0, payment_method: 'Debit Card', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1005', order_date: '2026-02-02', customer_id: 'C006', sku: 'P-105', qty: 1, unit_price: 79, discount_pct: 0, total: 79.0, payment_method: 'Apple Pay', status: 'Shipped', warehouse: 'Austin DC' },
    { order_id: 'ON-1006', order_date: '2026-02-09', customer_id: 'C005', sku: 'P-101', qty: 8, unit_price: 49, discount_pct: 12, total: 344.96, payment_method: 'Credit Card', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1007', order_date: '2026-02-14', customer_id: 'C011', sku: 'P-109', qty: 1, unit_price: 149, discount_pct: 0, total: 149.0, payment_method: 'PayPal', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1008', order_date: '2026-02-18', customer_id: 'C007', sku: 'P-102', qty: 1, unit_price: 129, discount_pct: 5, total: 122.55, payment_method: 'Credit Card', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1009', order_date: '2026-02-23', customer_id: 'C014', sku: 'P-103', qty: 12, unit_price: 59, discount_pct: 18, total: 580.56, payment_method: 'Net 30', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1010', order_date: '2026-03-01', customer_id: 'C010', sku: 'P-110', qty: 1, unit_price: 299, discount_pct: 0, total: 299.0, payment_method: 'Credit Card', status: 'Processing', warehouse: 'Dallas DC' },
    { order_id: 'ON-1011', order_date: '2026-03-06', customer_id: 'C004', sku: 'P-104', qty: 1, unit_price: 39, discount_pct: 0, total: 39.0, payment_method: 'Apple Pay', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1012', order_date: '2026-03-11', customer_id: 'C013', sku: 'P-106', qty: 1, unit_price: 249, discount_pct: 0, total: 249.0, payment_method: 'Credit Card', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1013', order_date: '2026-03-15', customer_id: 'C001', sku: 'P-107', qty: 1, unit_price: 119, discount_pct: 10, total: 107.1, payment_method: 'PayPal', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1014', order_date: '2026-03-21', customer_id: 'C008', sku: 'P-105', qty: 15, unit_price: 79, discount_pct: 20, total: 948.0, payment_method: 'Net 30', status: 'Shipped', warehouse: 'Austin DC' },
    { order_id: 'ON-1015', order_date: '2026-03-28', customer_id: 'C009', sku: 'P-111', qty: 1, unit_price: 29, discount_pct: 0, total: 29.0, payment_method: 'Debit Card', status: 'Returned', warehouse: 'Austin DC' },
    { order_id: 'ON-1016', order_date: '2026-04-02', customer_id: 'C012', sku: 'P-107', qty: 6, unit_price: 119, discount_pct: 12, total: 628.32, payment_method: 'Credit Card', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1017', order_date: '2026-04-07', customer_id: 'C003', sku: 'P-110', qty: 1, unit_price: 299, discount_pct: 5, total: 284.05, payment_method: 'Apple Pay', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1018', order_date: '2026-04-11', customer_id: 'C002', sku: 'P-108', qty: 1, unit_price: 189, discount_pct: 0, total: 189.0, payment_method: 'Credit Card', status: 'Shipped', warehouse: 'Dallas DC' },
    { order_id: 'ON-1019', order_date: '2026-04-16', customer_id: 'C008', sku: 'P-106', qty: 8, unit_price: 249, discount_pct: 22, total: 1553.76, payment_method: 'Net 30', status: 'Delivered', warehouse: 'Dallas DC' },
    { order_id: 'ON-1020', order_date: '2026-04-21', customer_id: 'C006', sku: 'P-103', qty: 2, unit_price: 59, discount_pct: 0, total: 118.0, payment_method: 'PayPal', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1021', order_date: '2026-04-25', customer_id: 'C014', sku: 'P-111', qty: 25, unit_price: 29, discount_pct: 25, total: 543.75, payment_method: 'Net 30', status: 'Delivered', warehouse: 'Austin DC' },
    { order_id: 'ON-1022', order_date: '2026-04-29', customer_id: 'C005', sku: 'P-105', qty: 4, unit_price: 79, discount_pct: 10, total: 284.4, payment_method: 'Credit Card', status: 'Processing', warehouse: 'Austin DC' },
  ],
);

const offlineOrders = table(
  'offline_orders',
  'offline_orders',
  '🏪',
  '#FFC078',
  'Confidential',
  'In-store order lines captured by the POS at Lumora retail stores.',
  [
    { key: 'order_id', label: 'order_id', width: 82 },
    { key: 'order_date', label: 'order_date', width: 90 },
    { key: 'store_id', label: 'store', width: 62 },
    { key: 'customer_id', label: 'cust_id', width: 78 },
    { key: 'sku', label: 'sku', width: 64 },
    { key: 'qty', label: 'qty', width: 46, align: 'right' },
    { key: 'unit_price', label: 'price', width: 72, align: 'right' },
    { key: 'discount_pct', label: 'disc%', width: 60, align: 'right' },
    { key: 'total', label: 'total_usd', width: 86, align: 'right' },
    { key: 'payment_method', label: 'payment', width: 98 },
    { key: 'sales_rep_id', label: 'sales_rep', width: 78 },
    { key: 'status', label: 'status', width: 84 },
  ],
  [
    { order_id: 'OF-2001', order_date: '2026-01-10', store_id: 'ST-01', customer_id: 'C001', sku: 'P-101', qty: 1, unit_price: 49, discount_pct: 0, total: 49.0, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2002', order_date: '2026-01-17', store_id: 'ST-02', customer_id: 'Guest', sku: 'P-106', qty: 1, unit_price: 249, discount_pct: 5, total: 236.55, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2003', order_date: '2026-01-24', store_id: 'ST-04', customer_id: 'C003', sku: 'P-109', qty: 1, unit_price: 149, discount_pct: 0, total: 149.0, payment_method: 'Debit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2004', order_date: '2026-02-01', store_id: 'ST-01', customer_id: 'C009', sku: 'P-111', qty: 2, unit_price: 29, discount_pct: 0, total: 58.0, payment_method: 'Cash', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2005', order_date: '2026-02-07', store_id: 'ST-05', customer_id: 'C006', sku: 'P-110', qty: 1, unit_price: 299, discount_pct: 10, total: 269.1, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2006', order_date: '2026-02-15', store_id: 'ST-03', customer_id: 'Guest', sku: 'P-104', qty: 3, unit_price: 39, discount_pct: 0, total: 117.0, payment_method: 'Cash', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2007', order_date: '2026-02-21', store_id: 'ST-07', customer_id: 'C011', sku: 'P-107', qty: 1, unit_price: 119, discount_pct: 0, total: 119.0, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2008', order_date: '2026-02-28', store_id: 'ST-01', customer_id: 'C005', sku: 'P-101', qty: 6, unit_price: 49, discount_pct: 10, total: 264.6, payment_method: 'Credit Card', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2009', order_date: '2026-03-04', store_id: 'ST-06', customer_id: 'C008', sku: 'P-105', qty: 10, unit_price: 79, discount_pct: 15, total: 671.5, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2010', order_date: '2026-03-09', store_id: 'ST-08', customer_id: 'C010', sku: 'P-112', qty: 2, unit_price: 69, discount_pct: 0, total: 138.0, payment_method: 'Debit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2011', order_date: '2026-03-14', store_id: 'ST-01', customer_id: 'Guest', sku: 'P-103', qty: 1, unit_price: 59, discount_pct: 0, total: 59.0, payment_method: 'Cash', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2012', order_date: '2026-03-20', store_id: 'ST-09', customer_id: 'C013', sku: 'P-106', qty: 1, unit_price: 249, discount_pct: 0, total: 249.0, payment_method: 'Credit Card', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2013', order_date: '2026-03-26', store_id: 'ST-02', customer_id: 'C002', sku: 'P-102', qty: 1, unit_price: 129, discount_pct: 5, total: 122.55, payment_method: 'Debit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2014', order_date: '2026-04-03', store_id: 'ST-10', customer_id: 'C007', sku: 'P-110', qty: 1, unit_price: 299, discount_pct: 0, total: 299.0, payment_method: 'Credit Card', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2015', order_date: '2026-04-09', store_id: 'ST-01', customer_id: 'Guest', sku: 'P-108', qty: 1, unit_price: 189, discount_pct: 0, total: 189.0, payment_method: 'Cash', sales_rep_id: 'E017', status: 'Returned' },
    { order_id: 'OF-2016', order_date: '2026-04-14', store_id: 'ST-05', customer_id: 'C006', sku: 'P-104', qty: 2, unit_price: 39, discount_pct: 0, total: 78.0, payment_method: 'Credit Card', sales_rep_id: 'E017', status: 'Completed' },
    { order_id: 'OF-2017', order_date: '2026-04-18', store_id: 'ST-04', customer_id: 'C003', sku: 'P-105', qty: 1, unit_price: 79, discount_pct: 0, total: 79.0, payment_method: 'Debit Card', sales_rep_id: 'E016', status: 'Completed' },
    { order_id: 'OF-2018', order_date: '2026-04-24', store_id: 'ST-07', customer_id: 'C004', sku: 'P-111', qty: 3, unit_price: 29, discount_pct: 0, total: 87.0, payment_method: 'Cash', sales_rep_id: 'E017', status: 'Completed' },
  ],
);

const financeLedger = table(
  'finance_ledger',
  'finance_ledger',
  '📒',
  '#B197FC',
  'Restricted',
  'General ledger — monthly revenue, COGS, payroll and operating entries (USD). Source for all finance / P&L questions.',
  [
    { key: 'entry_id', label: 'entry_id', width: 78 },
    { key: 'date', label: 'date', width: 88 },
    { key: 'account', label: 'account', width: 138 },
    { key: 'category', label: 'category', width: 88 },
    { key: 'description', label: 'description', width: 300 },
    { key: 'department', label: 'dept', width: 112 },
    { key: 'debit', label: 'debit_usd', width: 90, align: 'right' },
    { key: 'credit', label: 'credit_usd', width: 90, align: 'right' },
    { key: 'approved_by', label: 'approved_by', width: 86 },
  ],
  [
    { entry_id: 'LED-001', date: '2026-01-31', account: '4000 · Product Revenue', category: 'Revenue', description: 'January product sales (online + stores)', department: 'Sales', debit: 0, credit: 486500, approved_by: 'E002' },
    { entry_id: 'LED-002', date: '2026-01-31', account: '5000 · Cost of Goods Sold', category: 'COGS', description: 'January cost of goods sold', department: 'Operations', debit: 214100, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-003', date: '2026-01-31', account: '6000 · Salaries & Benefits', category: 'Payroll', description: 'January salaries & benefits', department: 'People', debit: 268400, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-004', date: '2026-02-10', account: '6100 · Advertising', category: 'Marketing', description: 'Q1 brand campaign — streaming ads', department: 'Marketing', debit: 45000, credit: 0, approved_by: 'E001' },
    { entry_id: 'LED-005', date: '2026-02-28', account: '4000 · Product Revenue', category: 'Revenue', description: 'February product sales (online + stores)', department: 'Sales', debit: 0, credit: 512300, approved_by: 'E002' },
    { entry_id: 'LED-006', date: '2026-02-28', account: '5000 · Cost of Goods Sold', category: 'COGS', description: 'February cost of goods sold', department: 'Operations', debit: 221800, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-007', date: '2026-02-28', account: '6000 · Salaries & Benefits', category: 'Payroll', description: 'February salaries & benefits', department: 'People', debit: 268400, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-008', date: '2026-03-12', account: '6200 · Rent & Lease', category: 'Opex', description: 'Austin Flagship lease — Q1', department: 'Retail', debit: 42000, credit: 0, approved_by: 'E015' },
    { entry_id: 'LED-009', date: '2026-03-20', account: '1500 · Equipment', category: 'Capex', description: 'Dallas DC conveyor automation', department: 'Operations', debit: 135000, credit: 0, approved_by: 'E001' },
    { entry_id: 'LED-010', date: '2026-03-31', account: '4000 · Product Revenue', category: 'Revenue', description: 'March product sales (online + stores)', department: 'Sales', debit: 0, credit: 548900, approved_by: 'E002' },
    { entry_id: 'LED-011', date: '2026-03-31', account: '5000 · Cost of Goods Sold', category: 'COGS', description: 'March cost of goods sold', department: 'Operations', debit: 241600, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-012', date: '2026-03-31', account: '6000 · Salaries & Benefits', category: 'Payroll', description: 'March salaries & benefits', department: 'People', debit: 268400, credit: 0, approved_by: 'E002' },
    { entry_id: 'LED-013', date: '2026-04-08', account: '6100 · Advertising', category: 'Marketing', description: 'Influencer program — Aura Fit Ring launch', department: 'Marketing', debit: 38000, credit: 0, approved_by: 'E013' },
    { entry_id: 'LED-014', date: '2026-04-15', account: '4100 · Refunds', category: 'Refunds', description: 'April returns & refunds provision', department: 'Customer Success', debit: 18600, credit: 0, approved_by: 'E014' },
    { entry_id: 'LED-015', date: '2026-04-25', account: '6400 · Software & Cloud', category: 'Opex', description: 'Cloud & SaaS subscriptions — April', department: 'Engineering', debit: 32400, credit: 0, approved_by: 'E003' },
    { entry_id: 'LED-016', date: '2026-04-30', account: '4000 · Product Revenue', category: 'Revenue', description: 'April product sales (online + stores)', department: 'Sales', debit: 0, credit: 521400, approved_by: 'E002' },
  ],
);

const budgets = table(
  'budgets',
  'budgets',
  '🎯',
  '#9BE8C8',
  'Confidential',
  'FY2026 department budgets (USD). Managers see their own department; Finance and CEO see all.',
  [
    { key: 'department', label: 'department', width: 118 },
    { key: 'fiscal_year', label: 'fy', width: 60 },
    { key: 'allocated', label: 'allocated', width: 96, align: 'right' },
    { key: 'spent', label: 'spent', width: 92, align: 'right' },
    { key: 'remaining', label: 'remaining', width: 96, align: 'right' },
    { key: 'owner_id', label: 'owner', width: 66 },
    { key: 'notes', label: 'notes', width: 276 },
    { key: 'status', label: 'status', width: 78 },
  ],
  [
    { department: 'Engineering', fiscal_year: 2026, allocated: 1850000, spent: 612000, remaining: 1238000, owner_id: 'E003', notes: 'Includes cloud, tooling & contractor budget', status: 'Active' },
    { department: 'Sales', fiscal_year: 2026, allocated: 1400000, spent: 488000, remaining: 912000, owner_id: 'E011', notes: 'Field sales, partner commissions & travel', status: 'Active' },
    { department: 'Marketing', fiscal_year: 2026, allocated: 950000, spent: 372000, remaining: 578000, owner_id: 'E013', notes: 'Brand, performance marketing & influencer programs', status: 'Active' },
    { department: 'People', fiscal_year: 2026, allocated: 700000, spent: 214000, remaining: 486000, owner_id: 'E010', notes: 'Hiring, L&D and employee experience', status: 'Active' },
    { department: 'Finance', fiscal_year: 2026, allocated: 420000, spent: 118000, remaining: 302000, owner_id: 'E002', notes: 'Audit, tax and financial systems', status: 'Active' },
    { department: 'Operations', fiscal_year: 2026, allocated: 1200000, spent: 405000, remaining: 795000, owner_id: 'E015', notes: 'Warehousing, logistics and capex programme', status: 'Active' },
    { department: 'Retail', fiscal_year: 2026, allocated: 1100000, spent: 356000, remaining: 744000, owner_id: 'E016', notes: 'Store fit-outs, rent support and staffing', status: 'Active' },
    { department: 'Customer Success', fiscal_year: 2026, allocated: 520000, spent: 142000, remaining: 378000, owner_id: 'E014', notes: 'Support tooling, returns and loyalty programme', status: 'Active' },
  ],
);

const strategyDocs = table(
  'strategy_docs',
  'strategy_docs',
  '🔐',
  '#FF8FA3',
  'Restricted',
  'Board & executive strategy memos — M&A, pricing, expansion and restructuring. CEO eyes only.',
  [
    { key: 'doc_id', label: 'doc_id', width: 68 },
    { key: 'title', label: 'title', width: 238 },
    { key: 'category', label: 'category', width: 104 },
    { key: 'summary', label: 'summary', width: 392 },
    { key: 'priority', label: 'priority', width: 74 },
    { key: 'status', label: 'status', width: 92 },
    { key: 'owner_id', label: 'owner', width: 62 },
    { key: 'last_updated', label: 'updated', width: 92 },
  ],
  [
    { doc_id: 'STR-01', title: 'Project Aurora — Q4 Acquisition Target Shortlist', category: 'M&A', summary: 'Shortlist of three smart-lighting companies for potential acquisition; valuation range $40M–$65M. Do not discuss outside the executive team.', priority: 'Critical', status: 'Draft', owner_id: 'E001', last_updated: '2026-04-18' },
    { doc_id: 'STR-02', title: 'FY2027 Omnichannel Expansion Plan', category: 'Expansion', summary: 'Open 12 new retail stores in the Southeast and launch same-day delivery in 6 metros by Q3 FY2027.', priority: 'High', status: 'In Review', owner_id: 'E015', last_updated: '2026-04-10' },
    { doc_id: 'STR-03', title: 'Aura Fit Ring 2.0 Launch Plan', category: 'Product', summary: 'Launch window moved to September 2026; marketing budget increased to $380K; pricing locked at $329.', priority: 'High', status: 'Approved', owner_id: 'E013', last_updated: '2026-04-02' },
    { doc_id: 'STR-04', title: 'Q3 Pricing & Margin Overhaul', category: 'Pricing', summary: 'Proposal to raise Glow Max and Pulse Studio prices by 6% and introduce a premium membership tier.', priority: 'Critical', status: 'Draft', owner_id: 'E002', last_updated: '2026-04-20' },
    { doc_id: 'STR-05', title: 'Retail Store Closure Contingency', category: 'Restructuring', summary: 'Contingency list of underperforming stores (expected 2–3 closures) if the holiday quarter misses plan. Strictly confidential.', priority: 'Critical', status: 'Confidential', owner_id: 'E001', last_updated: '2026-04-22' },
    { doc_id: 'STR-06', title: 'Enterprise B2B Channel Playbook', category: 'Sales', summary: 'Target 25 new Enterprise accounts (avg. $60K ACV) via systems integrators and facility-management partners.', priority: 'Medium', status: 'Approved', owner_id: 'E011', last_updated: '2026-03-28' },
    { doc_id: 'STR-07', title: '2026 Sustainability Commitments', category: 'ESG', summary: '100% recyclable packaging across all products by Q2 2027 and a carbon-neutral Austin HQ by 2027.', priority: 'Medium', status: 'Approved', owner_id: 'E015', last_updated: '2026-02-19' },
    { doc_id: 'STR-08', title: 'Talent Retention & Equity Refresh', category: 'People', summary: 'Equity refresh pool of $4.2M for 40 key employees; targeted for the Q3 compensation cycle. Confidential.', priority: 'High', status: 'In Review', owner_id: 'E010', last_updated: '2026-04-15' },
  ],
);

export const TABLES: Record<TableId, TableDef> = {
  employees,
  salaries,
  customers,
  products,
  stores,
  online_orders: onlineOrders,
  offline_orders: offlineOrders,
  finance_ledger: financeLedger,
  budgets,
  strategy_docs: strategyDocs,
};

export const TABLE_ORDER: TableId[] = [
  'employees',
  'salaries',
  'customers',
  'products',
  'stores',
  'online_orders',
  'offline_orders',
  'finance_ledger',
  'budgets',
  'strategy_docs',
];

export function getTable(id: TableId): TableDef {
  return TABLES[id];
}

export function colLetter(index1: number): string {
  let n = index1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function columnIndexFor(t: TableDef, key: string): number {
  return t.columns.findIndex((c) => c.key === key) + 1;
}

export function getEmployee(id: string): Record<string, CellValue> | undefined {
  return employees.rows.find((r) => r.id === id);
}

export function getPersona(employeeId: string): Persona {
  const row = getEmployee(employeeId);
  if (!row) throw new Error(`Unknown employee ${employeeId}`);
  return {
    employeeId: String(row.id),
    name: String(row.name),
    title: String(row.title),
    department: String(row.department),
    location: String(row.location),
    email: String(row.email),
  };
}

export function employeeName(id: string): string {
  const row = getEmployee(id);
  return row ? String(row.name) : id;
}

export const DEPARTMENTS = [
  'Executive',
  'Engineering',
  'Product Design',
  'Sales',
  'Marketing',
  'Finance',
  'People',
  'Customer Success',
  'Operations',
  'Retail',
];

/** Plain-language map of who reports to whom (used for team scoping). */
export function directReports(managerId: string): string[] {
  return employees.rows.filter((r) => r.manager_id === managerId).map((r) => String(r.id));
}

/** Total dataset footprint shown in the UI. */
export const DATASET_STATS = {
  tables: TABLE_ORDER.length,
  rows: TABLE_ORDER.reduce((sum, id) => sum + TABLES[id].rows.length, 0),
  columns: TABLE_ORDER.reduce((sum, id) => sum + TABLES[id].columns.length, 0),
};
