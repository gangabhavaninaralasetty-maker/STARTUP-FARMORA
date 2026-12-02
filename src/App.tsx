import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CustomerPortal } from './components/CustomerPortal';
import { FarmerPortal } from './components/FarmerPortal';
import { AdminPortal } from './components/AdminPortal';
import { FarmerProfileModal } from './components/FarmerProfileModal';
import { HomeMarketplace } from './components/HomeMarketplace';
import { Navbar } from './components/Navbar';
import type {
  AuthUser,
  CartItem,
  Category,
  CustomerProfile,
  District,
  FarmerProfile,
  Language,
  LocationItem,
  Product,
} from './types';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [activeView, setActiveView] = useState<'home' | 'portal'>('home');

  const [districts, setDistricts] = useState<District[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('farmora_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register_customer' | 'register_farmer'>('login');

  const [selectedFarmerModal, setSelectedFarmerModal] = useState<{
    id: number;
    distanceKm: number | null | undefined;
  } | null>(null);

  const [toast, setToast] = useState<string>('');

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }

  async function loadMeta() {
    const res = await apiFetch<{
      districts: District[];
      locations: LocationItem[];
      categories: Category[];
    }>('/api/meta/districts');
    setDistricts(res.districts);
    setLocations(res.locations);
    setCategories(res.categories);
  }

  async function loadSession() {
    try {
      const res = await apiFetch<{
        user: AuthUser | null;
        farmer?: FarmerProfile;
        customer?: CustomerProfile;
      }>('/api/auth/me');
      setUser(res.user);
      setCustomerProfile(res.customer || null);
      if (res.user?.preferred_language) {
        setLang(res.user.preferred_language);
      }
    } catch {
      setUser(null);
    }
  }

  useEffect(() => {
    loadMeta();
    loadSession();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('farmora_cart', JSON.stringify(cartItems));
    } catch {
      // ignore storage errors
    }
  }, [cartItems]);

  async function handleChangeLang(nextLang: Language) {
    setLang(nextLang);
    if (user) {
      apiFetch('/api/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ language: nextLang }),
      }).catch(() => {});
    }
  }

  function handleNavigateHome(sectionId?: string) {
    setActiveView('home');
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleAddToCart(product: Product) {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock_quantity, existing.quantity + 1);
        return prev.map((i) => (i.product.id === product.id ? { ...i, product, quantity: nextQty } : i));
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast(`Added ${product.name} to basket`);
  }

  function handleUpdateCartQty(productId: number, qty: number) {
    if (qty <= 0) {
      setCartItems((prev) => prev.filter((i) => i.product.id !== productId));
    } else {
      setCartItems((prev) =>
        prev.map((i) =>
          i.product.id === productId
            ? { ...i, quantity: Math.min(i.product.stock_quantity, qty) }
            : i
        )
      );
    }
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setCustomerProfile(null);
    setActiveView('home');
    showToast('Signed out of Farmora');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF8] text-[#17221B]">
      <Navbar
        lang={lang}
        user={user}
        activeView={activeView}
        onNavigateHome={handleNavigateHome}
        onOpenPortal={() => setActiveView('portal')}
        onOpenAuth={(mode = 'login') => {
          setAuthModalMode(mode);
          setAuthModalOpen(true);
        }}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#14452F] text-white text-xs font-semibold rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {activeView === 'home' || !user ? (
        <HomeMarketplace
          lang={lang}
          onChangeLang={handleChangeLang}
          districts={districts}
          locations={locations}
          categories={categories}
          user={user}
          cartItems={cartItems}
          onAddToCart={handleAddToCart}
          onOpenCart={() => setCartOpen(true)}
          onOpenFarmer={(id, distanceKm) => setSelectedFarmerModal({ id, distanceKm })}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
        />
      ) : user.role === 'farmer' ? (
        <FarmerPortal
          lang={lang}
          user={user}
          districts={districts}
          locations={locations}
          categories={categories}
          onBackToMarket={() => setActiveView('home')}
          onLogout={handleLogout}
        />
      ) : user.role === 'admin' ? (
        <AdminPortal
          user={user}
          districts={districts}
          onBackToMarket={() => setActiveView('home')}
          onLogout={handleLogout}
          onRefreshMeta={loadMeta}
        />
      ) : (
        <CustomerPortal
          lang={lang}
          user={user}
          customerProfile={customerProfile}
          districts={districts}
          locations={locations}
          onBackToMarket={() => setActiveView('home')}
          onLogout={handleLogout}
          onProfileUpdated={(c) => setCustomerProfile(c)}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        districts={districts}
        locations={locations}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(payload) => {
          setUser(payload.user);
          setCustomerProfile(payload.customer || null);
          if (payload.user.role === 'farmer' || payload.user.role === 'admin') {
            setActiveView('portal');
          }
          showToast(`Signed in as ${payload.user.full_name}`);
        }}
      />

      <CartDrawer
        open={cartOpen}
        items={cartItems}
        user={user}
        customerProfile={customerProfile}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onClearCart={() => setCartItems([])}
        onRequireLogin={() => {
          setCartOpen(false);
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
        onOrderPlaced={(orders) => {
          showToast(`Placed ${orders.length} direct farm order(s)`);
        }}
      />

      <FarmerProfileModal
        farmerId={selectedFarmerModal?.id ?? null}
        distanceKm={selectedFarmerModal?.distanceKm}
        user={user}
        onClose={() => setSelectedFarmerModal(null)}
        onAddToCart={handleAddToCart}
        onRequireLogin={() => {
          setSelectedFarmerModal(null);
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
      />
    </div>
  );
}
