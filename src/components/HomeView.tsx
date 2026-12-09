import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Headphones,
  History,
  MessageSquareText,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { GameItem, NavTab, PromoSlide, ShopSettings } from '../types/store';
import { GameArtwork } from './GameArtwork';

interface HomeViewProps {
  games: GameItem[];
  promoSlides: PromoSlide[];
  shopSettings: ShopSettings;
  unreadCount: number;
  onSelectGame: (game: GameItem) => void;
  onOpenGuide: () => void;
  onOpenSupport: () => void;
  onOpenNewsEvents: () => void;
  onNavigateOrders: (subView: 'orders' | 'messages') => void;
  onNavigateTab: (tab: NavTab) => void;
}

export function HomeView({
  games,
  promoSlides,
  shopSettings,
  unreadCount,
  onSelectGame,
  onOpenGuide,
  onOpenSupport,
  onOpenNewsEvents,
  onNavigateOrders,
  onNavigateTab,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [slideIndex, setSlideIndex] = useState(0);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const safeSlideIndex =
    promoSlides.length > 0 ? slideIndex % promoSlides.length : 0;
  const activeSlide: PromoSlide | undefined = promoSlides[safeSlideIndex];

  useEffect(() => {
    setBannerImgFailed(false);
  }, [activeSlide?.image]);

  useEffect(() => {
    if (promoSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % promoSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [promoSlides.length]);

  const activeGames = games.filter((g) => g.enabled !== false);

  const filteredGames = activeGames.filter((game) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      game.title.toLowerCase().includes(q) ||
      game.subtitle.toLowerCase().includes(q) ||
      game.currencyName.toLowerCase().includes(q)
    );
  });

  const handlePromoCta = (slide: PromoSlide) => {
    if (slide.actionType === 'game' && slide.targetGameId) {
      const found = activeGames.find((g) => g.id === slide.targetGameId);
      if (found) onSelectGame(found);
      return;
    }
    if (slide.actionType === 'recharge') {
      onNavigateTab('recharge');
      return;
    }
    onOpenNewsEvents();
  };

  const quickActions = [
    {
      id: 'guide',
      label: 'Guide',
      sub: 'ဝယ်ယူနည်း',
      icon: BookOpen,
      badge: 0,
      onClick: onOpenGuide,
    },
    {
      id: 'message',
      label: 'Message',
      sub: 'စာတိုများ',
      icon: MessageSquareText,
      badge: unreadCount,
      onClick: () => onNavigateOrders('messages'),
    },
    {
      id: 'history',
      label: 'History',
      sub: 'မှတ်တမ်း',
      icon: History,
      badge: 0,
      onClick: () => onNavigateOrders('orders'),
    },
    {
      id: 'support',
      label: 'Support',
      sub: 'ဆက်သွယ်ရန်',
      icon: Headphones,
      badge: 0,
      onClick: onOpenSupport,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="relative flex items-center bg-white border border-[#f3e4c3] rounded-full px-3.5 py-2 shadow-[0_2px_8px_rgba(180,115,12,0.06)] focus-within:border-[#d97706] transition-colors">
        <Search className="w-4 h-4 text-[#9c8665] shrink-0 mr-2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search games... (ဥပမာ - Mobile Legends, Honkai)"
          aria-label="Search games"
          className="w-full bg-transparent border-none outline-none text-xs md:text-sm text-[#292012] placeholder:text-[#9c8665]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full text-[#786446] hover:bg-[#fef3c7] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Promo Banner (Admin Controlled) */}
      {activeSlide ? (
        <section
          aria-label="Featured promotions"
          className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#452707] via-[#92400e] to-[#d97706] text-white shadow-[0_4px_16px_rgba(146,64,14,0.18)]"
        >
          {activeSlide.image && !bannerImgFailed && (
            <img
              src={activeSlide.image}
              alt={activeSlide.title}
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-35 mix-blend-luminosity"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#291705]/92 via-[#5a2b07]/82 to-[#92400e]/65" />

          <div className="relative z-10 p-4 md:p-6 min-h-[144px] md:min-h-[168px] flex flex-col justify-between gap-3">
            <div>
              {activeSlide.kicker && (
                <p className="text-[11px] font-semibold text-[#fbbf24] tracking-wide mb-1">
                  {activeSlide.kicker}
                </p>
              )}
              <h1 className="text-base md:text-xl font-bold leading-snug text-white max-w-lg text-balance">
                {activeSlide.title}
              </h1>
              {activeSlide.subtitle && (
                <p className="mt-1 text-[11px] md:text-xs text-amber-100/90 max-w-md leading-relaxed">
                  {activeSlide.subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handlePromoCta(activeSlide)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fbbf24] text-[#292012] text-xs font-bold hover:bg-[#fcd34d] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                <span>{activeSlide.ctaLabel || 'Explore'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              {promoSlides.length > 1 && (
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Promo slides">
                  {promoSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === safeSlideIndex}
                      aria-label={`Slide ${idx + 1}`}
                      onClick={() => setSlideIndex(idx)}
                      className={`h-2 rounded-full transition-all duration-150 cursor-pointer ${
                        idx === safeSlideIndex
                          ? 'w-5 bg-[#fbbf24]'
                          : 'w-2 bg-white/40 hover:bg-white/65'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="Store welcome banner"
          className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#452707] via-[#92400e] to-[#d97706] text-white p-4 md:p-5 flex items-center justify-between gap-3 shadow-[0_4px_16px_rgba(146,64,14,0.18)]"
        >
          <div className="min-w-0">
            <h1 className="text-base md:text-lg font-bold text-white truncate">
              {shopSettings.shopName}
            </h1>
            <p className="mt-0.5 text-[11px] md:text-xs text-amber-100/90">
              {shopSettings.shopBio}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('recharge')}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#fbbf24] text-[#292012] text-xs font-bold shrink-0 cursor-pointer"
          >
            <span>Recharge</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* 4 Quick-Action Tiles */}
      <section aria-label="Quick actions" className="grid grid-cols-4 gap-2 md:gap-3">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              onClick={action.onClick}
              className="relative flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl bg-white border border-[#f3e4c3] shadow-[0_2px_8px_rgba(180,115,12,0.05)] hover:border-[#e8cfa0] hover:bg-[#fffaf0] active:scale-[0.97] transition-all cursor-pointer min-h-[68px]"
            >
              <div className="relative w-8 h-8 rounded-lg bg-[#fef3c7] text-[#d97706] flex items-center justify-center">
                <Icon className="w-4 h-4 stroke-[2.2]" />
                {action.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-[#292012] text-[#fef3c7] text-[9px] font-bold font-mono-num flex items-center justify-center border border-white">
                    {action.badge > 9 ? '9+' : action.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#292012] leading-tight whitespace-nowrap">
                {action.label}
              </span>
              <span className="text-[9px] text-[#786446] leading-tight whitespace-nowrap">
                {action.sub}
              </span>
            </button>
          );
        })}
      </section>

      {/* 3-Column Game Grid */}
      <section aria-label="Games catalog">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h2 className="text-sm md:text-base font-bold text-[#292012]">
              {shopSettings.shopName} · Popular Games
            </h2>
            <p className="text-[11px] text-[#786446]">
              {shopSettings.shopBio}
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#9c8665] font-mono-num">
            {filteredGames.length} items
          </span>
        </div>

        {filteredGames.length === 0 ? (
          <div className="bg-white border border-[#f3e4c3] rounded-2xl p-6 text-center">
            <Sparkles className="w-6 h-6 text-[#d97706] mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#292012]">
              &ldquo;{searchQuery}&rdquo; နှင့် ကိုက်ညီသော ဂိမ်းမတွေ့ပါ
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-2.5 px-3 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-xs font-bold cursor-pointer"
            >
              အားလုံးပြန်ကြည့်မည်
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5 md:gap-3.5">
            {filteredGames.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() =>
                  game.isNewsCard ? onOpenNewsEvents() : onSelectGame(game)
                }
                className="group flex flex-col text-left bg-white border border-[#f3e4c3] rounded-2xl p-1.5 md:p-2 shadow-[0_2px_8px_rgba(180,115,12,0.05)] hover:border-[#d97706] hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
              >
                <GameArtwork
                  game={game}
                  className="group-hover:brightness-[1.03] transition-all"
                />
                <div className="pt-2 px-0.5 pb-1">
                  <h3 className="text-[11px] md:text-xs font-bold text-[#292012] leading-tight line-clamp-2">
                    {game.title}
                  </h3>
                  <p className="mt-0.5 text-[10px] text-[#786446] truncate">
                    {game.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
