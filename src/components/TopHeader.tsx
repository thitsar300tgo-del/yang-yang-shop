import { useEffect, useRef, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { formatMmk } from '../data/catalog';
import type { NavTab, ShopSettings, UserAccount } from '../types/store';

interface TopHeaderProps {
  activeTab: NavTab;
  walletBalance: number;
  user: UserAccount | null;
  unreadCount: number;
  shopSettings: ShopSettings;
  onNavigate: (tab: NavTab) => void;
  onQuickRecharge: () => void;
  onOpenAuth: () => void;
  onSecretTrigger?: () => void;
}

export function TopHeader({
  activeTab,
  walletBalance,
  user,
  unreadCount,
  shopSettings,
  onNavigate,
  onQuickRecharge,
  onOpenAuth,
  onSecretTrigger,
}: TopHeaderProps) {
  const tapTimesRef = useRef<number[]>([]);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  useEffect(() => {
    setLogoImgFailed(false);
  }, [shopSettings.shopLogo]);

  const handleBrandTap = () => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t <= 3000);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 5) {
      tapTimesRef.current = [];
      onSecretTrigger?.();
      return;
    }

    onNavigate('home');
  };

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'orders', label: 'Orders' },
    { id: 'recharge', label: 'Recharge' },
    { id: 'account', label: 'Account' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white shadow-[0_2px_10px_rgba(180,115,12,0.18)]">
      <div className="max-w-5xl mx-auto px-3 md:px-6 h-[52px] flex items-center justify-between gap-3 md:gap-8">
        {/* Brand */}
        <button
          type="button"
          onClick={handleBrandTap}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded-lg py-1"
        >
          <div className="w-8 h-8 rounded-[9px] bg-white text-[#d97706] font-extrabold text-xs flex items-center justify-center shrink-0 border border-white/80 shadow-xs overflow-hidden">
            {shopSettings.shopLogo && !logoImgFailed ? (
              <img
                src={shopSettings.shopLogo}
                alt={shopSettings.shopName}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>YY</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] md:text-sm font-bold leading-tight truncate whitespace-nowrap">
              {shopSettings.shopName}
            </div>
            <div className="text-[10px] text-amber-50/90 leading-tight truncate whitespace-nowrap">
              {shopSettings.shopTagline}
            </div>
          </div>
        </button>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-amber-100/85 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {item.label}
                  {item.id === 'orders' && unreadCount > 0 && (
                    <span className="font-mono-num text-[10px] px-1.5 py-0.2 rounded-full bg-[#292012] text-[#fef3c7] leading-tight">
                      {unreadCount}
                    </span>
                  )}
                </span>
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-white rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Wallet / Auth Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onQuickRecharge}
              aria-label="Wallet balance and quick recharge"
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-[#292012] text-[#fef3c7] border border-[#fef3c7]/35 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#3a2e1b] active:scale-[0.98] transition-all"
            >
              <Wallet className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <span className="font-mono-num">{formatMmk(walletBalance)}</span>
              <span className="w-4 h-4 rounded-full bg-[#fbbf24] text-[#292012] inline-flex items-center justify-center">
                <Plus className="w-3 h-3 stroke-[2.75]" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#292012] text-[#fef3c7] border border-[#fef3c7]/35 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#3a2e1b] active:scale-[0.98] transition-all"
            >
              <span>Login / ဝင်မည်</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
