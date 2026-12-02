export type Language = 'en' | 'te';
export type UserRole = 'customer' | 'farmer' | 'admin';

export interface District {
  id: number;
  name: string;
  name_te: string;
  state: string;
  center_lat: number;
  center_lng: number;
  is_active: number;
}

export interface LocationItem {
  id: number;
  district_id: number;
  village_name: string;
  village_name_te: string;
  mandal: string;
  pincode: string;
  latitude: number;
  longitude: number;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  name_te: string;
  description: string;
  sort_order: number;
}

export interface AuthUser {
  id: number;
  email: string;
  phone: string;
  full_name: string;
  role: UserRole;
  preferred_language: Language;
  is_suspended: number;
  farmer_id?: number;
  customer_id?: number;
  admin_id?: number;
}

export interface FarmerProfile {
  id: number;
  user_id: number;
  farm_name: string;
  farmer_name?: string;
  district_id: number;
  district_name?: string;
  district_name_te?: string;
  location_id: number | null;
  village_name?: string;
  village_name_te?: string;
  village_address: string;
  latitude: number;
  longitude: number;
  profile_photo: string;
  farm_photo: string;
  bio: string;
  bio_te: string;
  upi_id: string;
  subscription_tier: 'pilot_free' | 'pro';
  verification_status: 'pending' | 'verified' | 'rejected';
  rating_avg: number;
  review_count: number;
  distance_km?: number | null;
  active_product_count?: number;
}

export interface CustomerProfile {
  id: number;
  user_id: number;
  district_id: number | null;
  district_name?: string;
  location_id: number | null;
  village_name?: string;
  latitude?: number;
  longitude?: number;
  delivery_address: string;
  pincode: string;
}

export interface Product {
  id: number;
  farmer_id: number;
  farmer_user_id?: number;
  category_id: number;
  category_name: string;
  category_name_te: string;
  category_slug?: string;
  name: string;
  name_te: string;
  description: string;
  price_per_unit: number;
  unit: 'kg' | '500g' | 'bundle' | 'dozen' | 'litre' | 'quintal' | 'box';
  stock_quantity: number;
  harvest_date: string;
  is_organic: number;
  is_available: number;
  image_url: string;
  farm_name: string;
  farmer_name: string;
  farmer_photo?: string;
  village_address: string;
  village_name?: string;
  district_id: number;
  district_name: string;
  district_name_te?: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  rating_avg: number;
  review_count: number;
  distance_km?: number | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  customer_id: number;
  farmer_id: number;
  farmer_user_id?: number;
  customer_user_id?: number;
  district_id: number;
  fulfillment_type: 'delivery' | 'pickup';
  delivery_address: string;
  customer_phone: string;
  customer_name?: string;
  farm_name?: string;
  farmer_name?: string;
  farmer_phone?: string;
  village_address?: string;
  subtotal_amount: number;
  delivery_fee: number;
  platform_commission: number;
  total_amount: number;
  status:
    | 'placed'
    | 'accepted'
    | 'rejected'
    | 'harvesting'
    | 'ready'
    | 'out_for_delivery'
    | 'completed'
    | 'cancelled';
  notes: string;
  payment_method: 'demo_upi' | 'cod' | 'pay_at_farm';
  payment_status: 'unpaid' | 'demo_paid' | 'collected' | 'refunded';
  reference_code: string;
  is_demo: number;
  review_id?: number | null;
  review_rating?: number | null;
  review_comment?: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface MessageRecord {
  id: number;
  sender_user_id: number;
  receiver_user_id: number;
  farmer_id: number | null;
  order_id: number | null;
  body: string;
  is_read: number;
  created_at: string;
  sender_name: string;
  sender_role: UserRole;
  receiver_name: string;
  receiver_role: UserRole;
  farm_name?: string;
}

export interface NotificationRecord {
  id: number;
  user_id: number;
  title: string;
  title_te: string;
  body: string;
  link_tab: string;
  is_read: number;
  created_at: string;
}

export interface VerificationRecord {
  id: number;
  farmer_id: number;
  document_type: string;
  document_number_masked: string;
  farm_proof_note: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes: string;
  submitted_at: string;
  reviewed_at: string | null;
  farm_name?: string;
  farmer_name?: string;
  farmer_phone?: string;
  village_address?: string;
  district_name?: string;
}

export interface ComplaintRecord {
  id: number;
  user_id: number;
  order_id: number | null;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  admin_resolution: string;
  created_at: string;
  user_name: string;
  user_role: UserRole;
  user_email: string;
}
