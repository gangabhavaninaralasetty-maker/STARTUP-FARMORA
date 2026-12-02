import { useEffect, useState, type FormEvent } from 'react';
import {
  LogOut,
  Package,
  MapPin,
  MessageSquare,
  Bell,
  AlertCircle,
  Star,
  Send,
  ArrowLeft,
} from 'lucide-react';
import { apiFetch } from '../api';
import { t } from '../i18n';
import type {
  AuthUser,
  CustomerProfile,
  District,
  Language,
  LocationItem,
  MessageRecord,
  NotificationRecord,
  OrderRecord,
} from '../types';

interface CustomerPortalProps {
  lang: Language;
  user: AuthUser;
  customerProfile: CustomerProfile | null;
  districts: District[];
  locations: LocationItem[];
  onBackToMarket: () => void;
  onLogout: () => void;
  onProfileUpdated: (c: CustomerProfile) => void;
}

export function CustomerPortal({
  lang,
  user,
  customerProfile,
  districts,
  locations,
  onBackToMarket,
  onLogout,
  onProfileUpdated,
}: CustomerPortalProps) {
  const copy = t(lang);
  const [tab, setTab] = useState<'orders' | 'messages' | 'location' | 'support'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');

  // Location edit form
  const [districtId, setDistrictId] = useState<number>(customerProfile?.district_id || districts[0]?.id || 1);
  const [locationId, setLocationId] = useState<string>(customerProfile?.location_id ? String(customerProfile.location_id) : '');
  const [deliveryAddress, setDeliveryAddress] = useState(customerProfile?.delivery_address || '');
  const [pincode, setPincode] = useState(customerProfile?.pincode || '');

  // Review state
  const [reviewOrderId, setReviewOrderId] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Reply message state
  const [replyTargetUserId, setReplyTargetUserId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');

  // Complaint state
  const [compSubject, setCompSubject] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compOrderId, setCompOrderId] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const [ordRes, msgRes, notifRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>('/api/customer/orders'),
        apiFetch<{ messages: MessageRecord[] }>('/api/messages'),
        apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications'),
      ]);
      setOrders(ordRes.orders);
      setMessages(msgRes.messages);
      setNotifications(notifRes.notifications);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSaveLocation(e: FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    const res = await apiFetch<{ customer: CustomerProfile }>('/api/customer/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        district_id: districtId,
        location_id: locationId ? Number(locationId) : null,
        delivery_address: deliveryAddress,
        pincode,
      }),
    });
    onProfileUpdated(res.customer);
    setStatusMsg('Delivery district & address saved.');
  }

  async function handleCancelOrder(orderId: number) {
    await apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
    setStatusMsg('Order cancelled and farm inventory restored.');
    loadAll();
  }

  async function handleConfirmDemoPayment(orderId: number) {
    await apiFetch(`/api/orders/${orderId}/confirm-demo-payment`, { method: 'POST' });
    setStatusMsg('Simulated Demo UPI payment marked confirmed.');
    loadAll();
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewOrderId) return;
    await apiFetch(`/api/orders/${reviewOrderId}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
    setReviewOrderId(null);
    setComment('');
    setStatusMsg('Thank you! Your review has been published to the farmer profile.');
    loadAll();
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!replyTargetUserId || !replyText.trim()) return;
    await apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ receiver_user_id: replyTargetUserId, body: replyText.trim() }),
    });
    setReplyText('');
    loadAll();
  }

  async function handleFileComplaint(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/complaints', {
      method: 'POST',
      body: JSON.stringify({
        order_id: compOrderId ? Number(compOrderId) : null,
        subject: compSubject,
        description: compDesc,
      }),
    });
    setCompSubject('');
    setCompDesc('');
    setCompOrderId('');
    setStatusMsg('Support ticket submitted to Farmora District Operations.');
  }

  const districtLocations = locations.filter((l) => l.district_id === Number(districtId));

  // Build unique farmer contacts from messages & orders
  const messagePeers = new Map<number, string>();
  for (const m of messages) {
    const peerId = m.sender_user_id === user.id ? m.receiver_user_id : m.sender_user_id;
    const peerName = m.sender_user_id === user.id ? m.receiver_name : m.sender_name;
    messagePeers.set(peerId, peerName);
  }
  for (const o of orders) {
    if (o.farmer_user_id && o.farm_name) {
      messagePeers.set(o.farmer_user_id, `${o.farm_name} (${o.farmer_name})`);
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E3E7DF]">
        <div>
          <button
            type="button"
            onClick={onBackToMarket}
            className="text-xs font-semibold text-[#14452F] inline-flex items-center gap-1 hover:underline mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Marketplace
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
            Customer Portal · {user.full_name}
          </h1>
          <p className="text-xs text-[#55635A] mt-0.5">
            {customerProfile?.district_name || 'Bapatla'} District · {user.email}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 text-xs font-semibold text-[#17221B] border border-[#E3E7DF] hover:bg-[#F2F4EF] rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-[#EEF4EE] border border-[#2D7A47]/30 rounded-lg text-xs font-medium text-[#14452F]">
          {statusMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2F4EF] rounded-lg w-fit">
        {[
          { id: 'orders', label: `My Orders (${orders.length})`, icon: Package },
          { id: 'messages', label: `Farmer Messages (${messages.length})`, icon: MessageSquare },
          { id: 'location', label: 'Location & Address', icon: MapPin },
          { id: 'support', label: 'Notifications & Support', icon: Bell },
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

      {/* Tab Content */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {loading ? (
            <p className="text-sm text-[#55635A]">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="p-10 text-center bg-white border border-[#E3E7DF] rounded-xl space-y-3">
              <p className="text-base font-semibold text-[#17221B]">No orders placed yet</p>
              <button
                type="button"
                onClick={onBackToMarket}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
              >
                Explore Fresh Produce
              </button>
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#E3E7DF]">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#55635A]">
                      <span className="font-mono font-semibold text-[#17221B]">{ord.order_code}</span>
                      <span>·</span>
                      <span>{new Date(ord.created_at).toLocaleDateString()}</span>
                      <span>·</span>
                      <span className="capitalize">{ord.fulfillment_type}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#17221B] mt-0.5">
                      {ord.farm_name}
                    </h3>
                    <p className="text-xs text-[#55635A]">{ord.delivery_address}</p>
                  </div>

                  <div className="text-right space-y-1">
                    <div className="font-mono tabular-nums text-lg font-bold text-[#14452F]">
                      ₹{ord.total_amount.toFixed(0)}
                    </div>
                    <div className="text-xs font-semibold text-[#17221B]">
                      Status: {copy.orderStatuses[ord.status]}
                    </div>
                    <div className="text-[11px] font-mono text-[#55635A]">
                      Payment: {ord.payment_method.replace(/_/g, ' ')} ({ord.payment_status.replace(/_/g, ' ')})
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-1.5 text-sm">
                  {ord.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-xs">
                      <span className="text-[#17221B]">
                        {it.product_name} × {it.quantity} {it.unit}
                      </span>
                      <span className="font-mono tabular-nums text-[#55635A]">₹{it.line_total.toFixed(0)}</span>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E3E7DF]">
                  {ord.status === 'placed' && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(ord.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  )}
                  {ord.payment_status === 'unpaid' && !['cancelled', 'rejected'].includes(ord.status) && (
                    <button
                      type="button"
                      onClick={() => handleConfirmDemoPayment(ord.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#14452F] border border-[#14452F] hover:bg-[#EEF4EE] rounded-md cursor-pointer"
                    >
                      Confirm Demo UPI Payment
                    </button>
                  )}
                  {ord.status === 'completed' && !ord.review_id && (
                    <button
                      type="button"
                      onClick={() => setReviewOrderId(ord.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-md inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" /> Rate & Review Farm
                    </button>
                  )}
                  {ord.review_id && (
                    <span className="text-xs text-[#2D7A47] font-medium">
                      Reviewed: {ord.review_rating}/5 ★ — “{ord.review_comment}”
                    </span>
                  )}
                </div>

                {reviewOrderId === ord.id && (
                  <form onSubmit={handleSubmitReview} className="p-4 bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg space-y-3">
                    <div className="flex items-center gap-3 text-xs">
                      <label className="font-semibold">Rating (1–5):</label>
                      <select
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                        className="px-2 py-1 border border-[#E3E7DF] rounded bg-white"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Stars
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="How fresh was the produce?"
                      className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                      >
                        Publish Review
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewOrderId(null)}
                        className="px-3 py-1.5 text-xs text-[#55635A] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17221B]">Send Message to Farmer</h2>
            <form onSubmit={handleSendReply} className="space-y-3">
              <select
                required
                value={replyTargetUserId || ''}
                onChange={(e) => setReplyTargetUserId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
              >
                <option value="">Select Farmer</option>
                {Array.from(messagePeers.entries()).map(([uid, name]) => (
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
                placeholder="Write a message about delivery timing or fresh harvest..."
                className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Send Message
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17221B]">Message History</h2>
            {messages.length === 0 ? (
              <p className="text-sm text-[#55635A]">No messages yet. Open any farmer profile to start a conversation.</p>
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
                    <p className="text-[#17221B]">{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'location' && (
        <form
          onSubmit={handleSaveLocation}
          className="max-w-xl bg-white border border-[#E3E7DF] rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#17221B]">District & Delivery Address</h2>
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
              <label className="block text-xs font-medium text-[#17221B] mb-1">Village / Mandal</label>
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
            <label className="block text-xs font-medium text-[#17221B] mb-1">Full Street Address</label>
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#17221B] mb-1">Pincode</label>
            <input
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg cursor-pointer"
          >
            Save Location Settings
          </button>
        </form>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17221B]">Recent Notifications</h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#55635A]">No notifications right now.</p>
            ) : (
              <div className="divide-y divide-[#E3E7DF]">
                {notifications.map((n) => (
                  <div key={n.id} className="py-3 space-y-1">
                    <div className="text-sm font-semibold text-[#17221B]">
                      {lang === 'te' && n.title_te ? n.title_te : n.title}
                    </div>
                    <p className="text-xs text-[#55635A]">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleFileComplaint}
            className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-[#17221B] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#7A4E2D]" />
              Report an Issue / Complaint
            </h2>
            <select
              value={compOrderId}
              onChange={(e) => setCompOrderId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white"
            >
              <option value="">General Platform Feedback</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  Order {o.order_code} — {o.farm_name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={compSubject}
              onChange={(e) => setCompSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
            <textarea
              rows={3}
              required
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              placeholder="Describe the issue for Bapatla District Operations..."
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
            >
              Submit Complaint
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
