import { useMemo, useState } from 'react';
import { ArrowLeft, Home, Search, ShieldCheck, Zap } from 'lucide-react';
import { formatMmk } from '../data/catalog';
import type { GameItem, GamePackage, SavedGameId, ServerRegion } from '../types/store';
import { GameArtwork } from './GameArtwork';

interface GameDetailViewProps {
  game: GameItem;
  games: GameItem[];
  savedId?: SavedGameId;
  onBack: () => void;
  onGoHome: () => void;
  onSwitchGame: (game: GameItem) => void;
  onSelectPackage: (pkg: GamePackage, server: ServerRegion) => void;
}

export function GameDetailView({
  game,
  games,
  savedId,
  onBack,
  onGoHome,
  onSwitchGame,
  onSelectPackage,
}: GameDetailViewProps) {
  const [server, setServer] = useState<ServerRegion>('Global');
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const serverPackages = useMemo(
    () => (game.packages[server] || []).filter((p) => p.enabled !== false),
    [game.packages, server],
  );
  const packsList = useMemo(
    () => serverPackages.filter((p) => p.category === 'packs'),
    [serverPackages],
  );
  const smallDiamondList = useMemo(
    () => serverPackages.filter((p) => p.category === 'small_diamond'),
    [serverPackages],
  );

  const switchableGames = useMemo(
    () =>
      games.filter(
        (g) =>
          !g.isNewsCard &&
          g.enabled !== false &&
          g.title.toLowerCase().includes(quickQuery.trim().toLowerCase()),
      ),
    [games, quickQuery],
  );

  return (
    <div className="space-y-4">
      {/* Sub-Header: Back / Home / Search */}
      <div className="flex items-center justify-between gap-2 bg-white border border-[#f3e4c3] rounded-2xl px-2.5 py-2 shadow-[0_2px_8px_rgba(180,115,12,0.05)]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold text-[#292012] hover:bg-[#fffaf0] active:scale-[0.97] transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#d97706]" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Home"
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold text-[#786446] hover:bg-[#fffaf0] hover:text-[#292012] transition-all cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Home</span>
          </button>
        </div>

        <h1 className="text-xs sm:text-sm font-bold text-[#292012] truncate">
          {game.title}
        </h1>

        <button
          type="button"
          onClick={() => setShowQuickSearch((prev) => !prev)}
          aria-label="Search other games"
          className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            showQuickSearch
              ? 'bg-[#fef3c7] text-[#d97706]'
              : 'text-[#786446] hover:bg-[#fffaf0]'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Game Switcher Drawer */}
      {showQuickSearch && (
        <div className="bg-white border border-[#e8cfa0] rounded-2xl p-3 space-y-2.5 shadow-sm">
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="တခြားဂိမ်းသို့ ပြောင်းမည်..."
            className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] text-xs text-[#292012] outline-none focus:border-[#d97706]"
          />
          <div className="flex flex-wrap gap-1.5">
            {switchableGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  onSwitchGame(g);
                  setShowQuickSearch(false);
                  setQuickQuery('');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  g.id === game.id
                    ? 'bg-[#d97706] text-white'
                    : 'bg-[#fffaf0] text-[#292012] border border-[#f3e4c3] hover:bg-[#fef3c7]'
                }`}
              >
                {g.shortTitle}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Game Hero Summary Card */}
      <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.06)] flex items-center gap-3.5">
        <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0">
          <GameArtwork game={game} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-[#292012] leading-tight">
            {game.title}
          </h2>
          <p className="mt-1 text-xs text-[#786446]">
            {game.currencyName} · ⚡ Instant Delivery · Official Top-Up
          </p>
          {savedId ? (
            <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#15803d]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono-num truncate">
                Saved ID: {savedId.userId}
                {savedId.serverId ? ` (${savedId.serverId})` : ''}
              </span>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-[#9c8665]">
              ပစ္စည်းရွေးချယ်ပြီး Game ID ထည့်သွင်းဝယ်ယူနိုင်ပါသည်။
            </p>
          )}
        </div>
      </div>

      {/* Server Toggle (Global | Myanmar) */}
      <div className="flex items-center justify-between gap-3 bg-white border border-[#f3e4c3] rounded-2xl p-2.5">
        <span className="text-xs font-bold text-[#292012] pl-1">Server Region</span>
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#fffaf0] border border-[#f3e4c3] rounded-xl">
          {(['Global', 'Myanmar'] as ServerRegion[]).map((region) => {
            const active = server === region;
            return (
              <button
                key={region}
                type="button"
                onClick={() => setServer(region)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white shadow-xs'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                {region}
              </button>
            );
          })}
        </div>
      </div>

      {/* Packs 2-Column Grid */}
      {packsList.length > 0 && (
        <section aria-label="Packs">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-sm font-bold text-[#292012]">Packs</h3>
            <span className="text-[11px] text-[#786446]">
              {server} Server · {packsList.length} items
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
            {packsList.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                onClick={() => onSelectPackage(pkg, server)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Small Diamond 2-Column Grid */}
      {smallDiamondList.length > 0 && (
        <section aria-label="Small Diamond">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-sm font-bold text-[#292012]">Small Diamond</h3>
            <span className="text-[11px] text-[#786446]">
              Quick Top-Up · {smallDiamondList.length} items
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
            {smallDiamondList.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                onClick={() => onSelectPackage(pkg, server)}
              />
            ))}
          </div>
        </section>
      )}
      {/* Empty state if no active packages */}
      {packsList.length === 0 && smallDiamondList.length === 0 && (
        <div className="bg-white border border-[#f3e4c3] rounded-2xl p-6 text-center text-xs text-[#786446]">
          {server} Server အတွက် Package များ မရှိသေးပါ။
        </div>
      )}
    </div>
  );
}

function PackageCard({
  pkg,
  onClick,
}: {
  pkg: GamePackage;
  onClick: () => void;
}) {
  const badge = pkg.badgeText?.trim() || (pkg.popular ? 'Hot' : '');

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col justify-between text-left bg-white border border-[#f3e4c3] hover:border-[#d97706] rounded-2xl p-3 shadow-[0_2px_8px_rgba(180,115,12,0.05)] hover:bg-[#fffaf0] active:scale-[0.98] transition-all cursor-pointer min-h-[98px]"
    >
      <div className="flex items-start gap-2.5">
        {(pkg.image || pkg.iconBadge) && (
          <div className="w-9 h-9 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] flex items-center justify-center overflow-hidden shrink-0">
            {pkg.image ? (
              <img
                src={pkg.image}
                alt={pkg.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-bold text-[#d97706] leading-none">
                {pkg.iconBadge}
              </span>
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-xs font-bold text-[#292012] leading-snug">
              {pkg.name}
            </span>
            {badge && (
              <span className="text-[9px] font-bold text-[#b45309] shrink-0">
                {badge}
              </span>
            )}
          </div>
          {pkg.subLabel && (
            <p className="mt-0.5 text-[10px] text-[#786446] leading-tight">
              {pkg.subLabel}
            </p>
          )}
          {pkg.customNote && (
            <p className="mt-0.5 text-[10px] text-[#9c8665] leading-tight">
              {pkg.customNote}
            </p>
          )}
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-[#f3e4c3]/70 flex items-center justify-between gap-1">
        <span className="font-mono-num text-xs font-extrabold text-[#d97706]">
          {formatMmk(pkg.priceMmk)}
        </span>
        {pkg.instantDelivery && (
          <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-[#15803d] whitespace-nowrap">
            <Zap className="w-2.5 h-2.5 fill-current" />
            Instant
          </span>
        )}
      </div>
    </button>
  );
}
