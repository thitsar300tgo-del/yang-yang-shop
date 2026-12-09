import {
  Bookmark,
  Check,
  ChevronRight,
  ClipboardList,
  Copy,
  History,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquareText,
  Palette,
  Phone,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { BACKGROUND_THEMES, formatMmk } from '../data/catalog';
import type {
  GameItem,
  NavTab,
  OrdersSubView,
  SavedGameId,
  ShopSettings,
  UserAccount,
} from '../types/store';
import {
  buildTelHref,
  buildViberHref,
  resolveSupportContact,
  sanitizeExternalUrl,
} from '../utils/supportContact';

interface AccountViewProps {
  user: UserAccount | null;
  walletBalance: number;
  ordersCount: number;
  rechargesCount: number;
  unreadCount: number;
  savedIds: Record<string, SavedGameId>;
  games: GameItem[];
  shopSettings: ShopSettings;
  onOpenAuth: () => void;
  onLogout: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onNavigateOrders: (subView: OrdersSubView) => void;
  onRemoveSavedId: (gameId: string) => void;
  onChangeBgColor: (color: string) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

export function AccountView({
  user,
  walletBalance,
  ordersCount,
  rechargesCount,
  unreadCount,
  savedIds,
  games,
  shopSettings,
  onOpenAuth,
  onLogout,
  onNavigateTab,
  onNavigateOrders,
  onRemoveSavedId,
  onChangeBgColor,
  onNotify,
}: AccountViewProps) {
  const savedEntries = Object.values(savedIds);
  const support = resolveSupportContact(shopSettings);
  const enabledExtraChannels = (support.extraChannels || []).filter(
    (ch) => ch.enabled !== false,
  );

  const handleCopyValue = async (value: string, label = 'ဖုန်းနံပါတ်') => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} ${value} ကို Copy ကူးပြီးပါပြီ။`, 'success');
    } catch {
      onNotify(`${label}: ${value}`, 'info');
    }
  };

  const shortcuts = [
    {
      label: 'Order History (အော်ဒါမှတ်တမ်း)',
      meta: `${ordersCount} orders`,
      icon: ClipboardList,
      onClick: () => onNavigateOrders('orders'),
    },
    {
      label: 'Recharge Wallet & History',
      meta: `${rechargesCount} records`,
      icon: History,
      onClick: () => onNavigateTab('recharge'),
    },
    {
      label: 'Messages & Announcements',
      meta: unreadCount > 0 ? `${unreadCount} unread` : 'Inbox',
      icon: MessageSquareText,
      onClick: () => onNavigateOrders('messages'),
    },
  ];

  return (
    <div className="space-y-4">
      {/* User Profile / Auth Card */}
      {user ? (
        <div className="bg-white border border-[#f3e4c3] rounded-2xl p-4 shadow-[0_2px_8px_rgba(180,115,12,0.06)] space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#d97706] text-white font-extrabold text-base flex items-center justify-center shrink-0">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-sm font-bold text-[#292012] truncate">
                    {user.name}
                  </h1>
                  <ShieldCheck className="w-4 h-4 text-[#15803d] shrink-0" />
                </div>
                <div className="text-xs text-[#786446] truncate flex items-center gap-1 mt-0.5">
                  <Mail className="w-3 h-3 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
                <div className="font-mono-num text-[11px] text-[#9c8665] mt-0.5">
                  {user.phone} · Verified Account
                </div>
              </div>
            </div>
          </div>

          {/* Wallet Balance Bar */}
          <div className="p-3 rounded-xl bg-gradient-to-r from-[#292012] to-[#452707] text-[#fef3c7] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Wallet className="w-5 h-5 text-[#fbbf24] shrink-0" />
              <div>
                <div className="text-[10px] text-amber-200/80">Wallet Balance</div>
                <div className="font-mono-num text-base font-extrabold text-white">
                  {formatMmk(walletBalance)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('recharge')}
              className="px-3.5 py-2 rounded-xl bg-[#fbbf24] text-[#292012] text-xs font-bold hover:bg-[#fcd34d] cursor-pointer whitespace-nowrap"
            >
              + Recharge
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#f3e4c3] rounded-2xl p-5 shadow-[0_2px_8px_rgba(180,115,12,0.06)] text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#fef3c7] text-[#d97706] flex items-center justify-center mx-auto">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#292012]">
              {shopSettings.shopName} Account
            </h1>
            <p className="text-xs text-[#786446] mt-1 max-w-sm mx-auto">
              Gmail Verification (2-Step OTP) ဖြင့် အကောင့်ဝင်ရောက်ပြီး Wallet ငွေဖြည့်သွင်းခြင်းနှင့်
              Order မှတ်တမ်းများကို သိမ်းဆည်းပါ။
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold shadow-sm hover:brightness-105 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Login with Gmail Verification</span>
          </button>
        </div>
      )}

      {/* Shortcut Menu Rows */}
      <div className="bg-white border border-[#f3e4c3] rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(180,115,12,0.05)] divide-y divide-[#f3e4c3]">
        {shortcuts.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.label}
              type="button"
              onClick={row.onClick}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#fffaf0] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#292012] truncate">
                    {row.label}
                  </div>
                  <div className="text-[11px] text-[#786446]">{row.meta}</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9c8665] shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Saved Game IDs */}
      {savedEntries.length > 0 && (
        <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#292012]">
            <Bookmark className="w-3.5 h-3.5 text-[#d97706]" />
            <span>Saved Game IDs</span>
          </div>
          <div className="divide-y divide-[#f3e4c3]">
            {savedEntries.map((entry) => {
              const gameName =
                games.find((g) => g.id === entry.gameId)?.title || entry.gameId;
              return (
                <div
                  key={entry.gameId}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#292012]">{gameName}</div>
                    <div className="font-mono-num text-[11px] text-[#786446]">
                      ID: {entry.userId}
                      {entry.serverId ? ` · Server: ${entry.serverId}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveSavedId(entry.gameId);
                      onNotify(`${gameName} Saved ID ကို ဖျက်ပြီးပါပြီ။`, 'info');
                    }}
                    aria-label={`Remove saved ID for ${gameName}`}
                    className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#9c8665] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Contact Rows (Dynamic Phone, Viber, Facebook & Extra Channels) */}
      <div className="bg-white border border-[#f3e4c3] rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(180,115,12,0.05)] divide-y divide-[#f3e4c3]">
        <div className="px-4 py-2.5 bg-[#fffaf0] flex items-center justify-between gap-2 text-[11px] font-bold text-[#786446]">
          <span>Customer Support &amp; Contact</span>
          {support.hours && (
            <span className="text-[10px] font-semibold text-[#9c8665] truncate">
              {support.hours}
            </span>
          )}
        </div>

        {support.phoneEnabled !== false && (
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#292012]">Phone Hotline</div>
                <div className="font-mono-num text-xs text-[#786446] truncate">
                  {support.phone}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyValue(support.phone, 'ဖုန်းနံပါတ်')}
                className="px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#292012] inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3 text-[#d97706]" />
                <span>Copy</span>
              </button>
              <a
                href={buildTelHref(support.phone)}
                className="px-2.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-[11px] font-bold"
              >
                Call
              </a>
            </div>
          </div>
        )}

        {support.viberEnabled !== false && (
          <a
            href={buildViberHref(support.viber)}
            target={support.viber.startsWith('http') ? '_blank' : undefined}
            rel={support.viber.startsWith('http') ? 'noopener noreferrer' : undefined}
            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#fffaf0] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#292012]">Viber Support</div>
                <div className="font-mono-num text-xs text-[#786446] truncate">
                  {support.viber}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9c8665] shrink-0" />
          </a>
        )}

        {support.facebookEnabled !== false && (
          <a
            href={support.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#fffaf0] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                f
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#292012]">Facebook Page</div>
                <div className="text-xs text-[#786446] truncate">
                  {support.facebookLabel}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9c8665] shrink-0" />
          </a>
        )}

        {enabledExtraChannels.map((ch) => {
          const safeHref = sanitizeExternalUrl(ch.url);
          if (safeHref) {
            return (
              <a
                key={ch.id}
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#fffaf0] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803d] font-extrabold text-xs flex items-center justify-center shrink-0">
                    {ch.label.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#292012] truncate">
                      {ch.label}
                    </div>
                    <div className="text-xs text-[#786446] truncate">{ch.value}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#9c8665] shrink-0" />
              </a>
            );
          }

          return (
            <div
              key={ch.id}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803d] font-extrabold text-xs flex items-center justify-center shrink-0">
                  {ch.label.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#292012] truncate">
                    {ch.label}
                  </div>
                  <div className="text-xs text-[#786446] truncate">{ch.value}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyValue(ch.value, ch.label)}
                className="px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#292012] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3 text-[#d97706]" />
                <span>Copy</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Quick Background Theme Switcher */}
      <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#292012]">
            <Palette className="w-3.5 h-3.5 text-[#d97706]" />
            <span>Background Theme (နောက်ခံအရောင်)</span>
          </div>
          <span className="text-[10px] font-semibold text-[#786446]">
            4 Colors
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {BACKGROUND_THEMES.map((theme) => {
            const currentBg = (
              shopSettings.bgColor || BACKGROUND_THEMES[0].color
            ).toLowerCase();
            const isSelected = currentBg === theme.color.toLowerCase();
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  onChangeBgColor(theme.color);
                  onNotify(`${theme.label} theme selected.`, 'success');
                }}
                aria-label={`Select ${theme.label} background theme`}
                aria-pressed={isSelected}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#d97706] bg-[#fffaf0] ring-2 ring-[#d97706]/25'
                    : 'border-[#f3e4c3] hover:border-[#e8cfa0]'
                }`}
              >
                <span
                  style={{ backgroundColor: theme.color }}
                  className="w-7 h-7 rounded-full border border-[#d97706]/45 flex items-center justify-center shadow-xs"
                >
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#292012]" />}
                </span>
                <span className="text-[10px] font-bold text-[#292012] truncate w-full text-center">
                  {theme.label.replace('Warm ', '').replace('Soft ', '')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Logout Button */}
      {user && (
        <button
          type="button"
          onClick={() => {
            onLogout();
            onNotify('အကောင့်မှ ထွက်ခွာပြီးပါပြီ။', 'info');
          }}
          className="w-full h-11 rounded-xl bg-white border border-red-200 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-red-50 active:scale-[0.98] transition-all cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout (အကောင့်မှထွက်မည်)</span>
        </button>
      )}
    </div>
  );
}
