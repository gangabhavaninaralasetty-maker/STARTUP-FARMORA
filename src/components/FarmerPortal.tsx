import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  LogOut,
  Plus,
  ShieldCheck,
  Package,
  ShoppingBag,
  MessageSquare,
  UserCheck,
  Mic,
  Upload,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../api';
import { t } from '../i18n';
import type {
  AuthUser,
  Category,
  District,
  FarmerProfile,
  Language,
  LocationItem,
  MessageRecord,
  OrderRecord,
  Product,
  VerificationRecord,
} from '../types';
import { SafeImage } from './SafeImage';

interface FarmerPortalProps {
  lang: Language;
  user: AuthUser;
  districts: District[];
  locations: LocationItem[];
  categories: Category[];
  onBackToMarket: () => void;
  onLogout: () => void;
}

interface EarningsSummary {
  net_completed: number;
  gross_active: number;
  completed_count: number;
  active_count: number;
}

export function FarmerPortal({
  lang,
  user,
  districts,
  locations,
  categories,
  onBackToMarket,
  onLogout,
}: FarmerPortalProps) {
  const copy = t(lang);
  const [tab, setTab] = useState<'orders' | 'products' | 'profile' | 'verification' | 'messages'>('orders');
  const [farmer, setFarmer] = useState<FarmerProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [earnings, setEarnings] = useState<EarningsSummary>({
    net_completed: 0,
    gross_active: 0,
    completed_count: 0,
    active_count: 0,
  });
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Add Product Form
  const [prodName, setProdName] = useState('');
  const [prodNameTe, setProdNameTe] = useState('');
  const [prodCatId, setProdCatId] = useState<number>(categories[0]?.id || 1);
  const [prodPrice, setProdPrice] = useState('');
  const [prodUnit, setProdUnit] = useState<'kg' | '500g' | 'bundle' | 'dozen' | 'litre' | 'quintal' | 'box'>('kg');
  const [prodStock, setProdStock] = useState('');
  const [prodHarvestDate, setProdHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [prodOrganic, setProdOrganic] = useState(true);
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('/src/assets/images/product_country_tomatoes_1794579218767.jpg');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState('');

  // Inline product edit drafts
  const [editDrafts, setEditDrafts] = useState<Record<number, { price: string; stock: string }>>({});

  // Profile Edit state
  const [farmName, setFarmName] = useState('');
  const [districtId, setDistrictId] = useState<number>(1);
  const [locationId, setLocationId] = useState<string>('');
  const [villageAddress, setVillageAddress] = useState('');
  const [upiId, setUpiId] = useState('');
  const [bio, setBio] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [farmPhoto, setFarmPhoto] = useState('');

  // Verification Submit state
  const [docType, setDocType] = useState('Pattadar Passbook');
  const [docNumMasked, setDocNumMasked] = useState('');
  const [farmProofNote, setFarmProofNote] = useState('');

  // Messaging reply
  const [replyPeerId, setReplyPeerId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');

  async function loadDashboard() {
    setLoading(true);
    try {
      const [dash, msgRes] = await Promise.all([
        apiFetch<{
          farmer: FarmerProfile;
          products: Product[];
          orders: OrderRecord[];
          verifications: VerificationRecord[];
          earnings: EarningsSummary;
        }>('/api/farmer/dashboard'),
        apiFetch<{ messages: MessageRecord[] }>('/api/messages'),
      ]);
      setFarmer(dash.farmer);
      setProducts(dash.products);
      setOrders(dash.orders);
      setVerifications(dash.verifications);
      setEarnings(dash.earnings);
      setMessages(msgRes.messages);

      // Sync profile fields
      setFarmName(dash.farmer.farm_name);
      setDistrictId(dash.farmer.district_id);
      setLocationId(dash.farmer.location_id ? String(dash.farmer.location_id) : '');
      setVillageAddress(dash.farmer.village_address);
      setUpiId(dash.farmer.upi_id || '');
      setBio(dash.farmer.bio || '');
      setProfilePhoto(dash.farmer.profile_photo || '');
      setFarmPhoto(dash.farmer.farm_photo || '');

      const drafts: Record<number, { price: string; stock: string }> = {};
      for (const p of dash.products) {
        drafts[p.id] = { price: String(p.price_per_unit), stock: String(p.stock_quantity) };
      }
      setEditDrafts(drafts);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleProductFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setErrorMsg('');
    try {
      const url = await uploadImageFile(file);
      setProdImageUrl(url);
      setNotice('Product photo uploaded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImg(false);
    }
  }

  async function handleProfilePhotoUpload(e: ChangeEvent<HTMLInputElement>, target: 'profile' | 'farm') {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      if (target === 'profile') setProfilePhoto(url);
      else setFarmPhoto(url);
      setNotice('Photo uploaded. Click Save Farm Profile to publish.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  function handleVoiceDraftBeta() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFeedback(
        'Voice-based listing (Future Feature Beta): Browser Speech Recognition is unavailable here. Please type product details below.'
      );
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      start: () => void;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
    };
    recognition.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    setVoiceFeedback('Listening... say e.g. "Country Tomatoes 40 rupees 50 kg"');
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setVoiceFeedback(`Captured voice draft: "${transcript}"`);
      const priceMatch = transcript.match(/(\d+)\s*(?:rupees|rs|₹)/i);
      const stockMatch = transcript.match(/(\d+)\s*(?:kg|kilos|dozen|bundle|litre)/i);
      if (priceMatch) setProdPrice(priceMatch[1]);
      if (stockMatch) setProdStock(stockMatch[1]);
      const cleanedName = transcript
        .replace(/(\d+)\s*(?:rupees|rs|₹).*/i, '')
        .trim();
      if (cleanedName) setProdName(cleanedName);
    };
    recognition.onerror = () => {
      setVoiceFeedback('Voice capture ended without speech. Enter details manually.');
    };
    recognition.start();
  }

  async function handleAddProduct(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/farmer/products', {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          name_te: prodNameTe,
          category_id: prodCatId,
          price_per_unit: Number(prodPrice),
          unit: prodUnit,
          stock_quantity: Number(prodStock),
          harvest_date: prodHarvestDate,
          is_organic: prodOrganic,
          description: prodDesc,
          image_url: prodImageUrl,
        }),
      });
      setProdName('');
      setProdNameTe('');
      setProdPrice('');
      setProdStock('');
      setProdDesc('');
      setNotice('New harvest product published to the district marketplace.');
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add product.');
    }
  }

  async function handleSaveProductInline(prodId: number) {
    const draft = editDrafts[prodId];
    if (!draft) return;
    setErrorMsg('');
    try {
      await apiFetch(`/api/farmer/products/${prodId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          price_per_unit: Number(draft.price),
          stock_quantity: Number(draft.stock),
        }),
      });
      setNotice('Product price & stock updated.');
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleToggleAvailability(prod: Product) {
    await apiFetch(`/api/farmer/products/${prod.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_available: prod.is_available ? 0 : 1 }),
    });
    loadDashboard();
  }

  async function handleDeleteProduct(prodId: number) {
    await apiFetch(`/api/farmer/products/${prodId}`, { method: 'DELETE' });
    setNotice('Product removed from active listing.');
    loadDashboard();
  }

  async function handleOrderStatus(orderId: number, status: string) {
    setErrorMsg('');
    try {
      await apiFetch(`/api/farmer/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Order updated to "${status.replace(/_/g, ' ')}".`);
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update order.');
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    await apiFetch('/api/farmer/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        farm_name: farmName,
        district_id: districtId,
        location_id: locationId ? Number(locationId) : null,
        village_address: villageAddress,
        upi_id: upiId,
        bio,
        profile_photo: profilePhoto,
        farm_photo: farmPhoto,
      }),
    });
    setNotice('Farm profile updated.');
    loadDashboard();
  }

  async function handleSubmitVerification(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/api/farmer/verification', {
        method: 'POST',
        body: JSON.stringify({
          document_type: docType,
          document_number_masked: docNumMasked,
          farm_proof_note: farmProofNote,
        }),
      });
      setDocNumMasked('');
      setFarmProofNote('');
      setNotice('Verification request submitted to District Admin.');
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit verification.');
    }
  }

  async function handleReplyMessage(e: FormEvent) {
    e.preventDefault();
    if (!replyPeerId || !replyText.trim()) return;
    await apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({
        receiver_user_id: replyPeerId,
        farmer_id: farmer?.id,
        body: replyText.trim(),
      }),
    });
    setReplyText('');
    loadDashboard();
  }

  const districtLocations = locations.filter((l) => l.district_id === Number(districtId));

  const customerPeers = new Map<number, string>();
  for (const m of messages) {
    const peerId = m.sender_user_id === user.id ? m.receiver_user_id : m.sender_user_id;
    const peerName = m.sender_user_id === user.id ? m.receiver_name : m.sender_name;
    customerPeers.set(peerId, peerName);
  }
  for (const o of orders) {
    if (o.customer_user_id && o.customer_name) {
      customerPeers.set(o.customer_user_id, o.customer_name);
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E3E7DF]">
        <div>
          <button
            type="button"
            onClick={onBackToMarket}
            className="text-xs font-semibold text-[#14452F] inline-flex items-center gap-1 hover:underline mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> View Live Marketplace
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
            Farmer Portal · {farmer?.farm_name || user.full_name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#55635A] mt-1">
            <span>{farmer?.district_name} District</span>
            <span>·</span>
            {farmer?.verification_status === 'verified' ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#14452F]">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Farmer
              </span>
            ) : (
              <span className="font-medium text-[#7A4E2D]">
                Status: {farmer?.verification_status === 'rejected' ? 'Verification Rejected' : 'Verification Pending'}
              </span>
            )}
            <span>·</span>
            <span>Pilot Plan: Free Listing</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 text-xs font-semibold text-[#17221B] border border-[#E3E7DF] hover:bg-[#F2F4EF] rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
          <div className="text-xs text-[#55635A]">Net Completed Earnings</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#14452F] mt-1">
            ₹{earnings.net_completed.toFixed(0)}
          </div>
        </div>
        <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
          <div className="text-xs text-[#55635A]">Gross Sales Volume</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#17221B] mt-1">
            ₹{earnings.gross_active.toFixed(0)}
          </div>
        </div>
        <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
          <div className="text-xs text-[#55635A]">Active Orders</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#7A4E2D] mt-1">
            {earnings.active_count}
          </div>
        </div>
        <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
          <div className="text-xs text-[#55635A]">Completed Orders</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#17221B] mt-1">
            {earnings.completed_count}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-[#EEF4EE] border border-[#2D7A47]/30 rounded-lg text-xs font-medium text-[#14452F]">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2F4EF] rounded-lg w-fit">
        {[
          { id: 'orders', label: `Customer Orders (${orders.length})`, icon: ShoppingBag },
          { id: 'products', label: `My Products (${products.length})`, icon: Package },
          { id: 'profile', label: 'Farm Profile & Photos', icon: UserCheck },
          { id: 'verification', label: 'Verification', icon: ShieldCheck },
          { id: 'messages', label: `Messages (${messages.length})`, icon: MessageSquare },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === item.id ? 'bg-white text-[#14452F] shadow-sm' : 'text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {loading ? (
            <p className="text-sm text-[#55635A]">Loading orders...</p>
          ) : orders.length === 0 ? (
            <div className="p-10 text-center bg-white border border-[#E3E7DF] rounded-xl text-sm text-[#55635A]">
              No customer orders received yet. Ensure your products are in stock.
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#E3E7DF]">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#55635A]">
                      <span className="font-mono font-semibold text-[#17221B]">{ord.order_code}</span>
                      <span>·</span>
                      <span className="capitalize font-medium">{ord.fulfillment_type}</span>
                      <span>·</span>
                      <span>{new Date(ord.created_at).toLocaleString()}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#17221B] mt-0.5">
                      Customer: {ord.customer_name} ({ord.customer_phone})
                    </h3>
                    <p className="text-xs text-[#55635A]">{ord.delivery_address}</p>
                    {ord.notes && <p className="text-xs text-[#7A4E2D] mt-1">Note: {ord.notes}</p>}
                  </div>

                  <div className="text-right">
                    <div className="font-mono tabular-nums text-lg font-bold text-[#14452F]">
                      ₹{ord.subtotal_amount.toFixed(0)}
                    </div>
                    <div className="text-xs font-semibold text-[#17221B]">
                      {copy.orderStatuses[ord.status]}
                    </div>
                    <div className="text-[11px] font-mono text-[#55635A]">
                      {ord.payment_method.replace(/_/g, ' ')} · {ord.payment_status.replace(/_/g, ' ')}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  {ord.items.map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span>
                        {it.product_name} × {it.quantity} {it.unit}
                      </span>
                      <span className="font-mono tabular-nums">₹{it.line_total.toFixed(0)}</span>
                    </div>
                  ))}
                </div>

                {!['completed', 'rejected', 'cancelled'].includes(ord.status) && (
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E3E7DF]">
                    {ord.status === 'placed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'accepted')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                        >
                          Accept Order
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'rejected')}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          Reject & Restore Stock
                        </button>
                      </>
                    )}
                    {ord.status === 'accepted' && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'harvesting')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2D7A47] rounded-md cursor-pointer"
                      >
                        Mark Harvesting Fresh
                      </button>
                    )}
                    {(ord.status === 'accepted' || ord.status === 'harvesting') && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'ready')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                      >
                        Mark Ready for {ord.fulfillment_type === 'pickup' ? 'Pickup' : 'Dispatch'}
                      </button>
                    )}
                    {ord.status === 'ready' && ord.fulfillment_type === 'delivery' && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'out_for_delivery')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                      >
                        Out for Delivery
                      </button>
                    )}
                    {(ord.status === 'ready' || ord.status === 'out_for_delivery') && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'completed')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* PRODUCTS TAB */}
      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Product Form */}
          <form
            onSubmit={handleAddProduct}
            className="lg:col-span-5 bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#17221B]">Add Harvest Product</h2>
              <button
                type="button"
                onClick={handleVoiceDraftBeta}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-[#14452F] bg-[#EEF4EE] hover:bg-[#E1EDE1] rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" /> Voice Draft (Beta)
              </button>
            </div>
            {voiceFeedback && (
              <p className="text-[11px] text-[#7A4E2D] bg-[#FAFBF8] p-2 border border-[#E3E7DF] rounded">
                {voiceFeedback}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Product Name (EN)</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g., Desi Tomatoes"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Telugu Name (Optional)</label>
                <input
                  type="text"
                  value={prodNameTe}
                  onChange={(e) => setProdNameTe(e.target.value)}
                  placeholder="నాటు టమోటాలు"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Category</label>
                <select
                  value={prodCatId}
                  onChange={(e) => setProdCatId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Harvest Date</label>
                <input
                  type="date"
                  required
                  value={prodHarvestDate}
                  onChange={(e) => setProdHarvestDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="40"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Unit</label>
                <select
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value as typeof prodUnit)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
                >
                  {['kg', '500g', 'bundle', 'dozen', 'litre', 'quintal', 'box'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Stock Qty</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="50"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Description</label>
              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Soil notes, freshness, harvest window..."
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#17221B]">Product Image (Upload or Select)</label>
              <div className="flex items-center gap-3">
                <SafeImage src={prodImageUrl} alt="Preview" className="w-16 h-12 rounded object-cover border border-[#E3E7DF]" />
                <label className="px-3 py-2 text-xs font-semibold border border-[#E3E7DF] rounded-lg hover:bg-[#F2F4EF] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImg ? 'Uploading...' : 'Upload JPG/PNG'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleProductFileUpload} />
                </label>
              </div>
              <select
                value={prodImageUrl}
                onChange={(e) => setProdImageUrl(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E3E7DF] rounded-lg bg-white"
              >
                <option value="/src/assets/images/product_country_tomatoes_1794579218767.jpg">Tomatoes Photo</option>
                <option value="/src/assets/images/product_green_okra_1794579220044.jpg">Vegetables / Okra & Chillies</option>
                <option value="/src/assets/images/product_sona_rice_1794579220136.jpg">Rice / Paddy Grains</option>
                <option value="/src/assets/images/product_golden_mangoes_1794579222886.jpg">Orchard Mangoes</option>
                <option value="/src/assets/images/product_organic_pulses_1794579221615.jpg">Organic Pulses & Dal</option>
                <option value="/src/assets/images/product_farm_ghee_1794579221205.jpg">Farm Ghee & Dairy</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-[#17221B] cursor-pointer">
              <input
                type="checkbox"
                checked={prodOrganic}
                onChange={(e) => setProdOrganic(e.target.checked)}
              />
              Natural / Low-residue chemical-free farming
            </label>

            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Publish Product Listing
            </button>
          </form>

          {/* Existing Inventory */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#17221B]">Your Live Farm Inventory</h2>
            {products.length === 0 ? (
              <div className="p-8 bg-white border border-[#E3E7DF] rounded-xl text-sm text-[#55635A]">
                No products added yet. Use the form on the left to list your first crop.
              </div>
            ) : (
              products.map((p) => {
                const draft = editDrafts[p.id] || { price: String(p.price_per_unit), stock: String(p.stock_quantity) };
                return (
                  <div key={p.id} className="bg-white border border-[#E3E7DF] rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                    <SafeImage src={p.image_url} alt={p.name} className="w-20 h-16 rounded-lg object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#55635A]">
                        {p.category_name} · Harvested {p.harvest_date}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#17221B] truncate">{p.name}</h3>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <label className="text-[11px] text-[#55635A]">
                          ₹/unit:
                          <input
                            type="number"
                            value={draft.price}
                            onChange={(e) =>
                              setEditDrafts({
                                ...editDrafts,
                                [p.id]: { ...draft, price: e.target.value },
                              })
                            }
                            className="ml-1 w-20 px-2 py-1 text-xs font-mono border border-[#E3E7DF] rounded"
                          />
                        </label>
                        <label className="text-[11px] text-[#55635A]">
                          Stock ({p.unit}):
                          <input
                            type="number"
                            value={draft.stock}
                            onChange={(e) =>
                              setEditDrafts({
                                ...editDrafts,
                                [p.id]: { ...draft, stock: e.target.value },
                              })
                            }
                            className="ml-1 w-20 px-2 py-1 text-xs font-mono border border-[#E3E7DF] rounded"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSaveProductInline(p.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#14452F] rounded cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(p)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                          p.is_available
                            ? 'border-[#2D7A47] text-[#14452F] bg-[#EEF4EE]'
                            : 'border-[#E3E7DF] text-[#55635A]'
                        }`}
                      >
                        {p.is_available ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        aria-label="Remove product"
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* FARM PROFILE TAB */}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="max-w-2xl bg-white border border-[#E3E7DF] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#17221B]">Farm Identity & Photos</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Farm Name</label>
              <input
                type="text"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">UPI ID (For Direct Settlements)</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="farmer@upi"
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">District</label>
              <select
                value={districtId}
                onChange={(e) => {
                  setDistrictId(Number(e.target.value));
                  setLocationId('');
                }}
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
              >
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Village / Mandal (Updates Map Coordinates)</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
              >
                <option value="">Select Village</option>
                {districtLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.village_name} ({loc.pincode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17221B] mb-1">Farm Survey / Street Address</label>
            <input
              type="text"
              value={villageAddress}
              onChange={(e) => setVillageAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17221B] mb-1">About Your Farm</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#17221B]">Farmer Profile Photo</div>
              <div className="flex items-center gap-3">
                <SafeImage src={profilePhoto} alt="Farmer portrait" className="w-14 h-14 rounded-lg object-cover border border-[#E3E7DF]" />
                <label className="px-3 py-1.5 text-xs font-semibold border border-[#E3E7DF] rounded-lg cursor-pointer hover:bg-[#F2F4EF]">
                  Upload Photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleProfilePhotoUpload(e, 'profile')} />
                </label>
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#17221B]">Farm Field Photo</div>
              <div className="flex items-center gap-3">
                <SafeImage src={farmPhoto} alt="Farm field" className="w-20 h-14 rounded-lg object-cover border border-[#E3E7DF]" />
                <label className="px-3 py-1.5 text-xs font-semibold border border-[#E3E7DF] rounded-lg cursor-pointer hover:bg-[#F2F4EF]">
                  Upload Photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleProfilePhotoUpload(e, 'farm')} />
                </label>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg cursor-pointer"
          >
            Save Farm Profile
          </button>
        </form>
      )}

      {/* VERIFICATION TAB */}
      {tab === 'verification' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSubmitVerification} className="bg-white border border-[#E3E7DF] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#17221B]">Farmer Verification Request</h2>
            <p className="text-xs text-[#55635A]">
              Farmora never displays unverified badges. Submit a masked Pattadar Passbook, Rythu Bharosa ID, or FPO certificate for District Admin review.
            </p>

            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
              >
                <option value="Pattadar Passbook">Pattadar Passbook</option>
                <option value="Rythu Bharosa ID">Rythu Bharosa ID</option>
                <option value="Aadhaar Last-4 & Land Lease">Aadhaar Last-4 & Land Lease</option>
                <option value="FPO Member Certificate">FPO Member Certificate</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Masked Reference Number</label>
              <input
                type="text"
                required
                value={docNumMasked}
                onChange={(e) => setDocNumMasked(e.target.value)}
                placeholder="e.g., PPB-XXXX-4821"
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Survey / Acreage Notes</label>
              <textarea
                rows={3}
                required
                value={farmProofNote}
                onChange={(e) => setFarmProofNote(e.target.value)}
                placeholder="Describe crop acreage and village survey number..."
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={farmer?.verification_status === 'verified'}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#14452F] disabled:opacity-40 rounded-lg cursor-pointer"
            >
              {farmer?.verification_status === 'verified' ? 'Already Verified' : 'Submit for Admin Review'}
            </button>
          </form>

          <div className="bg-white border border-[#E3E7DF] rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#17221B]">Verification History</h2>
            {verifications.length === 0 ? (
              <p className="text-xs text-[#55635A]">No verification requests submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {verifications.map((v) => (
                  <div key={v.id} className="p-3.5 bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg space-y-1 text-xs">
                    <div className="flex justify-between font-semibold text-[#17221B]">
                      <span>{v.document_type} ({v.document_number_masked})</span>
                      <span className="uppercase font-mono">{v.status}</span>
                    </div>
                    <p className="text-[#55635A]">{v.farm_proof_note}</p>
                    {v.admin_notes && <p className="text-[#14452F] font-medium">Admin: {v.admin_notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MESSAGES TAB */}
      {tab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleReplyMessage} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17221B]">Reply to Customer</h2>
            <select
              required
              value={replyPeerId || ''}
              onChange={(e) => setReplyPeerId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
            >
              <option value="">Select Customer</option>
              {Array.from(customerPeers.entries()).map(([uid, name]) => (
                <option key={uid} value={uid}>
                  {name}
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Confirm pickup time or harvest freshness..."
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Send Reply
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17221B]">Customer Messages</h2>
            {messages.length === 0 ? (
              <p className="text-sm text-[#55635A]">No customer messages yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-lg border text-sm ${
                      m.sender_user_id === user.id
                        ? 'bg-[#EEF4EE] border-[#2D7A47]/20 ml-8'
                        : 'bg-[#FAFBF8] border-[#E3E7DF] mr-8'
                    }`}
                  >
                    <div className="flex justify-between text-[11px] text-[#55635A] mb-1">
                      <span className="font-semibold text-[#17221B]">
                        {m.sender_user_id === user.id ? 'You' : m.sender_name} →{' '}
                        {m.receiver_user_id === user.id ? 'You' : m.receiver_name}
                      </span>
                      <span>{new Date(m.created_at).toLocaleString()}</span>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
