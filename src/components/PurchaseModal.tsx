import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  Minus,
  Plus,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { formatMmk } from '../data/catalog';
import type {
  GameItem,
  GamePackage,
  SavedGameId,
  ServerRegion,
  UserAccount,
} from '../types/store';

interface PurchaseModalProps {
  isOpen: boolean;
  game: GameItem | null;
  pkg: GamePackage | null;
  server: ServerRegion;
  user: UserAccount | null;
  walletBalance: number;
  savedId?: SavedGameId;
  onClose: () => void;
  onSaveId: (gameId: string, userId: string, serverId?: string) => void;
  onConfirmPurchase: (params: {
    gameUserId: string;
    gameServerId?: string;
    quantity: number;
    saveIdChecked: boolean;
  }) => Promise<void> | void;
  onGoToRecharge: () => void;
  onRequireLogin: () => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

export function PurchaseModal({
  isOpen,
  game,
  pkg,
  server,
  user,
  walletBalance,
  savedId,
  onClose,
  onSaveId,
  onConfirmPurchase,
  onGoToRecharge,
  onRequireLogin,
  onNotify,
}: PurchaseModalProps) {
  const [gameUserId, setGameUserId] = useState('');
  const [gameServerId, setGameServerId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [saveIdChecked, setSaveIdChecked] = useState(true);
  const [confirmedChecked, setConfirmedChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && game) {
      setGameUserId(savedId?.userId || '');
      setGameServerId(savedId?.serverId || '');
      setQuantity(1);
      setSaveIdChecked(true);
      setConfirmedChecked(false);
      setIsSubmitting(false);
    }
  }, [isOpen, game, savedId]);

  if (!isOpen || !game || !pkg) return null;

  const totalMmk = pkg.priceMmk * quantity;
  const remainingMmk = walletBalance - totalMmk;
  const isSufficient = walletBalance >= totalMmk;

  const handleSaveIdNow = () => {
    if (!gameUserId.trim()) {
      onNotify(`${game.idLabel} ကို အရင်ထည့်သွင်းပါ။`, 'warn');
      return;
    }
    if (game.hasServerId && !gameServerId.trim()) {
      onNotify(`${game.serverIdLabel || 'Server ID'} ကို ထည့်သွင်းပါ။`, 'warn');
      return;
    }
    onSaveId(game.id, gameUserId.trim(), game.hasServerId ? gameServerId.trim() : undefined);
    onNotify('Game ID ကို Save မှတ်သားပြီးပါပြီ။', 'success');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!user) {
      onNotify('ဝယ်ယူရန် အကောင့်အရင် ဝင်ရောက်ပေးပါ။', 'warn');
      onRequireLogin();
      return;
    }
    if (!gameUserId.trim()) {
      onNotify(`${game.idLabel} ကို ဖြည့်သွင်းပေးပါ။`, 'warn');
      return;
    }
    if (game.hasServerId && !gameServerId.trim()) {
      onNotify(`${game.serverIdLabel || 'Server ID'} ကို ဖြည့်သွင်းပေးပါ။`, 'warn');
      return;
    }
    if (!confirmedChecked) {
      onNotify('အချက်အလက်များ မှန်ကန်ကြောင်း အတည်ပြု Checkbox ကို အမှန်ခြစ်ပါ။', 'warn');
      return;
    }
    if (!isSufficient) {
      onNotify('Wallet လက်ကျန်ငွေ မလုံလောက်ပါ။ ကျေးဇူးပြု၍ Recharge ပြုလုပ်ပါ။', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirmPurchase({
        gameUserId: gameUserId.trim(),
        gameServerId: game.hasServerId ? gameServerId.trim() : undefined,
        quantity,
        saveIdChecked,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div className="w-full max-w-[430px] sm:max-w-md bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Grab handle on mobile */}
        <div className="sm:hidden w-10 h-1.5 bg-[#e8cfa0] rounded-full mx-auto mt-2.5" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white">
          <div className="min-w-0">
            <h2
              id="purchase-modal-title"
              className="text-sm font-bold text-[#292012] truncate"
            >
              {game.title} — Checkout
            </h2>
            <p className="text-[11px] text-[#786446]">
              {server} Server · ⚡ Instant Delivery
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close purchase modal"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto">
          {/* Selected Pack Summary */}
          <div className="bg-white border border-[#f3e4c3] rounded-xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {(pkg.image || pkg.iconBadge) && (
                <div className="w-10 h-10 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] flex items-center justify-center overflow-hidden shrink-0">
                  {pkg.image ? (
                    <img
                      src={pkg.image}
                      alt={pkg.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-base font-bold text-[#d97706]">
                      {pkg.iconBadge}
                    </span>
                  )}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#292012] truncate">
                  {pkg.name}
                </div>
                <div className="text-[11px] text-[#786446] flex items-center gap-1 mt-0.5">
                  <Zap className="w-3 h-3 text-[#15803d] fill-current shrink-0" />
                  <span className="truncate">{pkg.subLabel || 'Instant Delivery'}</span>
                </div>
                {pkg.customNote && (
                  <div className="text-[10px] text-[#9c8665] truncate">
                    {pkg.customNote}
                  </div>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono-num text-sm font-extrabold text-[#d97706]">
                {formatMmk(pkg.priceMmk)}
              </div>
              <div className="text-[10px] text-[#9c8665]">Unit Price</div>
            </div>
          </div>

          {/* Game ID & Server ID Inputs */}
          <div className="bg-white border border-[#f3e4c3] rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#292012]">
                Player Account Details
              </span>
              <button
                type="button"
                onClick={handleSaveIdNow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold hover:bg-[#fde68a] cursor-pointer transition-colors"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>Save ID</span>
              </button>
            </div>

            <div className={`grid gap-2.5 ${game.hasServerId ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div>
                <label className="block text-[11px] font-semibold text-[#786446] mb-1">
                  {game.idLabel}
                </label>
                <input
                  type="text"
                  value={gameUserId}
                  onChange={(e) => setGameUserId(e.target.value)}
                  placeholder={game.idPlaceholder}
                  className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs text-[#292012] outline-none focus:border-[#d97706]"
                />
              </div>

              {game.hasServerId && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#786446] mb-1">
                    {game.serverIdLabel || 'Server ID'}
                  </label>
                  <input
                    type="text"
                    value={gameServerId}
                    onChange={(e) => setGameServerId(e.target.value)}
                    placeholder={game.serverIdPlaceholder || 'Server'}
                    className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs text-[#292012] outline-none focus:border-[#d97706]"
                  />
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveIdChecked}
                onChange={(e) => setSaveIdChecked(e.target.checked)}
                className="w-4 h-4 accent-[#d97706] rounded"
              />
              <span className="text-[11px] text-[#786446]">
                နောက်တစ်ကြိမ်အတွက် Save ID မှတ်ထားမည်
              </span>
            </label>
          </div>

          {/* Quantity Selector */}
          <div className="bg-white border border-[#f3e4c3] rounded-xl p-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#292012]">Quantity (အရေအတွက်)</div>
              <div className="text-[11px] text-[#786446]">Max 10 per order</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-9 h-9 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] flex items-center justify-center text-[#292012] hover:bg-[#fef3c7] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-7 text-center font-mono-num text-sm font-bold text-[#292012]">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                className="w-9 h-9 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] flex items-center justify-center text-[#292012] hover:bg-[#fef3c7] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Wallet Balance vs Total Check */}
          <div className="bg-white border border-[#f3e4c3] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#786446] inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#d97706]" />
                Wallet Balance
              </span>
              <span className="font-mono-num font-bold text-[#292012]">
                {formatMmk(walletBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#786446]">Total Price ({quantity}x)</span>
              <span className="font-mono-num font-extrabold text-[#d97706] text-sm">
                {formatMmk(totalMmk)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#f3e4c3] flex items-center justify-between text-xs">
              <span className="text-[#786446]">
                {isSufficient ? 'ဝယ်ပြီးနောက် ကျန်ငွေ' : 'လိုအပ်သောငွေ'}
              </span>
              <span
                className={`font-mono-num font-bold ${
                  isSufficient ? 'text-[#15803d]' : 'text-red-600'
                }`}
              >
                {isSufficient
                  ? formatMmk(remainingMmk)
                  : formatMmk(Math.abs(remainingMmk))}
              </span>
            </div>

            {!isSufficient && (
              <div className="mt-1 p-2.5 rounded-xl bg-[#fef3c7] text-[#92400e] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#d97706]" />
                  <span>Wallet ငွေမလုံလောက်ပါ</span>
                </div>
                <button
                  type="button"
                  onClick={onGoToRecharge}
                  className="px-2.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Recharge
                </button>
              </div>
            )}
          </div>

          {/* Confirmation Checkbox */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmedChecked}
              onChange={(e) => setConfirmedChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#d97706] rounded shrink-0"
            />
            <span className="text-[11px] text-[#292012] leading-snug">
              Game ID, Server ID နှင့် ရွေးချယ်ထားသော Pack မှန်ကန်ကြောင်း
              အတည်ပြုပါသည်။
            </span>
          </label>

          {/* Submit CTA */}
          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 rounded-xl border border-[#e8cfa0] bg-white text-xs font-bold text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Placing Order...'
                  : `Pay ${formatMmk(totalMmk)} & Buy Now`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
