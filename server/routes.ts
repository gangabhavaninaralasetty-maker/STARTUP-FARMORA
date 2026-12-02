import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db } from './db.ts';
import { generateSessionToken, hashPassword, verifyPassword } from './auth.ts';
import { calculateDistanceKm } from './geo.ts';

interface AuthUser {
  id: number;
  email: string;
  phone: string;
  full_name: string;
  role: 'customer' | 'farmer' | 'admin';
  preferred_language: 'en' | 'te';
  is_suspended: number;
  farmer_id?: number;
  customer_id?: number;
  admin_id?: number;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const ext = extMap[file.mimetype] || '.jpg';
    cb(null, `farmora_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP images up to 5MB are allowed.'));
    }
  },
});

function loadSessionUser(token: string | undefined): AuthUser | undefined {
  if (!token) return undefined;
  const row = db
    .prepare(`
      SELECT u.id, u.email, u.phone, u.full_name, u.role, u.preferred_language, u.is_suspended,
             f.id AS farmer_id, c.id AS customer_id, a.id AS admin_id
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN farmers f ON f.user_id = u.id
      LEFT JOIN customers c ON c.user_id = u.id
      LEFT JOIN admins a ON a.user_id = u.id
      WHERE s.token = ? AND s.expires_at > datetime('now')
    `)
    .get(token) as AuthUser | undefined;
  return row;
}

function attachUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.farmora_session as string | undefined;
  req.authUser = loadSessionUser(token);
  next();
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (req.authUser.is_suspended) {
    res.status(403).json({ error: 'Account is currently suspended. Contact Farmora support.' });
    return;
  }
  next();
}

function requireRole(role: 'customer' | 'farmer' | 'admin') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.is_suspended) {
      res.status(403).json({ error: 'Account is suspended.' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({ error: `Access restricted to ${role} accounts.` });
      return;
    }
    next();
  };
}

function getProfilePayload(user: AuthUser) {
  if (user.role === 'farmer') {
    const farmer = db
      .prepare(`
        SELECT f.*, d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te
        FROM farmers f
        JOIN districts d ON d.id = f.district_id
        LEFT JOIN locations l ON l.id = f.location_id
        WHERE f.user_id = ?
      `)
      .get(user.id);
    return { user, farmer };
  }
  if (user.role === 'customer') {
    const customer = db
      .prepare(`
        SELECT c.*, d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te, l.latitude, l.longitude
        FROM customers c
        LEFT JOIN districts d ON d.id = c.district_id
        LEFT JOIN locations l ON l.id = c.location_id
        WHERE c.user_id = ?
      `)
      .get(user.id);
    return { user, customer };
  }
  const admin = db.prepare('SELECT * FROM admins WHERE user_id = ?').get(user.id);
  return { user, admin };
}

export function createApiRouter() {
  const router = express.Router();
  router.use(attachUser);

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'farmora-api' });
  });

  // Public Districts, Locations & Categories metadata
  router.get('/meta/districts', (_req, res) => {
    const districts = db.prepare('SELECT * FROM districts WHERE is_active = 1 ORDER BY id ASC').all();
    const locations = db.prepare('SELECT * FROM locations ORDER BY district_id ASC, village_name ASC').all();
    const categories = db.prepare('SELECT * FROM product_categories ORDER BY sort_order ASC, id ASC').all();
    res.json({ districts, locations, categories });
  });

  // Auth Routes
  router.post('/auth/register', (req, res) => {
    const {
      role,
      full_name,
      email,
      phone,
      password,
      district_id,
      location_id,
      farm_name,
      village_address,
      delivery_address,
      pincode,
      bio,
    } = req.body ?? {};

    if (!['customer', 'farmer'].includes(role)) {
      res.status(400).json({ error: 'Account type must be customer or farmer.' });
      return;
    }
    if (!full_name || String(full_name).trim().length < 2) {
      res.status(400).json({ error: 'Full name is required (min 2 characters).' });
      return;
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const cleanPhone = String(phone || '').trim();
    if (cleanPhone.length < 10) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      return;
    }
    if (!password || String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const distId = Number(district_id) || 1;
    const district = db.prepare('SELECT * FROM districts WHERE id = ?').get(distId) as
      | { id: number; center_lat: number; center_lng: number }
      | undefined;
    if (!district) {
      res.status(400).json({ error: 'Selected district does not exist.' });
      return;
    }

    let locRow: { id: number; latitude: number; longitude: number; village_name: string; pincode: string } | undefined;
    if (location_id) {
      locRow = db.prepare('SELECT * FROM locations WHERE id = ?').get(Number(location_id)) as typeof locRow;
    }

    const createAccountTx = db.transaction(() => {
      const pwHash = hashPassword(String(password));
      const userId = Number(
        db
          .prepare('INSERT INTO users (email, phone, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)')
          .run(cleanEmail, cleanPhone, pwHash, String(full_name).trim(), role).lastInsertRowid
      );

      if (role === 'farmer') {
        const lat = locRow ? locRow.latitude : district.center_lat;
        const lng = locRow ? locRow.longitude : district.center_lng;
        const fName = String(farm_name || `${String(full_name).trim()} Farm`).trim();
        const vAddr = String(village_address || locRow?.village_name || 'Local Village').trim();

        const farmerId = Number(
          db
            .prepare(`
              INSERT INTO farmers (user_id, farm_name, district_id, location_id, village_address, latitude, longitude, bio, verification_status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
            `)
            .run(userId, fName, distId, locRow?.id ?? null, vAddr, lat, lng, String(bio || '').trim()).lastInsertRowid
        );

        db.prepare(`
          INSERT INTO notifications (user_id, title, title_te, body, link_tab)
          VALUES (?, 'Welcome to Farmora Farmer Portal', 'ఫార్మోరా రైతు పోర్టల్‌కు స్వాగతం', 'Add your fresh harvest products and submit your land/ID verification request.', 'verification')
        `).run(userId);

        return { userId, farmerId };
      } else {
        const custId = Number(
          db
            .prepare(`
              INSERT INTO customers (user_id, district_id, location_id, delivery_address, pincode)
              VALUES (?, ?, ?, ?, ?)
            `)
            .run(
              userId,
              distId,
              locRow?.id ?? null,
              String(delivery_address || '').trim(),
              String(pincode || locRow?.pincode || '').trim()
            ).lastInsertRowid
        );
        return { userId, custId };
      }
    });

    const created = createAccountTx();
    const token = generateSessionToken();
    db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(
      token,
      created.userId
    );
    res.cookie('farmora_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const authUser = loadSessionUser(token)!;
    res.status(201).json(getProfilePayload(authUser));
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(cleanEmail) as
      | { id: number; password_hash: string; is_suspended: number; role: string }
      | undefined;

    if (!userRow || !verifyPassword(String(password || ''), userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (userRow.is_suspended) {
      res.status(403).json({ error: 'This account has been suspended by administration.' });
      return;
    }

    const token = generateSessionToken();
    db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(
      token,
      userRow.id
    );
    res.cookie('farmora_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const authUser = loadSessionUser(token)!;
    res.json(getProfilePayload(authUser));
  });

  router.post('/auth/logout', (req, res) => {
    const token = req.cookies?.farmora_session as string | undefined;
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.clearCookie('farmora_session');
    res.json({ ok: true });
  });

  router.get('/auth/me', (req, res) => {
    if (!req.authUser) {
      res.json({ user: null });
      return;
    }
    res.json(getProfilePayload(req.authUser));
  });

  router.patch('/auth/language', requireAuth, (req, res) => {
    const lang = req.body?.language === 'te' ? 'te' : 'en';
    db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(lang, req.authUser!.id);
    res.json({ preferred_language: lang });
  });

  // File Upload endpoint (strictly authenticated + MIME/size checked)
  router.post('/upload', requireAuth, (req, res) => {
    upload.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Image upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      res.status(201).json({ url: `/uploads/${req.file.filename}` });
    });
  });

  // Public Marketplace: Products (hides private customer details)
  router.get('/marketplace/products', (req, res) => {
    const districtId = req.query.districtId ? Number(req.query.districtId) : null;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const maxDistanceKm = req.query.maxDistanceKm ? Number(req.query.maxDistanceKm) : null;
    const organicOnly = req.query.organicOnly === 'true';
    const search = String(req.query.search || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'fresh');

    let refLat: number | null = req.query.lat ? Number(req.query.lat) : null;
    let refLng: number | null = req.query.lng ? Number(req.query.lng) : null;

    if ((refLat === null || refLng === null || Number.isNaN(refLat) || Number.isNaN(refLng)) && req.query.locationId) {
      const loc = db
        .prepare('SELECT latitude, longitude FROM locations WHERE id = ?')
        .get(Number(req.query.locationId)) as { latitude: number; longitude: number } | undefined;
      if (loc) {
        refLat = loc.latitude;
        refLng = loc.longitude;
      }
    }

    const rows = db
      .prepare(`
        SELECT p.*,
               c.name AS category_name, c.name_te AS category_name_te, c.slug AS category_slug,
               f.farm_name, f.village_address, f.latitude AS farm_lat, f.longitude AS farm_lng,
               f.verification_status, f.rating_avg, f.review_count, f.profile_photo AS farmer_photo,
               u.full_name AS farmer_name, u.id AS farmer_user_id,
               d.id AS district_id, d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te
        FROM products p
        JOIN product_categories c ON c.id = p.category_id
        JOIN farmers f ON f.id = p.farmer_id
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        LEFT JOIN locations l ON l.id = f.location_id
        WHERE p.is_available = 1
          AND p.stock_quantity > 0
          AND u.is_suspended = 0
      `)
      .all() as Array<Record<string, unknown>>;

    let items = rows.map((row) => {
      const distKm = calculateDistanceKm(
        refLat,
        refLng,
        Number(row.farm_lat),
        Number(row.farm_lng)
      );
      return {
        ...row,
        distance_km: distKm,
      };
    });

    if (districtId) {
      items = items.filter((item) => Number((item as Record<string, unknown>).district_id) === districtId);
    }
    if (categoryId) {
      items = items.filter((item) => Number((item as Record<string, unknown>).category_id) === categoryId);
    }
    if (maxPrice && !Number.isNaN(maxPrice)) {
      items = items.filter((item) => Number((item as Record<string, unknown>).price_per_unit) <= maxPrice);
    }
    if (organicOnly) {
      items = items.filter((item) => Number((item as Record<string, unknown>).is_organic) === 1);
    }
    if (search) {
      items = items.filter((item) => {
        const r = item as Record<string, unknown>;
        return (
          String(r.name || '').toLowerCase().includes(search) ||
          String(r.name_te || '').toLowerCase().includes(search) ||
          String(r.farm_name || '').toLowerCase().includes(search) ||
          String(r.farmer_name || '').toLowerCase().includes(search) ||
          String(r.village_address || '').toLowerCase().includes(search) ||
          String(r.category_name || '').toLowerCase().includes(search)
        );
      });
    }
    if (maxDistanceKm && !Number.isNaN(maxDistanceKm) && refLat !== null && refLng !== null) {
      items = items.filter((item) => item.distance_km !== null && item.distance_km <= maxDistanceKm);
    }

    if (sort === 'price_asc') {
      items.sort((a, b) => Number((a as Record<string, unknown>).price_per_unit) - Number((b as Record<string, unknown>).price_per_unit));
    } else if (sort === 'price_desc') {
      items.sort((a, b) => Number((b as Record<string, unknown>).price_per_unit) - Number((a as Record<string, unknown>).price_per_unit));
    } else if (sort === 'distance' && refLat !== null && refLng !== null) {
      items.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
    } else {
      items.sort((a, b) => {
        const ha = String((a as Record<string, unknown>).harvest_date || '');
        const hb = String((b as Record<string, unknown>).harvest_date || '');
        if (hb !== ha) return hb.localeCompare(ha);
        return Number((b as Record<string, unknown>).id) - Number((a as Record<string, unknown>).id);
      });
    }

    res.json({
      products: items,
      coordinates_used: refLat !== null && refLng !== null,
    });
  });

  // Public Marketplace: Farmers discovery
  router.get('/marketplace/farmers', (req, res) => {
    const districtId = req.query.districtId ? Number(req.query.districtId) : null;
    const maxDistanceKm = req.query.maxDistanceKm ? Number(req.query.maxDistanceKm) : null;
    const verifiedOnly = req.query.verifiedOnly === 'true';
    const search = String(req.query.search || '').trim().toLowerCase();

    let refLat: number | null = req.query.lat ? Number(req.query.lat) : null;
    let refLng: number | null = req.query.lng ? Number(req.query.lng) : null;

    if ((refLat === null || refLng === null || Number.isNaN(refLat) || Number.isNaN(refLng)) && req.query.locationId) {
      const loc = db
        .prepare('SELECT latitude, longitude FROM locations WHERE id = ?')
        .get(Number(req.query.locationId)) as { latitude: number; longitude: number } | undefined;
      if (loc) {
        refLat = loc.latitude;
        refLng = loc.longitude;
      }
    }

    const rows = db
      .prepare(`
        SELECT f.id, f.user_id, f.farm_name, f.district_id, f.location_id, f.village_address,
               f.latitude, f.longitude, f.profile_photo, f.farm_photo, f.bio, f.bio_te,
               f.verification_status, f.rating_avg, f.review_count,
               u.full_name AS farmer_name,
               d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te,
               (SELECT COUNT(*) FROM products p WHERE p.farmer_id = f.id AND p.is_available = 1 AND p.stock_quantity > 0) AS active_product_count
        FROM farmers f
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        LEFT JOIN locations l ON l.id = f.location_id
        WHERE u.is_suspended = 0
      `)
      .all() as Array<Record<string, unknown>>;

    let farmers = rows.map((row) => ({
      ...row,
      distance_km: calculateDistanceKm(refLat, refLng, Number(row.latitude), Number(row.longitude)),
    }));

    if (districtId) {
      farmers = farmers.filter((f) => Number((f as Record<string, unknown>).district_id) === districtId);
    }
    if (verifiedOnly) {
      farmers = farmers.filter((f) => (f as Record<string, unknown>).verification_status === 'verified');
    }
    if (search) {
      farmers = farmers.filter((f) => {
        const r = f as Record<string, unknown>;
        return (
          String(r.farm_name || '').toLowerCase().includes(search) ||
          String(r.farmer_name || '').toLowerCase().includes(search) ||
          String(r.village_address || '').toLowerCase().includes(search) ||
          String(r.bio || '').toLowerCase().includes(search)
        );
      });
    }
    if (maxDistanceKm && !Number.isNaN(maxDistanceKm) && refLat !== null && refLng !== null) {
      farmers = farmers.filter((f) => f.distance_km !== null && f.distance_km <= maxDistanceKm);
    }

    farmers.sort((a, b) => {
      if (refLat !== null && refLng !== null) {
        return (a.distance_km ?? 9999) - (b.distance_km ?? 9999);
      }
      return Number((b as Record<string, unknown>).rating_avg) - Number((a as Record<string, unknown>).rating_avg);
    });

    res.json({ farmers, coordinates_used: refLat !== null && refLng !== null });
  });

  // Public Farmer Profile & Reviews
  router.get('/marketplace/farmers/:id', (req, res) => {
    const farmerId = Number(req.params.id);
    const farmer = db
      .prepare(`
        SELECT f.id, f.user_id, f.farm_name, f.district_id, f.location_id, f.village_address,
               f.latitude, f.longitude, f.profile_photo, f.farm_photo, f.bio, f.bio_te,
               f.verification_status, f.rating_avg, f.review_count,
               u.full_name AS farmer_name,
               d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te
        FROM farmers f
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        LEFT JOIN locations l ON l.id = f.location_id
        WHERE f.id = ? AND u.is_suspended = 0
      `)
      .get(farmerId);

    if (!farmer) {
      res.status(404).json({ error: 'Farmer not found.' });
      return;
    }

    const products = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.name_te AS category_name_te
        FROM products p
        JOIN product_categories c ON c.id = p.category_id
        WHERE p.farmer_id = ? AND p.is_available = 1 AND p.stock_quantity > 0
        ORDER BY p.harvest_date DESC, p.id DESC
      `)
      .all(farmerId);

    const reviews = db
      .prepare(`
        SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS customer_name
        FROM reviews r
        JOIN customers c ON c.id = r.customer_id
        JOIN users u ON u.id = c.user_id
        WHERE r.farmer_id = ?
        ORDER BY r.created_at DESC
        LIMIT 20
      `)
      .all(farmerId);

    res.json({ farmer, products, reviews });
  });

  // Public verified testimonials for homepage
  router.get('/marketplace/testimonials', (_req, res) => {
    const reviews = db
      .prepare(`
        SELECT r.id, r.rating, r.comment, r.created_at,
               u.full_name AS customer_name,
               f.farm_name, d.name AS district_name
        FROM reviews r
        JOIN customers c ON c.id = r.customer_id
        JOIN users u ON u.id = c.user_id
        JOIN farmers f ON f.id = r.farmer_id
        JOIN districts d ON d.id = f.district_id
        WHERE r.rating >= 4
        ORDER BY r.created_at DESC
        LIMIT 6
      `)
      .all();
    res.json({ reviews });
  });

  // Customer Portal API
  router.patch('/customer/profile', requireRole('customer'), (req, res) => {
    const { district_id, location_id, delivery_address, pincode } = req.body ?? {};
    db.prepare(`
      UPDATE customers
      SET district_id = COALESCE(?, district_id),
          location_id = ?,
          delivery_address = COALESCE(?, delivery_address),
          pincode = COALESCE(?, pincode)
      WHERE user_id = ?
    `).run(
      district_id ? Number(district_id) : null,
      location_id ? Number(location_id) : null,
      delivery_address !== undefined ? String(delivery_address).trim() : null,
      pincode !== undefined ? String(pincode).trim() : null,
      req.authUser!.id
    );
    res.json(getProfilePayload(req.authUser!));
  });

  router.post('/orders', requireRole('customer'), (req, res) => {
    const { items, fulfillment_type, delivery_address, customer_phone, payment_method, confirm_demo_payment, notes } =
      req.body ?? {};

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }
    if (!['delivery', 'pickup'].includes(fulfillment_type)) {
      res.status(400).json({ error: 'Select delivery or farm pickup.' });
      return;
    }
    if (fulfillment_type === 'delivery' && (!delivery_address || String(delivery_address).trim().length < 5)) {
      res.status(400).json({ error: 'Please enter a valid delivery address.' });
      return;
    }
    const allowedPayMethods = fulfillment_type === 'pickup' ? ['demo_upi', 'pay_at_farm'] : ['demo_upi', 'cod'];
    if (!allowedPayMethods.includes(payment_method)) {
      res.status(400).json({ error: 'Invalid payment method for selected fulfillment type.' });
      return;
    }

    const customerId = req.authUser!.customer_id!;
    const phoneToUse = String(customer_phone || req.authUser!.phone).trim();

    const placeOrdersTx = db.transaction(() => {
      // Fetch and validate all requested products
      const validatedLines: Array<{
        productId: number;
        farmerId: number;
        farmerUserId: number;
        districtId: number;
        farmName: string;
        productName: string;
        unit: string;
        price: number;
        quantity: number;
      }> = [];

      for (const raw of items) {
        const pid = Number(raw.productId);
        const qty = Math.floor(Number(raw.quantity));
        if (!pid || qty <= 0) {
          throw new Error('Invalid product quantity in cart.');
        }

        const prod = db
          .prepare(`
            SELECT p.*, f.user_id AS farmer_user_id, f.district_id, f.farm_name, u.is_suspended
            FROM products p
            JOIN farmers f ON f.id = p.farmer_id
            JOIN users u ON u.id = f.user_id
            WHERE p.id = ?
          `)
          .get(pid) as
          | {
              id: number;
              farmer_id: number;
              farmer_user_id: number;
              district_id: number;
              farm_name: string;
              name: string;
              unit: string;
              price_per_unit: number;
              stock_quantity: number;
              is_available: number;
              is_suspended: number;
            }
          | undefined;

        if (!prod || !prod.is_available || prod.is_suspended) {
          throw new Error('One of the selected products is no longer available.');
        }
        if (prod.stock_quantity < qty) {
          throw new Error(`Insufficient stock for "${prod.name}". Only ${prod.stock_quantity} ${prod.unit} left.`);
        }

        validatedLines.push({
          productId: prod.id,
          farmerId: prod.farmer_id,
          farmerUserId: prod.farmer_user_id,
          districtId: prod.district_id,
          farmName: prod.farm_name,
          productName: prod.name,
          unit: prod.unit,
          price: prod.price_per_unit,
          quantity: qty,
        });
      }

      // Group lines by farmerId so each farmer receives an independent order
      const byFarmer = new Map<number, typeof validatedLines>();
      for (const line of validatedLines) {
        const group = byFarmer.get(line.farmerId) || [];
        group.push(line);
        byFarmer.set(line.farmerId, group);
      }

      const createdOrders: Array<{ id: number; order_code: string; total_amount: number; farm_name: string }> = [];

      for (const [farmerId, lines] of byFarmer.entries()) {
        const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
        const deliveryFee = fulfillment_type === 'pickup' ? 0 : subtotal >= 500 ? 0 : 25;
        const commission = Math.round(subtotal * 0.02 * 100) / 100; // Transparent 2% platform fee
        const total = Math.round((subtotal + deliveryFee) * 100) / 100;
        const orderCode = `FRM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;

        const addr =
          fulfillment_type === 'pickup'
            ? `Farm Pickup — ${lines[0].farmName}`
            : String(delivery_address).trim();

        const orderId = Number(
          db
            .prepare(`
              INSERT INTO orders (
                order_code, customer_id, farmer_id, district_id, fulfillment_type,
                delivery_address, customer_phone, subtotal_amount, delivery_fee,
                platform_commission, total_amount, status, notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?)
            `)
            .run(
              orderCode,
              customerId,
              farmerId,
              lines[0].districtId,
              fulfillment_type,
              addr,
              phoneToUse,
              subtotal,
              deliveryFee,
              commission,
              total,
              String(notes || '').trim()
            ).lastInsertRowid
        );

        const insertItem = db.prepare(`
          INSERT INTO order_items (order_id, product_id, product_name, unit, quantity, unit_price, line_total)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const decStock = db.prepare(`
          UPDATE products
          SET stock_quantity = stock_quantity - ?, updated_at = datetime('now')
          WHERE id = ?
        `);

        for (const l of lines) {
          insertItem.run(orderId, l.productId, l.productName, l.unit, l.quantity, l.price, l.price * l.quantity);
          decStock.run(l.quantity, l.productId);
        }

        const isDemoPaid = payment_method === 'demo_upi' && confirm_demo_payment === true;
        const payRef = `${payment_method.toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        db.prepare(`
          INSERT INTO payments (order_id, method, status, amount, reference_code, is_demo, confirmed_at)
          VALUES (?, ?, ?, ?, ?, 1, ?)
        `).run(
          orderId,
          payment_method,
          isDemoPaid ? 'demo_paid' : 'unpaid',
          total,
          payRef,
          isDemoPaid ? new Date().toISOString() : null
        );

        db.prepare(`
          INSERT INTO notifications (user_id, title, title_te, body, link_tab)
          VALUES (?, ?, ?, ?, 'orders')
        `).run(
          lines[0].farmerUserId,
          `New Order ${orderCode}`,
          `కొత్త ఆర్డర్ ${orderCode}`,
          `${req.authUser!.full_name} ordered ₹${total.toFixed(0)} (${fulfillment_type}).`
        );

        createdOrders.push({ id: orderId, order_code: orderCode, total_amount: total, farm_name: lines[0].farmName });
      }

      return createdOrders;
    });

    try {
      const created = placeOrdersTx();
      res.status(201).json({ orders: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
    }
  });

  router.get('/customer/orders', requireRole('customer'), (req, res) => {
    const orders = db
      .prepare(`
        SELECT o.*, f.farm_name, f.village_address, f.user_id AS farmer_user_id,
               u.full_name AS farmer_name, u.phone AS farmer_phone,
               pay.method AS payment_method, pay.status AS payment_status, pay.reference_code, pay.is_demo,
               rev.id AS review_id, rev.rating AS review_rating, rev.comment AS review_comment
        FROM orders o
        JOIN farmers f ON f.id = o.farmer_id
        JOIN users u ON u.id = f.user_id
        LEFT JOIN payments pay ON pay.order_id = o.id
        LEFT JOIN reviews rev ON rev.order_id = o.id
        WHERE o.customer_id = ?
        ORDER BY o.created_at DESC
      `)
      .all(req.authUser!.customer_id!) as Array<Record<string, unknown>>;

    const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const enriched = orders.map((o) => ({
      ...o,
      items: getItems.all(Number(o.id)),
    }));
    res.json({ orders: enriched });
  });

  router.post('/orders/:id/confirm-demo-payment', requireRole('customer'), (req, res) => {
    const orderId = Number(req.params.id);
    const order = db
      .prepare('SELECT id, customer_id FROM orders WHERE id = ?')
      .get(orderId) as { id: number; customer_id: number } | undefined;

    if (!order || order.customer_id !== req.authUser!.customer_id!) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    db.prepare(`
      UPDATE payments
      SET method = 'demo_upi', status = 'demo_paid', confirmed_at = datetime('now')
      WHERE order_id = ?
    `).run(orderId);
    res.json({ ok: true });
  });

  router.post('/orders/:id/cancel', requireRole('customer'), (req, res) => {
    const orderId = Number(req.params.id);
    const tx = db.transaction(() => {
      const order = db
        .prepare('SELECT * FROM orders WHERE id = ? AND customer_id = ?')
        .get(orderId, req.authUser!.customer_id!) as { id: number; status: string } | undefined;

      if (!order) throw new Error('Order not found.');
      if (order.status !== 'placed') {
        throw new Error('Only orders still in "Placed" status can be cancelled.');
      }

      const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(orderId) as Array<{
        product_id: number;
        quantity: number;
      }>;
      const restore = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?');
      for (const item of items) {
        restore.run(item.quantity, item.product_id);
      }

      db.prepare("UPDATE orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(orderId);
    });

    try {
      tx();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to cancel order.' });
    }
  });

  router.post('/orders/:id/review', requireRole('customer'), (req, res) => {
    const orderId = Number(req.params.id);
    const rating = Math.round(Number(req.body?.rating));
    const comment = String(req.body?.comment || '').trim();

    if (Number.isNaN(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }

    const tx = db.transaction(() => {
      const order = db
        .prepare('SELECT id, customer_id, farmer_id, status FROM orders WHERE id = ?')
        .get(orderId) as { id: number; customer_id: number; farmer_id: number; status: string } | undefined;

      if (!order || order.customer_id !== req.authUser!.customer_id!) {
        throw new Error('Order not found.');
      }
      if (order.status !== 'completed') {
        throw new Error('You can review an order once it is completed.');
      }
      const existing = db.prepare('SELECT id FROM reviews WHERE order_id = ?').get(orderId);
      if (existing) {
        throw new Error('You have already reviewed this order.');
      }

      db.prepare('INSERT INTO reviews (order_id, customer_id, farmer_id, rating, comment) VALUES (?, ?, ?, ?, ?)').run(
        orderId,
        order.customer_id,
        order.farmer_id,
        rating,
        comment
      );

      const stats = db
        .prepare('SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE farmer_id = ?')
        .get(order.farmer_id) as { avg_r: number; cnt: number };

      db.prepare('UPDATE farmers SET rating_avg = ?, review_count = ? WHERE id = ?').run(
        Math.round((stats.avg_r || 0) * 10) / 10,
        stats.cnt,
        order.farmer_id
      );
    });

    try {
      tx();
      res.status(201).json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit review.' });
    }
  });

  router.post('/complaints', requireAuth, (req, res) => {
    const { order_id, subject, description } = req.body ?? {};
    if (!subject || String(subject).trim().length < 4 || !description || String(description).trim().length < 8) {
      res.status(400).json({ error: 'Please provide a clear subject and description.' });
      return;
    }
    db.prepare('INSERT INTO complaints (user_id, order_id, subject, description) VALUES (?, ?, ?, ?)').run(
      req.authUser!.id,
      order_id ? Number(order_id) : null,
      String(subject).trim(),
      String(description).trim()
    );
    res.status(201).json({ ok: true });
  });

  // Farmer Portal API
  router.get('/farmer/dashboard', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const farmer = db
      .prepare(`
        SELECT f.*, d.name AS district_name, d.name_te AS district_name_te,
               l.village_name, l.village_name_te
        FROM farmers f
        JOIN districts d ON d.id = f.district_id
        LEFT JOIN locations l ON l.id = f.location_id
        WHERE f.id = ?
      `)
      .get(farmerId);

    const products = db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.name_te AS category_name_te
        FROM products p
        JOIN product_categories c ON c.id = p.category_id
        WHERE p.farmer_id = ?
        ORDER BY p.created_at DESC
      `)
      .all(farmerId);

    const orders = db
      .prepare(`
        SELECT o.*, u.full_name AS customer_name, u.id AS customer_user_id,
               pay.method AS payment_method, pay.status AS payment_status, pay.reference_code
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        JOIN users u ON u.id = c.user_id
        LEFT JOIN payments pay ON pay.order_id = o.id
        WHERE o.farmer_id = ?
        ORDER BY o.created_at DESC
      `)
      .all(farmerId) as Array<Record<string, unknown>>;

    const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const enrichedOrders = orders.map((o) => ({
      ...o,
      items: getItems.all(Number(o.id)),
    }));

    const verifications = db
      .prepare('SELECT * FROM farmer_verifications WHERE farmer_id = ? ORDER BY submitted_at DESC')
      .all(farmerId);

    const earnings = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'completed' THEN subtotal_amount - platform_commission ELSE 0 END), 0) AS net_completed,
          COALESCE(SUM(CASE WHEN status NOT IN ('rejected', 'cancelled') THEN subtotal_amount ELSE 0 END), 0) AS gross_active,
          COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completed_count,
          COUNT(CASE WHEN status IN ('placed', 'accepted', 'harvesting', 'ready', 'out_for_delivery') THEN 1 END) AS active_count
        FROM orders
        WHERE farmer_id = ?
      `)
      .get(farmerId);

    res.json({ farmer, products, orders: enrichedOrders, verifications, earnings });
  });

  router.patch('/farmer/profile', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const { farm_name, district_id, location_id, village_address, bio, bio_te, upi_id, profile_photo, farm_photo } =
      req.body ?? {};

    let lat: number | null = null;
    let lng: number | null = null;
    if (location_id) {
      const loc = db
        .prepare('SELECT latitude, longitude FROM locations WHERE id = ?')
        .get(Number(location_id)) as { latitude: number; longitude: number } | undefined;
      if (loc) {
        lat = loc.latitude;
        lng = loc.longitude;
      }
    }

    db.prepare(`
      UPDATE farmers
      SET farm_name = COALESCE(?, farm_name),
          district_id = COALESCE(?, district_id),
          location_id = COALESCE(?, location_id),
          village_address = COALESCE(?, village_address),
          latitude = COALESCE(?, latitude),
          longitude = COALESCE(?, longitude),
          bio = COALESCE(?, bio),
          bio_te = COALESCE(?, bio_te),
          upi_id = COALESCE(?, upi_id),
          profile_photo = COALESCE(?, profile_photo),
          farm_photo = COALESCE(?, farm_photo)
      WHERE id = ?
    `).run(
      farm_name ? String(farm_name).trim() : null,
      district_id ? Number(district_id) : null,
      location_id ? Number(location_id) : null,
      village_address ? String(village_address).trim() : null,
      lat,
      lng,
      bio !== undefined ? String(bio).trim() : null,
      bio_te !== undefined ? String(bio_te).trim() : null,
      upi_id !== undefined ? String(upi_id).trim() : null,
      profile_photo !== undefined ? String(profile_photo).trim() : null,
      farm_photo !== undefined ? String(farm_photo).trim() : null,
      farmerId
    );

    res.json(getProfilePayload(req.authUser!));
  });

  router.post('/farmer/verification', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const { document_type, document_number_masked, farm_proof_note } = req.body ?? {};
    if (!document_type || !document_number_masked || String(document_number_masked).trim().length < 4) {
      res.status(400).json({ error: 'Document type and masked reference number are required.' });
      return;
    }

    const pending = db
      .prepare("SELECT id FROM farmer_verifications WHERE farmer_id = ? AND status = 'pending'")
      .get(farmerId);
    if (pending) {
      res.status(400).json({ error: 'You already have a verification request awaiting admin review.' });
      return;
    }

    db.prepare(`
      INSERT INTO farmer_verifications (farmer_id, document_type, document_number_masked, farm_proof_note, status)
      VALUES (?, ?, ?, ?, 'pending')
    `).run(
      farmerId,
      String(document_type).trim(),
      String(document_number_masked).trim(),
      String(farm_proof_note || '').trim()
    );

    db.prepare("UPDATE farmers SET verification_status = 'pending' WHERE id = ?").run(farmerId);

    res.status(201).json({ ok: true });
  });

  router.post('/farmer/products', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const { name, name_te, category_id, description, price_per_unit, unit, stock_quantity, harvest_date, is_organic, image_url } =
      req.body ?? {};

    if (!name || String(name).trim().length < 2) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const price = Number(price_per_unit);
    const stock = Math.floor(Number(stock_quantity));
    if (Number.isNaN(price) || price <= 0) {
      res.status(400).json({ error: 'Price must be greater than ₹0.' });
      return;
    }
    if (Number.isNaN(stock) || stock < 0) {
      res.status(400).json({ error: 'Stock quantity cannot be negative.' });
      return;
    }

    const allowedUnits = ['kg', '500g', 'bundle', 'dozen', 'litre', 'quintal', 'box'];
    if (!allowedUnits.includes(unit)) {
      res.status(400).json({ error: 'Invalid measurement unit.' });
      return;
    }

    const id = Number(
      db
        .prepare(`
          INSERT INTO products (
            farmer_id, category_id, name, name_te, description, price_per_unit,
            unit, stock_quantity, harvest_date, is_organic, is_available, image_url
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(
          farmerId,
          Number(category_id) || 1,
          String(name).trim(),
          String(name_te || '').trim(),
          String(description || '').trim(),
          price,
          unit,
          stock,
          String(harvest_date || new Date().toISOString().slice(0, 10)),
          is_organic ? 1 : 0,
          String(image_url || '').trim()
        ).lastInsertRowid
    );

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.status(201).json({ product: created });
  });

  router.patch('/farmer/products/:id', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const prodId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM products WHERE id = ? AND farmer_id = ?')
      .get(prodId, farmerId);
    if (!existing) {
      res.status(404).json({ error: 'Product not found in your farm inventory.' });
      return;
    }

    const { price_per_unit, stock_quantity, is_available, harvest_date, name, description } = req.body ?? {};
    if (price_per_unit !== undefined && Number(price_per_unit) <= 0) {
      res.status(400).json({ error: 'Price must be positive.' });
      return;
    }
    if (stock_quantity !== undefined && Number(stock_quantity) < 0) {
      res.status(400).json({ error: 'Stock cannot be negative.' });
      return;
    }

    db.prepare(`
      UPDATE products
      SET name = COALESCE(?, name),
          description = COALESCE(?, description),
          price_per_unit = COALESCE(?, price_per_unit),
          stock_quantity = COALESCE(?, stock_quantity),
          is_available = COALESCE(?, is_available),
          harvest_date = COALESCE(?, harvest_date),
          updated_at = datetime('now')
      WHERE id = ? AND farmer_id = ?
    `).run(
      name !== undefined ? String(name).trim() : null,
      description !== undefined ? String(description).trim() : null,
      price_per_unit !== undefined ? Number(price_per_unit) : null,
      stock_quantity !== undefined ? Math.floor(Number(stock_quantity)) : null,
      is_available !== undefined ? (is_available ? 1 : 0) : null,
      harvest_date !== undefined ? String(harvest_date) : null,
      prodId,
      farmerId
    );

    res.json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(prodId) });
  });

  router.delete('/farmer/products/:id', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const prodId = Number(req.params.id);
    const existing = db
      .prepare('SELECT id FROM products WHERE id = ? AND farmer_id = ?')
      .get(prodId, farmerId);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const linkedOrder = db.prepare('SELECT id FROM order_items WHERE product_id = ? LIMIT 1').get(prodId);
    if (linkedOrder) {
      db.prepare('UPDATE products SET is_available = 0, stock_quantity = 0 WHERE id = ?').run(prodId);
      res.json({ ok: true, archived: true });
      return;
    }

    db.prepare('DELETE FROM products WHERE id = ? AND farmer_id = ?').run(prodId, farmerId);
    res.json({ ok: true, archived: false });
  });

  router.patch('/farmer/orders/:id/status', requireRole('farmer'), (req, res) => {
    const farmerId = req.authUser!.farmer_id!;
    const orderId = Number(req.params.id);
    const nextStatus = String(req.body?.status || '');
    const allowed = ['accepted', 'rejected', 'harvesting', 'ready', 'out_for_delivery', 'completed'];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status transition.' });
      return;
    }

    const tx = db.transaction(() => {
      const order = db
        .prepare(`
          SELECT o.*, c.user_id AS customer_user_id
          FROM orders o
          JOIN customers c ON c.id = o.customer_id
          WHERE o.id = ? AND o.farmer_id = ?
        `)
        .get(orderId, farmerId) as { id: number; order_code: string; status: string; customer_user_id: number } | undefined;

      if (!order) throw new Error('Order not found for your farm.');
      if (['completed', 'rejected', 'cancelled'].includes(order.status)) {
        throw new Error(`Order is already ${order.status}.`);
      }

      if (nextStatus === 'rejected') {
        const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(orderId) as Array<{
          product_id: number;
          quantity: number;
        }>;
        const restore = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?');
        for (const item of items) {
          restore.run(item.quantity, item.product_id);
        }
      }

      db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(nextStatus, orderId);

      if (nextStatus === 'completed') {
        db.prepare(`
          UPDATE payments
          SET status = CASE WHEN status = 'unpaid' THEN 'collected' ELSE status END,
              confirmed_at = COALESCE(confirmed_at, datetime('now'))
          WHERE order_id = ?
        `).run(orderId);
      }

      db.prepare(`
        INSERT INTO notifications (user_id, title, title_te, body, link_tab)
        VALUES (?, ?, ?, ?, 'orders')
      `).run(
        order.customer_user_id,
        `Order ${order.order_code}: ${nextStatus.replace(/_/g, ' ')}`,
        `ఆర్డర్ ${order.order_code} స్థితి: ${nextStatus.replace(/_/g, ' ')}`,
        `Your order status was updated to "${nextStatus.replace(/_/g, ' ')}".`
      );
    });

    try {
      tx();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update order status.' });
    }
  });

  // Farmer-Customer Messaging
  router.get('/messages', requireAuth, (req, res) => {
    const uid = req.authUser!.id;
    const messages = db
      .prepare(`
        SELECT m.*,
               su.full_name AS sender_name, su.role AS sender_role,
               ru.full_name AS receiver_name, ru.role AS receiver_role,
               f.farm_name
        FROM messages m
        JOIN users su ON su.id = m.sender_user_id
        JOIN users ru ON ru.id = m.receiver_user_id
        LEFT JOIN farmers f ON f.id = m.farmer_id
        WHERE m.sender_user_id = ? OR m.receiver_user_id = ?
        ORDER BY m.created_at ASC
      `)
      .all(uid, uid);

    db.prepare('UPDATE messages SET is_read = 1 WHERE receiver_user_id = ?').run(uid);
    res.json({ messages });
  });

  router.post('/messages', requireAuth, (req, res) => {
    const { receiver_user_id, farmer_id, order_id, body } = req.body ?? {};
    if (!receiver_user_id || !body || String(body).trim().length === 0) {
      res.status(400).json({ error: 'Message text and recipient are required.' });
      return;
    }

    const recipient = db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(Number(receiver_user_id)) as
      | { id: number; full_name: string }
      | undefined;
    if (!recipient) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }

    const id = Number(
      db
        .prepare(`
          INSERT INTO messages (sender_user_id, receiver_user_id, farmer_id, order_id, body)
          VALUES (?, ?, ?, ?, ?)
        `)
        .run(
          req.authUser!.id,
          recipient.id,
          farmer_id ? Number(farmer_id) : null,
          order_id ? Number(order_id) : null,
          String(body).trim()
        ).lastInsertRowid
    );

    res.status(201).json({ id });
  });

  // Notifications
  router.get('/notifications', requireAuth, (req, res) => {
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
      .all(req.authUser!.id);
    res.json({ notifications });
  });

  router.post('/notifications/read-all', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
    res.json({ ok: true });
  });

  // Admin Portal API (strictly protected)
  router.get('/admin/overview', requireRole('admin'), (_req, res) => {
    const counts = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM farmers) AS total_farmers,
          (SELECT COUNT(*) FROM farmers WHERE verification_status = 'verified') AS verified_farmers,
          (SELECT COUNT(*) FROM farmer_verifications WHERE status = 'pending') AS pending_verifications,
          (SELECT COUNT(*) FROM customers) AS total_customers,
          (SELECT COUNT(*) FROM products WHERE is_available = 1) AS active_products,
          (SELECT COUNT(*) FROM orders) AS total_orders,
          (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status NOT IN ('rejected', 'cancelled')) AS gross_gmv,
          (SELECT COALESCE(SUM(platform_commission), 0) FROM orders WHERE status = 'completed') AS realized_commission,
          (SELECT COUNT(*) FROM complaints WHERE status != 'resolved') AS open_complaints
      `)
      .get();

    const byDistrict = db
      .prepare(`
        SELECT d.id, d.name, d.state,
               COUNT(DISTINCT f.id) AS farmer_count,
               COUNT(DISTINCT o.id) AS order_count,
               COALESCE(SUM(CASE WHEN o.status NOT IN ('rejected', 'cancelled') THEN o.total_amount ELSE 0 END), 0) AS district_gmv
        FROM districts d
        LEFT JOIN farmers f ON f.district_id = d.id
        LEFT JOIN orders o ON o.district_id = d.id
        GROUP BY d.id
        ORDER BY district_gmv DESC, d.id ASC
      `)
      .all();

    const byCategory = db
      .prepare(`
        SELECT c.name, COUNT(p.id) AS product_count, COALESCE(SUM(p.stock_quantity), 0) AS total_stock
        FROM product_categories c
        LEFT JOIN products p ON p.category_id = c.id AND p.is_available = 1
        GROUP BY c.id
        ORDER BY product_count DESC
      `)
      .all();

    res.json({ counts, byDistrict, byCategory });
  });

  router.get('/admin/farmers', requireRole('admin'), (_req, res) => {
    const farmers = db
      .prepare(`
        SELECT f.*, u.full_name, u.email, u.phone, u.is_suspended, u.created_at AS user_created_at,
               d.name AS district_name,
               (SELECT COUNT(*) FROM products p WHERE p.farmer_id = f.id) AS product_count,
               (SELECT COUNT(*) FROM orders o WHERE o.farmer_id = f.id) AS order_count
        FROM farmers f
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        ORDER BY f.created_at DESC
      `)
      .all();
    res.json({ farmers });
  });

  router.patch('/admin/users/:userId/suspend', requireRole('admin'), (req, res) => {
    const targetUserId = Number(req.params.userId);
    const suspend = req.body?.is_suspended ? 1 : 0;
    const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetUserId) as
      | { id: number; role: string }
      | undefined;
    if (!target || target.role === 'admin') {
      res.status(400).json({ error: 'Cannot modify admin account status.' });
      return;
    }
    db.prepare('UPDATE users SET is_suspended = ? WHERE id = ?').run(suspend, targetUserId);
    if (suspend) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetUserId);
    }
    res.json({ ok: true });
  });

  router.get('/admin/verifications', requireRole('admin'), (_req, res) => {
    const verifications = db
      .prepare(`
        SELECT fv.*, f.farm_name, f.village_address, f.district_id,
               u.full_name AS farmer_name, u.phone AS farmer_phone, u.email AS farmer_email,
               d.name AS district_name
        FROM farmer_verifications fv
        JOIN farmers f ON f.id = fv.farmer_id
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        ORDER BY CASE WHEN fv.status = 'pending' THEN 0 ELSE 1 END, fv.submitted_at DESC
      `)
      .all();
    res.json({ verifications });
  });

  router.patch('/admin/verifications/:id', requireRole('admin'), (req, res) => {
    const verId = Number(req.params.id);
    const decision = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : null;
    const adminNotes = String(req.body?.admin_notes || '').trim();
    if (!decision) {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }

    const tx = db.transaction(() => {
      const ver = db
        .prepare('SELECT fv.*, f.user_id AS farmer_user_id FROM farmer_verifications fv JOIN farmers f ON f.id = fv.farmer_id WHERE fv.id = ?')
        .get(verId) as { id: number; farmer_id: number; farmer_user_id: number } | undefined;

      if (!ver) throw new Error('Verification record not found.');

      db.prepare(`
        UPDATE farmer_verifications
        SET status = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = datetime('now')
        WHERE id = ?
      `).run(decision, adminNotes, req.authUser!.admin_id!, verId);

      db.prepare('UPDATE farmers SET verification_status = ? WHERE id = ?').run(
        decision === 'approved' ? 'verified' : 'rejected',
        ver.farmer_id
      );

      db.prepare(`
        INSERT INTO notifications (user_id, title, title_te, body, link_tab)
        VALUES (?, ?, ?, ?, 'verification')
      `).run(
        ver.farmer_user_id,
        decision === 'approved' ? 'Farmora Verification Approved' : 'Verification Needs Attention',
        decision === 'approved' ? 'రైతు ధృవీకరణ ఆమోదించబడింది' : 'ధృవీకరణ తిరస్కరించబడింది',
        decision === 'approved'
          ? 'Your Verified Farmer status is now active across the marketplace.'
          : `Verification was not approved: ${adminNotes || 'Please resubmit valid farm documents.'}`
      );
    });

    try {
      tx();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review verification.' });
    }
  });

  router.get('/admin/customers', requireRole('admin'), (_req, res) => {
    const customers = db
      .prepare(`
        SELECT c.*, u.full_name, u.email, u.phone, u.is_suspended, u.created_at AS user_created_at,
               d.name AS district_name,
               (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS order_count
        FROM customers c
        JOIN users u ON u.id = c.user_id
        LEFT JOIN districts d ON d.id = c.district_id
        ORDER BY c.created_at DESC
      `)
      .all();
    res.json({ customers });
  });

  router.get('/admin/products', requireRole('admin'), (_req, res) => {
    const products = db
      .prepare(`
        SELECT p.*, c.name AS category_name, f.farm_name, u.full_name AS farmer_name, d.name AS district_name
        FROM products p
        JOIN product_categories c ON c.id = p.category_id
        JOIN farmers f ON f.id = p.farmer_id
        JOIN users u ON u.id = f.user_id
        JOIN districts d ON d.id = f.district_id
        ORDER BY p.created_at DESC
      `)
      .all();
    res.json({ products });
  });

  router.patch('/admin/products/:id/toggle', requireRole('admin'), (req, res) => {
    const pid = Number(req.params.id);
    const available = req.body?.is_available ? 1 : 0;
    db.prepare('UPDATE products SET is_available = ? WHERE id = ?').run(available, pid);
    res.json({ ok: true });
  });

  router.post('/admin/categories', requireRole('admin'), (req, res) => {
    const { name, name_te, description } = req.body ?? {};
    if (!name || String(name).trim().length < 2) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = String(name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const id = Number(
      db
        .prepare('INSERT INTO product_categories (slug, name, name_te, description) VALUES (?, ?, ?, ?)')
        .run(slug, String(name).trim(), String(name_te || name).trim(), String(description || '').trim())
        .lastInsertRowid
    );
    res.status(201).json({ id });
  });

  router.post('/admin/districts', requireRole('admin'), (req, res) => {
    const { name, name_te, state, center_lat, center_lng } = req.body ?? {};
    if (!name || !center_lat || !center_lng) {
      res.status(400).json({ error: 'District name and center coordinates are required.' });
      return;
    }
    const id = Number(
      db
        .prepare('INSERT INTO districts (name, name_te, state, center_lat, center_lng) VALUES (?, ?, ?, ?, ?)')
        .run(
          String(name).trim(),
          String(name_te || name).trim(),
          String(state || 'Andhra Pradesh').trim(),
          Number(center_lat),
          Number(center_lng)
        ).lastInsertRowid
    );
    res.status(201).json({ id });
  });

  router.post('/admin/locations', requireRole('admin'), (req, res) => {
    const { district_id, village_name, village_name_te, mandal, pincode, latitude, longitude } = req.body ?? {};
    if (!district_id || !village_name || !latitude || !longitude) {
      res.status(400).json({ error: 'District, village name, and coordinates are required.' });
      return;
    }
    const id = Number(
      db
        .prepare(`
          INSERT INTO locations (district_id, village_name, village_name_te, mandal, pincode, latitude, longitude)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          Number(district_id),
          String(village_name).trim(),
          String(village_name_te || village_name).trim(),
          String(mandal || village_name).trim(),
          String(pincode || '522000').trim(),
          Number(latitude),
          Number(longitude)
        ).lastInsertRowid
    );
    res.status(201).json({ id });
  });

  router.get('/admin/orders', requireRole('admin'), (_req, res) => {
    const orders = db
      .prepare(`
        SELECT o.*, f.farm_name, cu.full_name AS customer_name, fu.full_name AS farmer_name,
               d.name AS district_name, pay.method AS payment_method, pay.status AS payment_status,
               pay.reference_code, pay.is_demo
        FROM orders o
        JOIN farmers f ON f.id = o.farmer_id
        JOIN users fu ON fu.id = f.user_id
        JOIN customers c ON c.id = o.customer_id
        JOIN users cu ON cu.id = c.user_id
        JOIN districts d ON d.id = o.district_id
        LEFT JOIN payments pay ON pay.order_id = o.id
        ORDER BY o.created_at DESC
      `)
      .all();
    res.json({ orders });
  });

  router.get('/admin/complaints', requireRole('admin'), (_req, res) => {
    const complaints = db
      .prepare(`
        SELECT cp.*, u.full_name AS user_name, u.role AS user_role, u.email AS user_email
        FROM complaints cp
        JOIN users u ON u.id = cp.user_id
        ORDER BY CASE WHEN cp.status = 'open' THEN 0 ELSE 1 END, cp.created_at DESC
      `)
      .all();
    res.json({ complaints });
  });

  router.patch('/admin/complaints/:id', requireRole('admin'), (req, res) => {
    const id = Number(req.params.id);
    const { status, admin_resolution } = req.body ?? {};
    if (!['open', 'in_review', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid complaint status.' });
      return;
    }
    db.prepare("UPDATE complaints SET status = ?, admin_resolution = ?, updated_at = datetime('now') WHERE id = ?").run(
      status,
      String(admin_resolution || '').trim(),
      id
    );
    res.json({ ok: true });
  });

  return router;
}
