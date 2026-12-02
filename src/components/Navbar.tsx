import type { AuthUser, Language } from '../types';
import { t } from '../i18n';

interface NavbarProps {
  lang: Language;
  user: AuthUser | null;
  activeView: 'home' | 'portal';
  onNavigateHome: (sectionId?: string) => void;
  onOpenPortal: () => void;
  onOpenAuth: (mode?: 'login' | 'register_farmer') => void;
}

export function Navbar({
  lang,
  user,
  activeView,
  onNavigateHome,
  onOpenPortal,
  onOpenAuth,
}: NavbarProps) {
  const copy = t(lang);

  return (
    <header className="sticky top-0 z-40 bg-[#FAFBF8]/95 backdrop-blur-sm border-b border-[#E3E7DF]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigateHome()}
          className="font-display text-2xl font-bold tracking-tight text-[#14452F] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14452F]"
        >
          {copy.brand}
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#55635A]">
          <button
            type="button"
            onClick={() => onNavigateHome('marketplace-section')}
            className={`hover:text-[#14452F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'home' ? 'text-[#17221B]' : ''
            }`}
          >
            {copy.navMarketplace}
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('farmers-section')}
            className="hover:text-[#14452F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.navFarmers}
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('how-it-works')}
            className="hover:text-[#14452F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.navHowItWorks}
          </button>
          <button
            type="button"
            onClick={() => (user?.role === 'farmer' ? onOpenPortal() : onOpenAuth('register_farmer'))}
            className="hover:text-[#14452F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.navBecomeFarmer}
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onOpenPortal}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user.role === 'admin'
                ? 'Admin Portal'
                : user.role === 'farmer'
                  ? 'Farmer Portal'
                  : copy.navMyPortal}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navSignIn}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
