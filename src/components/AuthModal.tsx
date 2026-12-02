import { useEffect, useState, type FormEvent } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, CustomerProfile, District, FarmerProfile, LocationItem } from '../types';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register_customer' | 'register_farmer';
  districts: District[];
  locations: LocationItem[];
  onClose: () => void;
  onSuccess: (payload: {
    user: AuthUser;
    farmer?: FarmerProfile;
    customer?: CustomerProfile;
  }) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Customer (Bapatla)', email: 'ananya@farmora.in', role: 'Customer' },
  { label: 'Verified Farmer (Karlapalem)', email: 'ravi@farmora.in', role: 'Farmer' },
  { label: 'Verified Farmer (Vetapalem)', email: 'lakshmi@farmora.in', role: 'Farmer' },
  { label: 'Pending Farmer (Nizampatnam)', email: 'suresh@farmora.in', role: 'Farmer' },
  { label: 'District Admin', email: 'admin@farmora.in', role: 'Admin' },
];

export function AuthModal({
  open,
  initialMode,
  districts,
  locations,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register_customer' | 'register_farmer'>(initialMode);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [districtId, setDistrictId] = useState<number>(districts[0]?.id || 1);
  const [locationId, setLocationId] = useState<string>('');
  const [farmName, setFarmName] = useState('');
  const [villageAddress, setVillageAddress] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const districtLocations = locations.filter((l) => l.district_id === Number(districtId));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ user: AuthUser; farmer?: FarmerProfile; customer?: CustomerProfile }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          }
        );
        onSuccess(res);
        onClose();
      } else {
        const role = mode === 'register_farmer' ? 'farmer' : 'customer';
        const res = await apiFetch<{ user: AuthUser; farmer?: FarmerProfile; customer?: CustomerProfile }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({
              role,
              full_name: fullName,
              email,
              phone,
              password,
              district_id: districtId,
              location_id: locationId ? Number(locationId) : null,
              farm_name: farmName,
              village_address: villageAddress,
              delivery_address: deliveryAddress,
              pincode,
              bio,
            }),
          }
        );
        onSuccess(res);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function quickDemoSignIn(demoEmail: string) {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: AuthUser; farmer?: FarmerProfile; customer?: CustomerProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: demoEmail, password: 'Farmora@123' }),
        }
      );
      onSuccess(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E3E7DF] rounded-xl w-full max-w-lg shadow-xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-[#E3E7DF] flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#17221B]">
              {mode === 'login'
                ? 'Sign In to Farmora'
                : mode === 'register_farmer'
                  ? 'Register Farmer Account'
                  : 'Create Customer Account'}
            </h2>
            <p className="text-xs text-[#55635A] mt-0.5">
              Separate farmer and customer accounts · Free pilot onboarding
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#55635A] hover:text-[#17221B] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role / Mode Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F4EF] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#14452F] shadow-sm' : 'text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register_customer');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register_customer'
                  ? 'bg-white text-[#14452F] shadow-sm'
                  : 'text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              New Customer
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register_farmer');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register_farmer'
                  ? 'bg-white text-[#14452F] shadow-sm'
                  : 'text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              New Farmer
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-medium">
              {error}
            </div>
          )}

          {mode !== 'login' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Srinivas Rao"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#17221B] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17221B] mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 pr-10 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-2.5 text-[#55635A] hover:text-[#17221B] cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode !== 'login' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">District</label>
                <select
                  value={districtId}
                  onChange={(e) => {
                    setDistrictId(Number(e.target.value));
                    setLocationId('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white focus:outline-none focus:border-[#14452F]"
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.state})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Village / Mandal</label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg bg-white focus:outline-none focus:border-[#14452F]"
                >
                  <option value="">District Center</option>
                  {districtLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.village_name} ({loc.pincode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === 'register_farmer' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#17221B] mb-1">Farm Name</label>
                  <input
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder="e.g., Krishna Canal Farms"
                    className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17221B] mb-1">Farm Address / Survey</label>
                  <input
                    type="text"
                    required
                    value={villageAddress}
                    onChange={(e) => setVillageAddress(e.target.value)}
                    placeholder="Plot / Street, Village"
                    className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">About Your Crops</label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Vegetables, paddy, natural farming methods..."
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
            </>
          )}

          {mode === 'register_customer' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#17221B] mb-1">Delivery Address</label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House No, Street, Town"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Pincode</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="522101"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register_farmer'
                  ? 'Create Farmer Account'
                  : 'Create Customer Account'}
          </button>

          {mode === 'login' && (
            <div className="pt-4 border-t border-[#E3E7DF]">
              <p className="text-xs font-semibold text-[#55635A] mb-2">
                MVP Pilot Test Accounts (One-click sign-in):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => quickDemoSignIn(acc.email)}
                    className="text-left px-3 py-2 text-xs border border-[#E3E7DF] hover:border-[#14452F] hover:bg-[#FAFBF8] rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="font-semibold text-[#17221B]">{acc.label}</div>
                    <div className="text-[#55635A] font-mono text-[11px]">{acc.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
