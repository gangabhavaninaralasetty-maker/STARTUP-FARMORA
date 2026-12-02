import { useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  Navigation,
  ShoppingBasket,
  ShieldCheck,
  Star,
  SlidersHorizontal,
  ArrowRight,
  Check,
  Phone,
  Mail,
} from 'lucide-react';
import { apiFetch } from '../api';
import { t } from '../i18n';
import type {
  AuthUser,
  CartItem,
  Category,
  District,
  FarmerProfile,
  Language,
  LocationItem,
  Product,
} from '../types';
import { SafeImage } from './SafeImage';

interface HomeMarketplaceProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  districts: District[];
  locations: LocationItem[];
  categories: Category[];
  user: AuthUser | null;
  cartItems: CartItem[];
  onAddToCart: (product: Product) => void;
  onOpenCart: () => void;
  onOpenFarmer: (farmerId: number, distanceKm: number | null | undefined) => void;
  onOpenAuth: (mode: 'login' | 'register_customer' | 'register_farmer') => void;
}

interface Testimonial {
  id: number;
  rating: number;
  comment: string;
  customer_name: string;
  farm_name: string;
  district_name: string;
}

export function HomeMarketplace({
  lang,
  onChangeLang,
  districts,
  locations,
  categories,
  user,
  cartItems,
  onAddToCart,
  onOpenCart,
  onOpenFarmer,
  onOpenAuth,
}: HomeMarketplaceProps) {
  const copy = t(lang);

  // District / Location / GPS state
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | null>(null);

  // Filters
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [organicOnly, setOrganicOnly] = useState(false);
  const [sortBy, setSortBy] = useState('fresh');

  // Data
  const [products, setProducts] = useState<Product[]>([]);
  const [farmers, setFarmers] = useState<FarmerProfile[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [coordsActive, setCoordsActive] = useState(false);
  const [loading, setLoading] = useState(true);

  const visibleLocations = selectedDistrictId
    ? locations.filter((l) => l.district_id === Number(selectedDistrictId))
    : locations;

  function handleUseGps() {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is not supported by this browser. Select your village instead.');
      return;
    }
    setGpsStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSelectedLocationId('');
        setGpsStatus(`GPS active (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`);
      },
      () => {
        setGpsStatus('Location permission declined. Select a village for distance calculation.');
      },
      { timeout: 8000 }
    );
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams();
    if (selectedDistrictId) params.set('districtId', selectedDistrictId);
    if (selectedLocationId) params.set('locationId', selectedLocationId);
    if (gpsCoords) {
      params.set('lat', String(gpsCoords.lat));
      params.set('lng', String(gpsCoords.lng));
    }
    if (maxDistanceKm) params.set('maxDistanceKm', String(maxDistanceKm));
    if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (organicOnly) params.set('organicOnly', 'true');
    params.set('sort', sortBy);

    const farmerParams = new URLSearchParams();
    if (selectedDistrictId) farmerParams.set('districtId', selectedDistrictId);
    if (selectedLocationId) farmerParams.set('locationId', selectedLocationId);
    if (gpsCoords) {
      farmerParams.set('lat', String(gpsCoords.lat));
      farmerParams.set('lng', String(gpsCoords.lng));
    }
    if (maxDistanceKm) farmerParams.set('maxDistanceKm', String(maxDistanceKm));
    if (searchQuery.trim()) farmerParams.set('search', searchQuery.trim());

    Promise.all([
      apiFetch<{ products: Product[]; coordinates_used: boolean }>(
        `/api/marketplace/products?${params.toString()}`
      ),
      apiFetch<{ farmers: FarmerProfile[]; coordinates_used: boolean }>(
        `/api/marketplace/farmers?${farmerParams.toString()}`
      ),
    ])
      .then(([prodRes, farmRes]) => {
        if (cancelled) return;
        setProducts(prodRes.products);
        setFarmers(farmRes.farmers);
        setCoordsActive(prodRes.coordinates_used);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedDistrictId,
    selectedLocationId,
    gpsCoords,
    maxDistanceKm,
    selectedCategoryId,
    searchQuery,
    maxPrice,
    organicOnly,
    sortBy,
  ]);

  useEffect(() => {
    apiFetch<{ reviews: Testimonial[] }>('/api/marketplace/testimonials')
      .then((res) => setTestimonials(res.reviews))
      .catch(() => {});
  }, []);

  const basketCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const basketTotal = cartItems.reduce((sum, item) => sum + item.product.price_per_unit * item.quantity, 0);

  return (
    <main>
      {/* 1. Hero Section */}
      <section className="border-b border-[#E3E7DF] bg-[#FAFBF8]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-wide text-[#2D7A47]">
                  {copy.tagline} · {copy.pilotNote}
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-bold tracking-tight leading-[1.08] text-[#17221B] text-balance">
                  {copy.heroHeadline}
                </h1>
                <p className="text-base sm:text-lg text-[#55635A] leading-relaxed max-w-xl">
                  {copy.heroSubhead}
                </p>
              </div>

              <div className="space-y-4">
                {/* Search + Primary CTAs */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#55635A] absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                    />
                  </div>
                  <a
                    href="#marketplace-section"
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copy.heroPrimaryCta}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-[#55635A]">
                  <span>Zero middleman markup</span>
                  <span aria-hidden="true">·</span>
                  <span>Same-day harvest dates</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register_farmer')}
                    className="font-semibold text-[#14452F] hover:underline underline-offset-4 cursor-pointer"
                  >
                    {user?.role === 'farmer' ? 'Open Farmer Dashboard' : copy.heroSecondaryCta}
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-[#E3E7DF]">
                <SafeImage
                  src="/src/assets/images/hero_farmora_harvest_1794579218704.jpg"
                  alt="Sunlit vegetable and paddy farm in Bapatla district, Andhra Pradesh"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. District, Village & Distance Discovery Toolbar */}
      <section className="border-b border-[#E3E7DF] bg-white sticky top-16 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* District Selector */}
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#14452F] shrink-0" />
              <select
                aria-label="Select District"
                value={selectedDistrictId}
                onChange={(e) => {
                  setSelectedDistrictId(e.target.value);
                  setSelectedLocationId('');
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
              >
                <option value="">{copy.allDistricts}</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'te' ? d.name_te : d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Village / Mandal Selector */}
            <select
              aria-label="Select Village or Mandal"
              value={selectedLocationId}
              onChange={(e) => {
                setSelectedLocationId(e.target.value);
                setGpsCoords(null);
                setGpsStatus('');
                if (!e.target.value) setMaxDistanceKm(null);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
            >
              <option value="">{copy.selectVillage}</option>
              {visibleLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {lang === 'te' ? loc.village_name_te : loc.village_name} ({loc.pincode})
                </option>
              ))}
            </select>

            {/* Real Browser GPS Button */}
            <button
              type="button"
              onClick={handleUseGps}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                gpsCoords
                  ? 'border-[#14452F] bg-[#EEF4EE] text-[#14452F]'
                  : 'border-[#E3E7DF] text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              {gpsCoords ? copy.gpsActive : copy.useGps}
            </button>

            {/* Radius Filter Buttons (5 km / 10 km / 20 km / Entire District) */}
            <div className="flex items-center gap-1 p-1 bg-[#F2F4EF] rounded-lg">
              {[
                { label: '5 km', value: 5 },
                { label: '10 km', value: 10 },
                { label: '20 km', value: 20 },
                { label: copy.entireDistrict, value: null },
              ].map((opt) => {
                const active = maxDistanceKm === opt.value;
                const disabled = opt.value !== null && !coordsActive;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={disabled}
                    title={disabled ? 'Select a village or enable GPS to filter by km radius' : undefined}
                    onClick={() => setMaxDistanceKm(opt.value)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                      disabled
                        ? 'text-[#9BA69E] cursor-not-allowed'
                        : active
                          ? 'bg-white text-[#14452F] shadow-sm cursor-pointer'
                          : 'text-[#55635A] hover:text-[#17221B] cursor-pointer'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* English / Telugu Toggle */}
            <div className="flex items-center gap-1 p-1 bg-[#F2F4EF] rounded-lg">
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'en' ? 'bg-white text-[#14452F] shadow-sm' : 'text-[#55635A]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('te')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'te' ? 'bg-white text-[#14452F] shadow-sm' : 'text-[#55635A]'
                }`}
              >
                తెలుగు
              </button>
            </div>

            {/* Live Basket Trigger */}
            <button
              type="button"
              onClick={onOpenCart}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBasket className="w-4 h-4" />
              <span>
                {copy.basket} ({basketCount})
              </span>
              {basketCount > 0 && (
                <span className="font-mono tabular-nums border-l border-white/25 pl-2">
                  ₹{basketTotal.toFixed(0)}
                </span>
              )}
            </button>
          </div>
        </div>
        {gpsStatus && (
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-2 text-[11px] text-[#55635A]">
            {gpsStatus}
          </div>
        )}
      </section>

      {/* 3. Shop by Category + Popular Fresh Products */}
      <section id="marketplace-section" className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
              {copy.popularProducts}
            </h2>
            <p className="text-sm text-[#55635A] mt-1">
              {coordsActive
                ? 'Showing exact Haversine distances from your selected village or GPS coordinates.'
                : 'Select your village or enable GPS above to compute exact km distances to each farm.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#17221B] cursor-pointer">
              <input
                type="checkbox"
                checked={organicOnly}
                onChange={(e) => setOrganicOnly(e.target.checked)}
              />
              {copy.organicOnly}
            </label>
            <div className="flex items-center gap-1.5 text-xs">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#55635A]" />
              <select
                aria-label="Max price filter"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#E3E7DF] rounded-lg"
              >
                <option value="">Any Price</option>
                <option value="50">Up to ₹50</option>
                <option value="100">Up to ₹100</option>
                <option value="200">Up to ₹200</option>
              </select>
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#E3E7DF] rounded-lg"
              >
                <option value="fresh">Fresh Harvest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                {coordsActive && <option value="distance">Nearest Farm First</option>}
              </select>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategoryId === ''
                ? 'bg-[#14452F] text-white'
                : 'bg-[#F2F4EF] text-[#55635A] hover:text-[#17221B]'
            }`}
          >
            {copy.allCategories}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(String(cat.id))}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === String(cat.id)
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#F2F4EF] text-[#55635A] hover:text-[#17221B]'
              }`}
            >
              {lang === 'te' ? cat.name_te : cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-96 bg-[#F2F4EF] rounded-xl animate-pulse" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="p-10 text-center bg-white border border-[#E3E7DF] rounded-xl space-y-2">
            <p className="text-base font-semibold text-[#17221B]">No matching harvest found</p>
            <p className="text-sm text-[#55635A]">
              Try widening your distance filter to Entire District or clearing search filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('');
                setSearchQuery('');
                setMaxPrice('');
                setMaxDistanceKm(null);
                setOrganicOnly(false);
              }}
              className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#14452F] rounded-lg cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((prod) => (
              <article
                key={prod.id}
                className="bg-white border border-[#E3E7DF] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="aspect-[4/3] bg-[#F2F4EF] overflow-hidden">
                  <SafeImage
                    src={prod.image_url}
                    alt={prod.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#55635A]">
                      <span className="font-medium text-[#2D7A47]">
                        {lang === 'te' ? prod.category_name_te : prod.category_name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Harvested {prod.harvest_date}</span>
                      {prod.distance_km !== null && prod.distance_km !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#17221B]">
                            {prod.distance_km} km
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#17221B] leading-snug">
                      {lang === 'te' && prod.name_te ? prod.name_te : prod.name}
                    </h3>
                    <p className="text-xs text-[#55635A] line-clamp-2">{prod.description}</p>

                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenFarmer(prod.farmer_id, prod.distance_km)}
                        className="font-semibold text-[#14452F] hover:underline underline-offset-4 cursor-pointer"
                      >
                        {prod.farm_name}
                      </button>
                      <span className="text-[#55635A]">({prod.district_name})</span>
                      {prod.verification_status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[#14452F] font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {copy.verifiedFarmer}
                        </span>
                      ) : (
                        <span className="text-[#7A4E2D]">{copy.pendingVerification}</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E3E7DF] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#17221B]">
                        ₹{prod.price_per_unit}{' '}
                        <span className="text-xs font-normal text-[#55635A]">/ {prod.unit}</span>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#55635A]">
                        {prod.stock_quantity} {prod.unit} available
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={prod.stock_quantity <= 0}
                      onClick={() => onAddToCart(prod)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] disabled:opacity-40 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {prod.stock_quantity > 0 ? copy.addToBasket : copy.outOfStock}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 4. Nearby Farmers Section */}
      <section id="farmers-section" className="border-t border-[#E3E7DF] bg-white py-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
                {copy.nearbyFarmers}
              </h2>
              <p className="text-sm text-[#55635A] mt-1">
                Know the exact family farm growing your food. Message farmers directly for harvest times or bulk orders.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {farmers.map((farmer) => (
              <div
                key={farmer.id}
                className="bg-[#FAFBF8] border border-[#E3E7DF] rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <SafeImage
                      src={farmer.profile_photo || farmer.farm_photo}
                      alt={farmer.farmer_name || farmer.farm_name}
                      className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[#E3E7DF]"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-[#17221B] truncate">
                        {farmer.farm_name}
                      </h3>
                      <p className="text-xs text-[#55635A] truncate">{farmer.farmer_name}</p>
                    </div>
                  </div>

                  <p className="text-xs text-[#55635A] line-clamp-2">
                    {lang === 'te' && farmer.bio_te ? farmer.bio_te : farmer.bio}
                  </p>

                  <div className="space-y-1 text-xs text-[#55635A]">
                    <div className="flex items-center justify-between">
                      <span>{farmer.district_name}</span>
                      {farmer.distance_km !== null && farmer.distance_km !== undefined && (
                        <span className="font-mono tabular-nums font-semibold text-[#14452F]">
                          {farmer.distance_km} km
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      {farmer.verification_status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#14452F]">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {copy.verifiedFarmer}
                        </span>
                      ) : (
                        <span className="text-[#7A4E2D]">{copy.pendingVerification}</span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#17221B]">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {farmer.review_count > 0 ? farmer.rating_avg.toFixed(1) : 'New'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenFarmer(farmer.id, farmer.distance_km)}
                  className="w-full py-2 px-3 text-xs font-semibold text-[#14452F] bg-white border border-[#E3E7DF] hover:border-[#14452F] rounded-lg transition-colors cursor-pointer"
                >
                  View Farm & Products ({farmer.active_product_count ?? 0})
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. How Farmora Works & Benefits (Farmers + Customers) */}
      <section id="how-it-works" className="border-t border-[#E3E7DF] bg-[#FAFBF8] py-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
              {copy.howItWorksTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-2">
              {[
                {
                  step: '01. Farmers List Fresh Harvest',
                  desc: 'District farmers upload daily crop stock, harvest dates, and direct farm-gate prices with zero listing charges during the pilot.',
                },
                {
                  step: '02. Customers Discover Nearby',
                  desc: 'Buyers filter by Bapatla, Guntur, or Krishna villages within 5 km, 10 km, or 20 km using real coordinate calculations.',
                },
                {
                  step: '03. Direct Delivery or Farm Pickup',
                  desc: 'Choose doorstep delivery or ₹0 farm-gate pickup, track every status step from harvest to dispatch, and review the farm.',
                },
              ].map((item) => (
                <div key={item.step} className="pt-4 border-t border-[#E3E7DF] space-y-2">
                  <h3 className="font-display text-lg font-bold text-[#14452F]">{item.step}</h3>
                  <p className="text-sm text-[#55635A] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-4 border-t border-[#E3E7DF]">
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#17221B]">
                {copy.farmerBenefitsTitle}
              </h3>
              <ul className="space-y-3 text-sm text-[#55635A]">
                {[
                  'Set your own prices per kg, bundle, or quintal without mandi brokers.',
                  'Free farmer registration & product listings throughout district pilot.',
                  'Earn Verified Farmer trust badge once land passbook & ID are reviewed.',
                  'Accept retail household baskets and direct restaurant bulk inquiries.',
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2D7A47] mt-0.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#17221B]">
                {copy.customerBenefitsTitle}
              </h3>
              <ul className="space-y-3 text-sm text-[#55635A]">
                {[
                  'Know the exact farm, village, and harvest date of every item you buy.',
                  'Transparent pricing breakdown: produce cost, pickup ₹0, or flat local delivery.',
                  'Message farmers directly and verify orders from Harvested to Delivered.',
                  'Support your local district agricultural economy with every weekly basket.',
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2D7A47] mt-0.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Become a Farmora Farmer + Testimonials */}
      <section className="border-t border-[#E3E7DF] bg-[#14452F] text-white py-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{copy.becomeFarmerTitle}</h2>
            <p className="text-sm sm:text-base text-white/80">
              Start listing your vegetables, paddy, pulses, mangoes, or dairy in under 3 minutes. Pilot registration is 100% free in Bapatla, Guntur, and Krishna districts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('register_farmer')}
            className="px-6 py-3 text-sm font-semibold text-[#14452F] bg-white hover:bg-[#F2F4EF] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Register Your Farm Free
          </button>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="border-t border-[#E3E7DF] bg-white py-14">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#17221B]">
              {copy.testimonialsTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.map((rev) => (
                <blockquote
                  key={rev.id}
                  className="p-6 bg-[#FAFBF8] border border-[#E3E7DF] rounded-xl space-y-3"
                >
                  <div className="text-xs font-mono text-amber-700">{rev.rating}/5 ★ Verified Order</div>
                  <p className="text-sm text-[#17221B] leading-relaxed">“{rev.comment}”</p>
                  <footer className="text-xs text-[#55635A] pt-2 border-t border-[#E3E7DF]">
                    <span className="font-semibold text-[#17221B]">{rev.customer_name}</span> · Ordered from{' '}
                    {rev.farm_name} ({rev.district_name})
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Footer */}
      <footer className="border-t border-[#E3E7DF] bg-[#FAFBF8] py-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div className="space-y-2">
            <div className="font-display text-xl font-bold text-[#14452F]">{copy.brand}</div>
            <p className="text-xs font-semibold text-[#2D7A47]">{copy.tagline}</p>
            <p className="text-xs text-[#55635A] leading-relaxed max-w-sm">{copy.footerDesc}</p>
          </div>
          <div className="space-y-2 text-xs text-[#55635A]">
            <div className="font-semibold text-[#17221B]">Pilot Operations & Model</div>
            <p>Pilot District: Bapatla, Andhra Pradesh (522101)</p>
            <p>Farmer Registration & Listing: Free during district pilot</p>
            <p>Platform Sustainability: 2% order facilitation + optional Pro tools</p>
          </div>
          <div className="space-y-2 text-xs text-[#55635A]">
            <div className="font-semibold text-[#17221B]">Support & Verification Desk</div>
            <p className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#14452F]" /> +91 8643-220108 (9 AM – 6 PM IST)
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#14452F]" /> support@farmora.in
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
