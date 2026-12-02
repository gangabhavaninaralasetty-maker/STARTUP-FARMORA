import Database from 'better-sqlite3';
import path from 'node:path';
import { hashPassword } from './auth.ts';

const dbPath = path.resolve(process.cwd(), 'farmora.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'farmer', 'admin')),
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te')),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_suspended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS districts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      name_te TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Andhra Pradesh',
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      district_id INTEGER NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
      village_name TEXT NOT NULL,
      village_name_te TEXT NOT NULL,
      mandal TEXT NOT NULL,
      pincode TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS farmers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      farm_name TEXT NOT NULL,
      district_id INTEGER NOT NULL REFERENCES districts(id),
      location_id INTEGER REFERENCES locations(id),
      village_address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      profile_photo TEXT DEFAULT '',
      farm_photo TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      bio_te TEXT DEFAULT '',
      upi_id TEXT DEFAULT '',
      subscription_tier TEXT NOT NULL DEFAULT 'pilot_free' CHECK (subscription_tier IN ('pilot_free', 'pro')),
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
      rating_avg REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      district_id INTEGER REFERENCES districts(id),
      location_id INTEGER REFERENCES locations(id),
      delivery_address TEXT DEFAULT '',
      pincode TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      department TEXT NOT NULL DEFAULT 'Marketplace Operations',
      permissions_level TEXT NOT NULL DEFAULT 'super_admin',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      name_te TEXT NOT NULL,
      description TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES product_categories(id),
      name TEXT NOT NULL,
      name_te TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price_per_unit REAL NOT NULL CHECK (price_per_unit > 0),
      unit TEXT NOT NULL CHECK (unit IN ('kg', '500g', 'bundle', 'dozen', 'litre', 'quintal', 'box')),
      stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
      harvest_date TEXT NOT NULL,
      is_organic INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      image_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      farmer_id INTEGER NOT NULL REFERENCES farmers(id),
      district_id INTEGER NOT NULL REFERENCES districts(id),
      fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('delivery', 'pickup')),
      delivery_address TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      subtotal_amount REAL NOT NULL,
      delivery_fee REAL NOT NULL DEFAULT 0,
      platform_commission REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'accepted', 'rejected', 'harvesting', 'ready', 'out_for_delivery', 'completed', 'cancelled')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      unit TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK (method IN ('demo_upi', 'cod', 'pay_at_farm')),
      status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'demo_paid', 'collected', 'refunded')),
      amount REAL NOT NULL,
      reference_code TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1,
      confirmed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      farmer_id INTEGER NOT NULL REFERENCES farmers(id),
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farmer_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
      document_type TEXT NOT NULL,
      document_number_masked TEXT NOT NULL,
      farm_proof_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES admins(id),
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farmer_id INTEGER REFERENCES farmers(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      title_te TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      link_tab TEXT DEFAULT 'overview',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
      admin_resolution TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();
}

function seedInitialData() {
  const existingDistricts = db.prepare('SELECT COUNT(*) as count FROM districts').get() as { count: number };
  if (existingDistricts.count > 0) return;

  const insertDistrict = db.prepare(`
    INSERT INTO districts (name, name_te, state, center_lat, center_lng, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);

  const bapatlaId = Number(insertDistrict.run('Bapatla', 'బాపట్ల', 'Andhra Pradesh', 15.9044, 80.4675).lastInsertRowid);
  const gunturId = Number(insertDistrict.run('Guntur', 'గుంటూరు', 'Andhra Pradesh', 16.3067, 80.4365).lastInsertRowid);
  const krishnaId = Number(insertDistrict.run('Krishna', 'కృష్ణా', 'Andhra Pradesh', 16.1875, 81.1389).lastInsertRowid);

  const insertLoc = db.prepare(`
    INSERT INTO locations (district_id, village_name, village_name_te, mandal, pincode, latitude, longitude)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const bapatlaTownLoc = Number(insertLoc.run(bapatlaId, 'Bapatla Town', 'బాపట్ల పట్టణం', 'Bapatla', '522101', 15.9044, 80.4675).lastInsertRowid);
  const karlapalemLoc = Number(insertLoc.run(bapatlaId, 'Karlapalem', 'కర్లపాలెం', 'Karlapalem', '522111', 15.9522, 80.5419).lastInsertRowid);
  const vetapalemLoc = Number(insertLoc.run(bapatlaId, 'Vetapalem', 'వేటపాలెం', 'Vetapalem', '523187', 15.7830, 80.3125).lastInsertRowid);
  const chiralaLoc = Number(insertLoc.run(bapatlaId, 'Chirala', 'చీరాల', 'Chirala', '523155', 15.8238, 80.3522).lastInsertRowid);
  const nizampatnamLoc = Number(insertLoc.run(bapatlaId, 'Nizampatnam', 'నిజాంపట్నం', 'Nizampatnam', '522314', 15.9061, 80.6681).lastInsertRowid);
  const repalleLoc = Number(insertLoc.run(bapatlaId, 'Repalle', 'రేపల్లె', 'Repalle', '522265', 16.0205, 80.8294).lastInsertRowid);
  const parchurLoc = Number(insertLoc.run(bapatlaId, 'Parchur', 'పర్చూరు', 'Parchur', '523169', 15.9616, 80.2683).lastInsertRowid);
  const gunturCityLoc = Number(insertLoc.run(gunturId, 'Guntur City', 'గుంటూరు నగరం', 'Guntur', '522001', 16.3067, 80.4365).lastInsertRowid);
  const tenaliLoc = Number(insertLoc.run(gunturId, 'Tenali', 'తెనాలి', 'Tenali', '522201', 16.2428, 80.6400).lastInsertRowid);
  const ponnurLoc = Number(insertLoc.run(gunturId, 'Ponnur', 'పొన్నూరు', 'Ponnur', '522124', 16.0667, 80.5500).lastInsertRowid);
  const machilipatnamLoc = Number(insertLoc.run(krishnaId, 'Machilipatnam', 'మచిలీపట్నం', 'Machilipatnam', '521001', 16.1875, 81.1389).lastInsertRowid);
  const gudivadaLoc = Number(insertLoc.run(krishnaId, 'Gudivada', 'గుడివాడ', 'Gudivada', '521301', 16.4352, 80.9927).lastInsertRowid);

  // Categories
  const insertCat = db.prepare(`
    INSERT INTO product_categories (slug, name, name_te, description, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  const catVeg = Number(insertCat.run('vegetables', 'Vegetables', 'కూరగాయలు', 'Morning-harvested local greens, tomatoes, and seasonal produce', 1).lastInsertRowid);
  const catFruits = Number(insertCat.run('fruits', 'Fruits', 'పండ్లు', 'Tree-ripened orchard mangoes, bananas, and guavas', 2).lastInsertRowid);
  const catGrains = Number(insertCat.run('grains', 'Grains & Rice', 'ధాన్యాలు & బియ్యం', 'Single-origin paddy, Sona Masoori rice, and native millets', 3).lastInsertRowid);
  const catPulses = Number(insertCat.run('pulses', 'Pulses & Lentils', 'పప్పు దినుసులు', 'Unpolished toor dal, green moong, and black gram', 4).lastInsertRowid);
  const catSpices = Number(insertCat.run('spices', 'Chillies & Spices', 'మిర్చి & మసాలాలు', 'Sun-dried Guntur chillies, turmeric, and farm spices', 5).lastInsertRowid);
  const catDairy = Number(insertCat.run('dairy', 'Farm Dairy & Ghee', 'పాల ఉత్పత్తులు & నెయ్యి', 'Pure A2 cow ghee, country butter, and cold-pressed farm oils', 6).lastInsertRowid);

  const demoPasswordHash = hashPassword('Farmora@123');
  const insertUser = db.prepare(`
    INSERT INTO users (email, phone, password_hash, full_name, role, preferred_language)
    VALUES (?, ?, ?, ?, ?, 'en')
  `);

  // Admin
  const adminUserId = Number(insertUser.run('admin@farmora.in', '9848000001', demoPasswordHash, 'Raghavendra Rao', 'admin').lastInsertRowid);
  const adminId = Number(
    db.prepare('INSERT INTO admins (user_id, department, permissions_level) VALUES (?, ?, ?)').run(
      adminUserId,
      'District Operations & Verification',
      'super_admin'
    ).lastInsertRowid
  );

  // Farmers
  const f1UserId = Number(insertUser.run('ravi@farmora.in', '9848112233', demoPasswordHash, 'Ravi Kumar Nallamothu', 'farmer').lastInsertRowid);
  const f2UserId = Number(insertUser.run('lakshmi@farmora.in', '9848223344', demoPasswordHash, 'Lakshmi Devi Kotha', 'farmer').lastInsertRowid);
  const f3UserId = Number(insertUser.run('suresh@farmora.in', '9848334455', demoPasswordHash, 'Suresh Babu Yarlagadda', 'farmer').lastInsertRowid);
  const f4UserId = Number(insertUser.run('venkatesh@farmora.in', '9848445566', demoPasswordHash, 'Venkatesh Anne', 'farmer').lastInsertRowid);

  const insertFarmer = db.prepare(`
    INSERT INTO farmers (
      user_id, farm_name, district_id, location_id, village_address,
      latitude, longitude, profile_photo, farm_photo, bio, bio_te,
      upi_id, subscription_tier, verification_status, rating_avg, review_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const f1Id = Number(insertFarmer.run(
    f1UserId,
    'Nallamothu Natural Farms',
    bapatlaId,
    karlapalemLoc,
    'Plot 14, Canal Road, Karlapalem, Bapatla',
    15.9522,
    80.5419,
    '/src/assets/images/farmer_ravi_portrait_1794579224594.jpg',
    '/src/assets/images/hero_farmora_harvest_1794579218704.jpg',
    'Second-generation vegetable and paddy grower practicing low-residue drip irrigation across 6 acres in Karlapalem.',
    'కర్లపాలెం లో 6 ఎకరాలలో సహజ పద్ధతిలో కూరగాయలు మరియు వరి సాగు చేస్తున్న రైతు కుటుంబం.',
    'ravi.farmora@upi',
    'pilot_free',
    'verified',
    4.9,
    2
  ).lastInsertRowid);

  const f2Id = Number(insertFarmer.run(
    f2UserId,
    'Sri Lakshmi Orchard & Dairy',
    bapatlaId,
    vetapalemLoc,
    'Survey 82, Casuarina Grove Lane, Vetapalem, Bapatla',
    15.7830,
    80.3125,
    '/src/assets/images/farmer_lakshmi_portrait_1794579223953.jpg',
    '/src/assets/images/hero_farmora_harvest_1794579218704.jpg',
    'Women-led family farm growing tender okra, seasonal mangoes, and pure bilona cow ghee in Vetapalem.',
    'వేటపాలెం లో తాజా కూరగాయలు, మామిడి పండ్లు మరియు స్వచ్ఛమైన ఆవు నెయ్యి ఉత్పత్తి చేసే మహిళా రైతు.',
    'lakshmi.farmora@upi',
    'pilot_free',
    'verified',
    4.8,
    1
  ).lastInsertRowid);

  const f3Id = Number(insertFarmer.run(
    f3UserId,
    'Coastal Delta Pulses & Paddy',
    bapatlaId,
    nizampatnamLoc,
    'Main Bund Road, Nizampatnam, Bapatla',
    15.9061,
    80.6681,
    '',
    '/src/assets/images/hero_farmora_harvest_1794579218704.jpg',
    'Growing unpolished red gram and coastal paddy varieties along the Krishna-Guntur delta.',
    'నిజాంపట్నం ప్రాంతంలో పప్పు దినుసులు మరియు వరి పండించే రైతు.',
    'suresh.farmora@upi',
    'pilot_free',
    'pending',
    0,
    0
  ).lastInsertRowid);

  const f4Id = Number(insertFarmer.run(
    f4UserId,
    'Tenali Spice & Grain Collective',
    gunturId,
    tenaliLoc,
    'Angalakuduru Road, Tenali, Guntur',
    16.2428,
    80.6400,
    '',
    '/src/assets/images/hero_farmora_harvest_1794579218704.jpg',
    'Direct-from-field Guntur chillies, aged Sona Masoori rice, and cold-milled pulses from Tenali.',
    'తెనాలి నుండి నేరుగా మిర్చి, సోనా మసూరి బియ్యం మరియు పప్పులు.',
    'venkatesh.farmora@upi',
    'pro',
    'verified',
    4.7,
    1
  ).lastInsertRowid);

  // Farmer Verification records
  db.prepare(`
    INSERT INTO farmer_verifications (farmer_id, document_type, document_number_masked, farm_proof_note, status, admin_notes, reviewed_by, reviewed_at)
    VALUES (?, 'Pattadar Passbook', 'PPB-XXXX-4821', 'Verified 6.0 acres survey #112/A Karlapalem', 'approved', 'Land record and phone verified by Bapatla field officer.', ?, datetime('now', '-10 days'))
  `).run(f1Id, adminId);

  db.prepare(`
    INSERT INTO farmer_verifications (farmer_id, document_type, document_number_masked, farm_proof_note, status, admin_notes, reviewed_by, reviewed_at)
    VALUES (?, 'Aadhaar & Rythu Bharosa ID', 'RB-XXXX-9104', 'Verified orchard & 4 indigenous cows in Vetapalem', 'approved', 'Approved during Bapatla pilot onboarding.', ?, datetime('now', '-8 days'))
  `).run(f2Id, adminId);

  db.prepare(`
    INSERT INTO farmer_verifications (farmer_id, document_type, document_number_masked, farm_proof_note, status)
    VALUES (?, 'Pattadar Passbook', 'PPB-XXXX-7730', 'Submitted 4.5 acre paddy & pulses passbook for Nizampatnam.', 'pending')
  `).run(f3Id);

  db.prepare(`
    INSERT INTO farmer_verifications (farmer_id, document_type, document_number_masked, farm_proof_note, status, admin_notes, reviewed_by, reviewed_at)
    VALUES (?, 'Aadhaar & FPO Certificate', 'FPO-XXXX-2219', 'Tenali Farmer Collective member ID verified.', 'approved', 'Approved for Guntur expansion.', ?, datetime('now', '-5 days'))
  `).run(f4Id, adminId);

  // Customer
  const cust1UserId = Number(insertUser.run('ananya@farmora.in', '9848556677', demoPasswordHash, 'Ananya Reddy', 'customer').lastInsertRowid);
  const cust1Id = Number(
    db.prepare(`
      INSERT INTO customers (user_id, district_id, location_id, delivery_address, pincode)
      VALUES (?, ?, ?, ?, ?)
    `).run(cust1UserId, bapatlaId, bapatlaTownLoc, '12-4-88, Railway Station Road, Bapatla', '522101').lastInsertRowid
  );

  // Products
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const insertProd = db.prepare(`
    INSERT INTO products (
      farmer_id, category_id, name, name_te, description,
      price_per_unit, unit, stock_quantity, harvest_date, is_organic, is_available, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const p1 = Number(insertProd.run(
    f1Id, catVeg, 'Country Vine Tomatoes', 'నాటు టమోటాలు',
    'Picked at dawn in Karlapalem. Juicy, tangy desi tomatoes ideal for curries and rasam.',
    34, 'kg', 120, today, 1, '/src/assets/images/product_country_tomatoes_1794579218767.jpg'
  ).lastInsertRowid);

  const p2 = Number(insertProd.run(
    f1Id, catGrains, 'Aged Sona Masoori Rice (12 Months)', 'పాత సోనా మసూరి బియ్యం',
    'Single-harvest aromatic coastal paddy, stone-milled without chemical polishing.',
    62, 'kg', 350, yesterday, 0, '/src/assets/images/product_sona_rice_1794579220136.jpg'
  ).lastInsertRowid);

  const p3 = Number(insertProd.run(
    f2Id, catVeg, 'Tender Green Okra & Chillies', 'లేత బెండకాయ & పచ్చిమిర్చి',
    'Crisp early-morning bhindi paired with freshly picked coastal green chillies.',
    46, 'kg', 65, today, 1, '/src/assets/images/product_green_okra_1794579220044.jpg'
  ).lastInsertRowid);

  const p4 = Number(insertProd.run(
    f2Id, catFruits, 'Banganapalli Orchard Mangoes', 'బంగినపల్లి మామిడి పండ్లు',
    'Carbide-free, hay-ripened golden Banganapalli mangoes directly from Vetapalem trees.',
    130, 'kg', 80, today, 1, '/src/assets/images/product_golden_mangoes_1794579222886.jpg'
  ).lastInsertRowid);

  const p5 = Number(insertProd.run(
    f2Id, catDairy, 'Bilona A2 Cow Ghee', 'దేశీ ఆవు నెయ్యి',
    'Small-batch hand-churned clarified butter from free-grazing indigenous cows.',
    640, '500g', 22, yesterday, 1, '/src/assets/images/product_farm_ghee_1794579221205.jpg'
  ).lastInsertRowid);

  const p6 = Number(insertProd.run(
    f3Id, catPulses, 'Unpolished Red Gram & Green Moong', 'కందిపప్పు & పెసలు',
    'Sun-dried delta pulses milled without oil or artificial sheen.',
    142, 'kg', 95, yesterday, 0, '/src/assets/images/product_organic_pulses_1794579221615.jpg'
  ).lastInsertRowid);

  const p7 = Number(insertProd.run(
    f4Id, catSpices, 'Guntur Teja Red & Green Chilli Lot', 'గుంటూరు మిర్చి',
    'High-pungency farm-graded chillies harvested in Tenali.',
    210, 'kg', 140, yesterday, 0, '/src/assets/images/product_green_okra_1794579220044.jpg'
  ).lastInsertRowid);

  const p8 = Number(insertProd.run(
    f4Id, catPulses, 'Organic Toor Dal (Tenali Harvest)', 'సేంద్రియ కందిపప్పు',
    'Protein-rich yellow toor dal harvested from rain-fed black soil farms.',
    158, 'kg', 110, yesterday, 1, '/src/assets/images/product_organic_pulses_1794579221615.jpg'
  ).lastInsertRowid);

  // Sample completed order with verified review + sample active order
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, customer_id, farmer_id, district_id, fulfillment_type,
      delivery_address, customer_phone, subtotal_amount, delivery_fee, platform_commission, total_amount, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const ord1Id = Number(insertOrder.run(
    'FRM-2026-1041', cust1Id, f1Id, bapatlaId, 'delivery',
    '12-4-88, Railway Station Road, Bapatla', '9848556677',
    296, 25, 5.92, 321, 'completed', 'Please deliver before 9 AM.',
    new Date(Date.now() - 3 * 86400000).toISOString()
  ).lastInsertRowid);

  db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, unit, quantity, unit_price, line_total)
    VALUES (?, ?, 'Country Vine Tomatoes', 'kg', 3, 34, 102),
           (?, ?, 'Aged Sona Masoori Rice (12 Months)', 'kg', 3, 62, 186)
  `).run(ord1Id, p1, ord1Id, p2);

  db.prepare(`
    INSERT INTO payments (order_id, method, status, amount, reference_code, is_demo, confirmed_at)
    VALUES (?, 'demo_upi', 'demo_paid', 321, 'DEMO-UPI-849201', 1, datetime('now', '-3 days'))
  `).run(ord1Id);

  db.prepare(`
    INSERT INTO reviews (order_id, customer_id, farmer_id, rating, comment, created_at)
    VALUES (?, ?, ?, 5, 'Tomatoes arrived still cool with morning dew, and the Sona Masoori cooks super fluffy. Huge difference buying directly from Karlapalem.', datetime('now', '-2 days'))
  `).run(ord1Id, cust1Id, f1Id);

  const ord2Id = Number(insertOrder.run(
    'FRM-2026-1042', cust1Id, f2Id, bapatlaId, 'pickup',
    'Farm Pickup — Survey 82, Vetapalem', '9848556677',
    352, 0, 7.04, 352, 'ready', 'Will pick up around 5 PM.',
    new Date(Date.now() - 3600000).toISOString()
  ).lastInsertRowid);

  db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, unit, quantity, unit_price, line_total)
    VALUES (?, ?, 'Tender Green Okra & Chillies', 'kg', 2, 46, 92),
           (?, ?, 'Banganapalli Orchard Mangoes', 'kg', 2, 130, 260)
  `).run(ord2Id, p3, ord2Id, p4);

  db.prepare(`
    INSERT INTO payments (order_id, method, status, amount, reference_code, is_demo)
    VALUES (?, 'pay_at_farm', 'unpaid', 352, 'FARM-PICKUP-1042', 1)
  `).run(ord2Id);

  // Sample messages
  db.prepare(`
    INSERT INTO messages (sender_user_id, receiver_user_id, farmer_id, order_id, body, is_read, created_at)
    VALUES (?, ?, ?, ?, 'Namaskaram Ananya garu, your Vetapalem mangoes and okra basket is packed and ready for farm pickup.', 0, datetime('now', '-40 minutes'))
  `).run(f2UserId, cust1UserId, f2Id, ord2Id);

  // Notifications
  db.prepare(`
    INSERT INTO notifications (user_id, title, title_te, body, link_tab)
    VALUES (?, 'Order FRM-2026-1042 is Ready for Pickup', 'ఆర్డర్ FRM-2026-1042 పికప్ కోసం సిద్ధంగా ఉంది', 'Sri Lakshmi Orchard & Dairy marked your pickup order ready.', 'orders')
  `).run(cust1UserId);

  db.prepare(`
    INSERT INTO notifications (user_id, title, title_te, body, link_tab)
    VALUES (?, 'Pending Verification: Coastal Delta Pulses', 'ధృవీకరణ పెండింగ్‌లో ఉంది', 'Suresh Babu Yarlagadda submitted Pattadar Passbook PPB-XXXX-7730 for review.', 'verifications')
  `).run(adminUserId);

  // Sample complaint for Admin Portal
  db.prepare(`
    INSERT INTO complaints (user_id, order_id, subject, description, status)
    VALUES (?, ?, 'Request for evening delivery slot in Bapatla', 'Can Bapatla Town orders also include a 5 PM - 7 PM delivery window in addition to morning harvest drops?', 'open')
  `).run(cust1UserId, ord1Id);
}
