import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  LogOut,
  ShieldCheck,
  Users,
  Package,
  MapPin,
  BarChart3,
  AlertCircle,
  ShoppingBag,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, ComplaintRecord, District, VerificationRecord } from '../types';

interface AdminPortalProps {
  user: AuthUser;
  districts: District[];
  onBackToMarket: () => void;
  onLogout: () => void;
  onRefreshMeta: () => void;
}

interface AdminOverview {
  counts: {
    total_farmers: number;
    verified_farmers: number;
    pending_verifications: number;
    total_customers: number;
    active_products: number;
    total_orders: number;
    gross_gmv: number;
    realized_commission: number;
    open_complaints: number;
  };
  byDistrict: Array<{
    id: number;
    name: string;
    state: string;
    farmer_count: number;
    order_count: number;
    district_gmv: number;
  }>;
  byCategory: Array<{
    name: string;
    product_count: number;
    total_stock: number;
  }>;
}

export function AdminPortal({
  user,
  districts,
  onBackToMarket,
  onLogout,
  onRefreshMeta,
}: AdminPortalProps) {
  const [tab, setTab] = useState<'analytics' | 'verifications' | 'accounts' | 'catalog' | 'orders' | 'complaints'>('analytics');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [farmers, setFarmers] = useState<Array<Record<string, unknown>>>([]);
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [notice, setNotice] = useState('');

  // Admin review note
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});

  // New Category form
  const [catName, setCatName] = useState('');
  const [catNameTe, setCatNameTe] = useState('');

  // New District / Location forms
  const [distName, setDistName] = useState('');
  const [distNameTe, setDistNameTe] = useState('');
  const [distState, setDistState] = useState('Andhra Pradesh');
  const [distLat, setDistLat] = useState('');
  const [distLng, setDistLng] = useState('');

  const [locDistId, setLocDistId] = useState<number>(districts[0]?.id || 1);
  const [locVillage, setLocVillage] = useState('');
  const [locVillageTe, setLocVillageTe] = useState('');
  const [locMandal, setLocMandal] = useState('');
  const [locPin, setLocPin] = useState('');
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');

  // Complaint resolution draft
  const [compResolution, setCompResolution] = useState<Record<number, string>>({});

  async function loadAdminData() {
    const [ov, ver, fRes, cRes, pRes, oRes, cpRes] = await Promise.all([
      apiFetch<AdminOverview>('/api/admin/overview'),
      apiFetch<{ verifications: VerificationRecord[] }>('/api/admin/verifications'),
      apiFetch<{ farmers: Array<Record<string, unknown>> }>('/api/admin/farmers'),
      apiFetch<{ customers: Array<Record<string, unknown>> }>('/api/admin/customers'),
      apiFetch<{ products: Array<Record<string, unknown>> }>('/api/admin/products'),
      apiFetch<{ orders: Array<Record<string, unknown>> }>('/api/admin/orders'),
      apiFetch<{ complaints: ComplaintRecord[] }>('/api/admin/complaints'),
    ]);
    setOverview(ov);
    setVerifications(ver.verifications);
    setFarmers(fRes.farmers);
    setCustomers(cRes.customers);
    setProducts(pRes.products);
    setOrders(oRes.orders);
    setComplaints(cpRes.complaints);
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  async function handleReviewVerification(id: number, status: 'approved' | 'rejected') {
    await apiFetch(`/api/admin/verifications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, admin_notes: reviewNotes[id] || '' }),
    });
    setNotice(`Verification ${status}. Farmer status updated across marketplace.`);
    loadAdminData();
  }

  async function handleToggleSuspend(userId: number, currentSuspended: number) {
    await apiFetch(`/api/admin/users/${userId}/suspend`, {
      method: 'PATCH',
      body: JSON.stringify({ is_suspended: currentSuspended ? 0 : 1 }),
    });
    setNotice(currentSuspended ? 'Account reinstated.' : 'Account suspended.');
    loadAdminData();
  }

  async function handleToggleProduct(prodId: number, currentAvail: number) {
    await apiFetch(`/api/admin/products/${prodId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ is_available: currentAvail ? 0 : 1 }),
    });
    loadAdminData();
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: catName, name_te: catNameTe }),
    });
    setCatName('');
    setCatNameTe('');
    setNotice('Product category added.');
    onRefreshMeta();
    loadAdminData();
  }

  async function handleAddDistrict(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/districts', {
      method: 'POST',
      body: JSON.stringify({
        name: distName,
        name_te: distNameTe,
        state: distState,
        center_lat: Number(distLat),
        center_lng: Number(distLng),
      }),
    });
    setDistName('');
    setDistNameTe('');
    setDistLat('');
    setDistLng('');
    setNotice('New expansion district activated.');
    onRefreshMeta();
    loadAdminData();
  }

  async function handleAddLocation(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/locations', {
      method: 'POST',
      body: JSON.stringify({
        district_id: locDistId,
        village_name: locVillage,
        village_name_te: locVillageTe,
        mandal: locMandal,
        pincode: locPin,
        latitude: Number(locLat),
        longitude: Number(locLng),
      }),
    });
    setLocVillage('');
    setLocVillageTe('');
    setLocMandal('');
    setLocPin('');
    setLocLat('');
    setLocLng('');
    setNotice('Village coordinates added to district directory.');
    onRefreshMeta();
  }

  async function handleResolveComplaint(id: number, status: 'in_review' | 'resolved') {
    await apiFetch(`/api/admin/complaints/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, admin_resolution: compResolution[id] || '' }),
    });
    setNotice(`Complaint marked ${status}.`);
    loadAdminData();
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
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Public Marketplace
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
            Farmora Admin Operations · {user.full_name}
          </h1>
          <p className="text-xs text-[#55635A] mt-0.5">
            Protected administration portal · District governance, farmer verification & order audit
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

      {notice && (
        <div className="p-3 bg-[#EEF4EE] border border-[#2D7A47]/30 rounded-lg text-xs font-medium text-[#14452F]">
          {notice}
        </div>
      )}

      {/* KPI Cards */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
            <div className="text-xs text-[#55635A]">Farmers (Verified / Total)</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#14452F] mt-1">
              {overview.counts.verified_farmers} / {overview.counts.total_farmers}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
            <div className="text-xs text-[#55635A]">Registered Customers</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#17221B] mt-1">
              {overview.counts.total_customers}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
            <div className="text-xs text-[#55635A]">Marketplace GMV</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#17221B] mt-1">
              ₹{overview.counts.gross_gmv.toFixed(0)}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E3E7DF] rounded-xl">
            <div className="text-xs text-[#55635A]">Pending Verifications / Complaints</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#7A4E2D] mt-1">
              {overview.counts.pending_verifications} / {overview.counts.open_complaints}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2F4EF] rounded-lg w-fit">
        {[
          { id: 'analytics', label: 'Analytics & Districts', icon: BarChart3 },
          { id: 'verifications', label: `Verifications (${overview?.counts.pending_verifications ?? 0})`, icon: ShieldCheck },
          { id: 'accounts', label: 'Farmers & Customers', icon: Users },
          { id: 'catalog', label: 'Products & Categories', icon: Package },
          { id: 'orders', label: `Orders & Ledger (${orders.length})`, icon: ShoppingBag },
          { id: 'complaints', label: `Complaints (${overview?.counts.open_complaints ?? 0})`, icon: AlertCircle },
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

      {/* ANALYTICS & DISTRICTS */}
      {tab === 'analytics' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#17221B]">District Sales Performance</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                      <th className="py-2">District</th>
                      <th className="py-2 text-right">Farmers</th>
                      <th className="py-2 text-right">Orders</th>
                      <th className="py-2 text-right">GMV (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E7DF]">
                    {overview.byDistrict.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 font-medium text-[#17221B]">{d.name}, {d.state}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{d.farmer_count}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{d.order_count}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold">₹{d.district_gmv.toFixed(0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#17221B]">Category Inventory</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                      <th className="py-2">Category</th>
                      <th className="py-2 text-right">Active Listings</th>
                      <th className="py-2 text-right">Total Stock Units</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E7DF]">
                    {overview.byCategory.map((c) => (
                      <tr key={c.name}>
                        <td className="py-2.5 font-medium text-[#17221B]">{c.name}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{c.product_count}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{c.total_stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleAddDistrict} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#17221B] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#14452F]" /> Expand to New District
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={distName}
                  onChange={(e) => setDistName(e.target.value)}
                  placeholder="District Name (e.g., Prakasam)"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
                <input
                  type="text"
                  value={distNameTe}
                  onChange={(e) => setDistNameTe(e.target.value)}
                  placeholder="Telugu Name (ప్రకాశం)"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={distState}
                  onChange={(e) => setDistState(e.target.value)}
                  placeholder="State"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={distLat}
                  onChange={(e) => setDistLat(e.target.value)}
                  placeholder="Center Lat (15.50)"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg font-mono"
                />
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={distLng}
                  onChange={(e) => setDistLng(e.target.value)}
                  placeholder="Center Lng (80.04)"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
              >
                Add Expansion District
              </button>
            </form>

            <form onSubmit={handleAddLocation} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#17221B]">Add Village / Mandal Coordinates</h3>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={locDistId}
                  onChange={(e) => setLocDistId(Number(e.target.value))}
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg bg-white"
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={locVillage}
                  onChange={(e) => setLocVillage(e.target.value)}
                  placeholder="Village Name"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  value={locVillageTe}
                  onChange={(e) => setLocVillageTe(e.target.value)}
                  placeholder="Telugu Village"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={locMandal}
                  onChange={(e) => setLocMandal(e.target.value)}
                  placeholder="Mandal"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={locPin}
                  onChange={(e) => setLocPin(e.target.value)}
                  placeholder="Pincode"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={locLat}
                  onChange={(e) => setLocLat(e.target.value)}
                  placeholder="Latitude"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg font-mono"
                />
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={locLng}
                  onChange={(e) => setLocLng(e.target.value)}
                  placeholder="Longitude"
                  className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
              >
                Add Village Location
              </button>
            </form>
          </div>
        </div>
      )}

      {/* VERIFICATIONS */}
      {tab === 'verifications' && (
        <div className="space-y-4">
          {verifications.map((v) => (
            <div key={v.id} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[#55635A]">
                    {v.district_name} · Submitted {new Date(v.submitted_at).toLocaleDateString()}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#17221B]">
                    {v.farm_name} ({v.farmer_name})
                  </h3>
                  <p className="text-xs text-[#55635A] mt-0.5">
                    {v.document_type}: <span className="font-mono font-semibold text-[#17221B]">{v.document_number_masked}</span> · Phone: {v.farmer_phone}
                  </p>
                  <p className="text-sm text-[#17221B] mt-2">{v.farm_proof_note}</p>
                </div>
                <span className="font-mono text-xs font-semibold uppercase text-[#14452F]">{v.status}</span>
              </div>

              {v.status === 'pending' && (
                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#E3E7DF]">
                  <input
                    type="text"
                    value={reviewNotes[v.id] || ''}
                    onChange={(e) => setReviewNotes({ ...reviewNotes, [v.id]: e.target.value })}
                    placeholder="Admin verification note (e.g., Field officer confirmed)"
                    className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-[#E3E7DF] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleReviewVerification(v.id, 'approved')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                  >
                    Approve & Grant Verified Status
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewVerification(v.id, 'rejected')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-md cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ACCOUNTS */}
      {tab === 'accounts' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3 overflow-x-auto">
            <h2 className="font-display text-base font-bold text-[#17221B]">Farmer Accounts ({farmers.length})</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                  <th className="py-2">Farm & Farmer</th>
                  <th className="py-2">District</th>
                  <th className="py-2">Verification</th>
                  <th className="py-2 text-right">Products / Orders</th>
                  <th className="py-2 text-right">Account Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7DF]">
                {farmers.map((f) => (
                  <tr key={String(f.id)}>
                    <td className="py-2.5">
                      <div className="font-semibold text-[#17221B]">{String(f.farm_name)}</div>
                      <div className="text-[#55635A]">{String(f.full_name)} · {String(f.email)}</div>
                    </td>
                    <td className="py-2.5">{String(f.district_name)}</td>
                    <td className="py-2.5 font-mono uppercase">{String(f.verification_status)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {String(f.product_count)} / {String(f.order_count)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(Number(f.user_id), Number(f.is_suspended))}
                        className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                          f.is_suspended
                            ? 'border-[#14452F] text-[#14452F]'
                            : 'border-red-200 text-red-700 hover:bg-red-50'
                        }`}
                      >
                        {f.is_suspended ? 'Reinstate' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3 overflow-x-auto">
            <h2 className="font-display text-base font-bold text-[#17221B]">Customer Accounts ({customers.length})</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                  <th className="py-2">Customer</th>
                  <th className="py-2">District</th>
                  <th className="py-2 text-right">Orders</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7DF]">
                {customers.map((c) => (
                  <tr key={String(c.id)}>
                    <td className="py-2.5">
                      <div className="font-semibold text-[#17221B]">{String(c.full_name)}</div>
                      <div className="text-[#55635A]">{String(c.email)} · {String(c.phone)}</div>
                    </td>
                    <td className="py-2.5">{String(c.district_name || 'Unset')}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{String(c.order_count)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(Number(c.user_id), Number(c.is_suspended))}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-red-200 text-red-700 cursor-pointer"
                      >
                        {c.is_suspended ? 'Reinstate' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CATALOG & CATEGORIES */}
      {tab === 'catalog' && (
        <div className="space-y-6">
          <form onSubmit={handleAddCategory} className="bg-white border border-[#E3E7DF] rounded-xl p-5 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">New Category (English)</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g., Cold-Pressed Oils"
                className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17221B] mb-1">Category (Telugu)</label>
              <input
                type="text"
                value={catNameTe}
                onChange={(e) => setCatNameTe(e.target.value)}
                placeholder="గానుగ నూనెలు"
                className="px-3 py-2 text-xs border border-[#E3E7DF] rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
            >
              Add Category
            </button>
          </form>

          <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 overflow-x-auto">
            <h2 className="font-display text-base font-bold text-[#17221B] mb-3">All Listed Products ({products.length})</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                  <th className="py-2">Product</th>
                  <th className="py-2">Farm / District</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Stock</th>
                  <th className="py-2 text-right">Visibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7DF]">
                {products.map((p) => (
                  <tr key={String(p.id)}>
                    <td className="py-2.5 font-semibold text-[#17221B]">
                      {String(p.name)} <span className="font-normal text-[#55635A]">({String(p.category_name)})</span>
                    </td>
                    <td className="py-2.5 text-[#55635A]">
                      {String(p.farm_name)} · {String(p.district_name)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      ₹{String(p.price_per_unit)}/{String(p.unit)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{String(p.stock_quantity)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleProduct(Number(p.id), Number(p.is_available))}
                        className="px-2.5 py-1 text-xs font-semibold border border-[#E3E7DF] rounded cursor-pointer"
                      >
                        {p.is_available ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORDERS & LEDGER */}
      {tab === 'orders' && (
        <div className="bg-white border border-[#E3E7DF] rounded-xl p-5 overflow-x-auto">
          <h2 className="font-display text-base font-bold text-[#17221B] mb-3">
            Orders & Demo Transactions ({orders.length})
          </h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E3E7DF] text-left text-[#55635A]">
                <th className="py-2">Order Code</th>
                <th className="py-2">Customer → Farm</th>
                <th className="py-2">Fulfillment</th>
                <th className="py-2">Payment (Demo)</th>
                <th className="py-2 text-right">Total</th>
                <th className="py-2 text-right">Commission (2%)</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E7DF]">
              {orders.map((o) => (
                <tr key={String(o.id)}>
                  <td className="py-2.5 font-mono font-semibold text-[#17221B]">{String(o.order_code)}</td>
                  <td className="py-2.5">
                    {String(o.customer_name)} → {String(o.farm_name)}
                  </td>
                  <td className="py-2.5 capitalize">{String(o.fulfillment_type)}</td>
                  <td className="py-2.5 font-mono">
                    {String(o.payment_method)} ({String(o.payment_status)})
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                    ₹{Number(o.total_amount).toFixed(0)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#55635A]">
                    ₹{Number(o.platform_commission).toFixed(2)}
                  </td>
                  <td className="py-2.5 text-right font-mono uppercase">{String(o.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* COMPLAINTS */}
      {tab === 'complaints' && (
        <div className="space-y-4">
          {complaints.map((cp) => (
            <div key={cp.id} className="bg-white border border-[#E3E7DF] rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-[#55635A]">
                    {cp.user_name} ({cp.user_role}) · {cp.user_email}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#17221B]">{cp.subject}</h3>
                  <p className="text-sm text-[#55635A] mt-1">{cp.description}</p>
                </div>
                <span className="font-mono text-xs font-semibold uppercase text-[#7A4E2D]">{cp.status}</span>
              </div>
              {cp.status !== 'resolved' ? (
                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E3E7DF]">
                  <input
                    type="text"
                    value={compResolution[cp.id] || ''}
                    onChange={(e) => setCompResolution({ ...compResolution, [cp.id]: e.target.value })}
                    placeholder="Resolution note..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-[#E3E7DF] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleResolveComplaint(cp.id, 'in_review')}
                    className="px-3 py-1.5 text-xs font-semibold border border-[#E3E7DF] rounded-md cursor-pointer"
                  >
                    Mark In Review
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveComplaint(cp.id, 'resolved')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] rounded-md cursor-pointer"
                  >
                    Resolve Ticket
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#14452F] font-medium">Resolution: {cp.admin_resolution}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
