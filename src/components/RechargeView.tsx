import { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  History,
  ImagePlus,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatMmk } from '../data/catalog';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import type { PaymentAccount, RechargeRecord, UserAccount } from '../types/store';
import { compressImageToDataUrl } from '../utils/imageHelper';

interface RechargeViewProps {
  user: UserAccount | null;
  walletBalance: number;
  recharges: RechargeRecord[];
  paymentAccounts: PaymentAccount[];
  initialShowHistory?: boolean;
  onSubmitRecharge: (params: {
    amountMmk: number;
    provider: string;
    accountNumber: string;
    receiptFile?: File;
    screenshotPreview?: string;
    screenshotName?: string;
  }) => Promise<void> | void;
  onOpenPaymentGuide: (account: PaymentAccount) => void;
  onRequireLogin: () => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

const PRESET_AMOUNTS = [5000, 10000, 20000, 50000, 100000];

export function RechargeView({
  user,
  walletBalance,
  recharges,
  paymentAccounts,
  initialShowHistory = false,
  onSubmitRecharge,
  onOpenPaymentGuide,
  onRequireLogin,
  onNotify,
}: RechargeViewProps) {
  const activeAccounts = paymentAccounts.filter((acc) => acc.enabled !== false);
  const [showHistory, setShowHistory] = useState(initialShowHistory);
  const [currency, setCurrency] = useState<'MMK'>('MMK');
  const [amountInput, setAmountInput] = useState('10000');
  const [selectedAccountId, setSelectedAccountId] = useState(
    activeAccounts[0]?.id || '',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | undefined>(undefined);
  const [screenshotPreview, setScreenshotPreview] = useState<string | undefined>(undefined);
  const [screenshotName, setScreenshotName] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedRechargeDetail, setSelectedRechargeDetail] =
    useState<RechargeRecord | null>(null);
  const [receiptZoomed, setReceiptZoomed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedAccount =
    activeAccounts.find((a) => a.id === selectedAccountId) || activeAccounts[0];

  const handleCopyNumber = async (account: PaymentAccount) => {
    try {
      await navigator.clipboard.writeText(account.accountNumber);
      setCopiedId(account.id);
      onNotify(`${account.provider} (${account.accountNumber}) ကို Copy ကူးပြီးပါပြီ။`, 'success');
      window.setTimeout(() => setCopiedId((curr) => (curr === account.id ? null : curr)), 1800);
    } catch {
      onNotify(`Copy မအောင်မြင်ပါ - ${account.accountNumber}`, 'warn');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('ကျေးဇူးပြု၍ Image ဖိုင် (PNG/JPG) သာ ရွေးချယ်ပါ။', 'warn');
      return;
    }
    try {
      setReceiptFile(file);
      if (isSupabaseConfigured) {
        const objectUrl = URL.createObjectURL(file);
        setScreenshotPreview(objectUrl);
      } else {
        const previewUrl = await compressImageToDataUrl(file);
        setScreenshotPreview(previewUrl);
      }
      setScreenshotName(file.name);
      onNotify('ငွေလွှဲပြေစာ Screenshot ထည့်သွင်းပြီးပါပြီ။', 'success');
    } catch {
      onNotify('ပုံဖတ်ရှုရာတွင် အမှားဖြစ်ပေါ်ပါသည်။', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!user) {
      onNotify('ငွေဖြည့်သွင်းရန် အကောင့်အရင် ဝင်ရောက်ပေးပါ။', 'warn');
      onRequireLogin();
      return;
    }

    const numericAmount = Number(amountInput.replace(/[^0-9]/g, ''));
    if (!numericAmount || numericAmount < 1000) {
      onNotify('အနည်းဆုံး 1,000 MMK မှစတင်၍ ဖြည့်သွင်းနိုင်ပါသည်။', 'warn');
      return;
    }

    if (!selectedAccount) {
      onNotify('လက်ရှိ ငွေဖြည့်နိုင်သော Payment Account မရှိသေးပါ။', 'warn');
      return;
    }

    if (!screenshotPreview && !receiptFile) {
      onNotify('ငွေလွှဲပြေစာ Screenshot ပုံကို Upload တင်ပေးပါ။', 'warn');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitRecharge({
        amountMmk: numericAmount,
        provider: selectedAccount.provider,
        accountNumber: selectedAccount.accountNumber,
        receiptFile,
        screenshotPreview,
        screenshotName,
      });

      setReceiptFile(undefined);
      setScreenshotPreview(undefined);
      setScreenshotName(undefined);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowHistory(true);
    } catch {
      onNotify('ငွေဖြည့်သွင်းမှု တင်သွင်းရာတွင် အမှားဖြစ်ပေါ်ပါသည်။ ထပ်မံကြိုးစားပါ။', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Wallet Summary & View Toggle */}
      <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.06)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#786446] font-medium">
              Current Wallet Balance
            </div>
            <div className="font-mono-num text-base font-extrabold text-[#292012]">
              {formatMmk(walletBalance)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#fffaf0] border border-[#f3e4c3] rounded-xl">
          <button
            type="button"
            onClick={() => setShowHistory(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              !showHistory
                ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                : 'text-[#786446] hover:text-[#292012]'
            }`}
          >
            Recharge
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              showHistory
                ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                : 'text-[#786446] hover:text-[#292012]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({recharges.length})</span>
          </button>
        </div>
      </div>

      {showHistory ? (
        /* Recharge History View */
        <section aria-label="Recharge history" className="space-y-3">
          {recharges.length === 0 ? (
            <div className="bg-white border border-[#f3e4c3] rounded-2xl p-8 text-center">
              <History className="w-8 h-8 text-[#d97706] mx-auto mb-2 opacity-80" />
              <p className="text-xs font-bold text-[#292012]">
                Recharge မှတ်တမ်း မရှိသေးပါ
              </p>
              <p className="text-[11px] text-[#786446] mt-1">
                {activeAccounts.length > 0
                  ? `${activeAccounts.map((a) => a.provider).join(', ')} ဖြင့် ငွေဖြည့်သွင်းနိုင်ပါသည်။`
                  : 'ငွေဖြည့်သွင်းရန် Payment Account များကို မကြာမီ ထည့်သွင်းပေးပါမည်။'}
              </p>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="mt-3 px-4 py-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold cursor-pointer"
              >
                ငွေဖြည့်သွင်းမည်
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recharges.map((item) => {
                const isConfirmed = item.status === 'အတည်ပြုပြီး';
                const isRejected = item.status === 'ပယ်ဖျက်ပြီး';
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setReceiptZoomed(false);
                      setSelectedRechargeDetail(item);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setReceiptZoomed(false);
                        setSelectedRechargeDetail(item);
                      }
                    }}
                    aria-label={`View receipt and details for ${item.rechargeNo}`}
                    className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] hover:border-[#d97706] hover:bg-[#fffaf0]/60 active:scale-[0.99] transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {item.screenshotPreview ? (
                        <img
                          src={item.screenshotPreview}
                          alt={`Slip for ${item.rechargeNo}`}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover border border-[#f3e4c3] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] text-[#d97706] flex items-center justify-center shrink-0">
                          <Eye className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#292012]">
                          <span className="font-mono-num">{item.rechargeNo}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.provider}</span>
                        </div>
                        <div className="font-mono-num text-sm font-extrabold text-[#d97706] mt-0.5">
                          +{formatMmk(item.amountMmk)}
                        </div>
                        <div className="text-[11px] text-[#786446] mt-0.5 font-mono-num">
                          {item.createdAt}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end justify-between gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#f3e4c3]">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          isConfirmed
                            ? 'text-[#15803d]'
                            : isRejected
                              ? 'text-red-600'
                              : 'text-[#b45309]'
                        }`}
                      >
                        {isConfirmed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isRejected ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{item.status}</span>
                      </span>

                      <span
                        className={`text-[11px] max-w-[230px] sm:text-right truncate ${
                          isRejected ? 'text-red-700 font-medium' : 'text-[#786446]'
                        }`}
                      >
                        {isConfirmed
                          ? 'Wallet ထဲသို့ ထည့်သွင်းပြီးပါပြီ'
                          : isRejected
                            ? item.adminNote
                              ? `အကြောင်းပြချက်: ${item.adminNote}`
                              : 'ငွေဖြည့်သွင်းမှု ပယ်ဖျက်ထားပါသည်'
                            : 'Admin စစ်ဆေးနေပါသည်'}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#d97706]">
                        <Eye className="w-3 h-3" />
                        <span>ပြေစာပုံ ကြည့်ရန် (Tap)</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* Recharge Form */
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Currency, Amount & Payment Accounts */}
          <div className="lg:col-span-7 space-y-4">
            {/* Currency & Amount Input */}
            <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="recharge-amount"
                  className="text-xs font-bold text-[#292012]"
                >
                  Top-Up Amount (ငွေပမာဏ)
                </label>
                <select
                  aria-label="Currency selector"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'MMK')}
                  className="px-2.5 py-1 rounded-lg bg-[#fef3c7] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                >
                  <option value="MMK">MMK (Myanmar Kyat)</option>
                </select>
              </div>

              <div className="relative flex items-center">
                <input
                  id="recharge-amount"
                  type="number"
                  min={1000}
                  step={500}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="ဥပမာ - 10000"
                  className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-sm font-bold text-[#292012] outline-none focus:border-[#d97706]"
                />
                <span className="absolute right-3.5 text-xs font-bold text-[#786446]">
                  MMK
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PRESET_AMOUNTS.map((preset) => {
                  const active = Number(amountInput) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(String(preset))}
                      className={`px-2.5 py-1.5 rounded-lg font-mono-num text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#292012] text-[#fef3c7]'
                          : 'bg-[#fffaf0] text-[#786446] border border-[#f3e4c3] hover:bg-[#fef3c7]'
                      }`}
                    >
                      {preset.toLocaleString('en-US')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Accounts */}
            <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#292012]">
                  Payment Accounts (ငွေလွှဲရန် အကောင့်များ)
                </h2>
                <span className="text-[11px] text-[#786446]">Tap to select</span>
              </div>

              <div className="space-y-2">
                {activeAccounts.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#fffaf0] border border-dashed border-[#e8cfa0] text-center text-xs text-[#786446]">
                    လက်ရှိ အသုံးပြုနိုင်သော Payment Account မရှိသေးပါ။
                  </div>
                ) : (
                  activeAccounts.map((acc) => {
                    const isSelected = selectedAccount?.id === acc.id;
                    const isCopied = copiedId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        onClick={() => setSelectedAccountId(acc.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedAccountId(acc.id);
                          }
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#fffbeb] border-[#d97706] shadow-xs'
                            : 'bg-[#fffaf0]/60 border-[#f3e4c3] hover:border-[#e8cfa0]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold shrink-0 ${acc.brandBg} ${acc.brandText}`}
                            >
                              {acc.shortCode}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#292012] truncate">
                                {acc.provider} · {acc.accountName}
                              </div>
                              <div className="font-mono-num text-xs font-bold text-[#d97706]">
                                {acc.accountNumber}
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleCopyNumber(acc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-[11px] font-bold text-[#292012] hover:bg-[#fef3c7] cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-[#15803d]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-[#d97706]" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenPaymentGuide(acc)}
                              aria-label={`${acc.provider} transfer guide`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[11px] font-bold text-[#b45309] hover:bg-[#fde68a] cursor-pointer"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Guide</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Screenshot Upload & Submit */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)] space-y-3">
              <div>
                <h2 className="text-xs font-bold text-[#292012]">
                  Payment Screenshot (ငွေလွှဲပြေစာ)
                </h2>
                <p className="text-[11px] text-[#786446] mt-0.5">
                  {selectedAccount
                    ? `${selectedAccount.provider} (${selectedAccount.accountNumber}) သို့ လွှဲပြီးကြောင်း Screenshot တင်ပါ။`
                    : 'ငွေလွှဲရန် Payment Account ကို ဦးစွာရွေးချယ်ပါ။'}
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                id="recharge-slip-input"
              />

              {screenshotPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-[#e8cfa0] bg-[#fffaf0]">
                  <img
                    src={screenshotPreview}
                    alt="Uploaded payment slip preview"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-56 object-contain bg-[#292012]/5"
                  />
                  <div className="p-2.5 bg-white border-t border-[#f3e4c3] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#786446] truncate">
                      {screenshotName || 'payment-slip.jpg'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptFile(undefined);
                        setScreenshotPreview(undefined);
                        setScreenshotName(undefined);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-[11px] font-bold hover:bg-red-100 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="recharge-slip-input"
                  className="flex flex-col items-center justify-center gap-2 py-8 px-4 rounded-xl border-2 border-dashed border-[#e8cfa0] bg-[#fffaf0] hover:bg-[#fef3c7]/50 hover:border-[#d97706] transition-colors cursor-pointer text-center"
                >
                  <div className="w-10 h-10 rounded-full bg-[#fef3c7] text-[#d97706] flex items-center justify-center">
                    <ImagePlus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#292012]">
                      Tap to Upload Screenshot
                    </div>
                    <div className="text-[11px] text-[#786446] mt-0.5">
                      PNG, JPG ငွေလွှဲပြေစာပုံ ရွေးချယ်ပါ
                    </div>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={!selectedAccount || isSubmitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:brightness-105 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {isSubmitting ? 'Uploading Receipt...' : 'Submit Recharge Request'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Recharge Receipt Image & ID Detail Modal */}
      {selectedRechargeDetail && (() => {
        const detail =
          recharges.find((r) => r.id === selectedRechargeDetail.id) ||
          selectedRechargeDetail;
        const isConfirmed = detail.status === 'အတည်ပြုပြီး';
        const isRejected = detail.status === 'ပယ်ဖျက်ပြီး';
        const numericId = detail.rechargeNo.replace(/^RC-/i, '');
        const defaultRejectedText =
          'ငွေဖြည့်သွင်းမှု အချက်အလက် မကိုက်ညီပါသဖြင့် ပယ်ဖျက်ထားပါသည်။';
        const hasCustomRejectReason =
          Boolean(detail.adminNote) && detail.adminNote !== defaultRejectedText;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recharge-detail-title"
            onClick={() => setSelectedRechargeDetail(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] sm:max-w-lg bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            >
              <div className="sm:hidden w-10 h-1.5 bg-[#e8cfa0] rounded-full mx-auto mt-2.5" />

              {/* Modal Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2
                      id="recharge-detail-title"
                      className="text-sm font-bold text-[#292012] font-mono-num truncate"
                    >
                      {detail.rechargeNo}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#fef3c7] text-[#b45309] font-mono-num text-[10px] font-extrabold">
                      ID #{numericId}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#786446] truncate">
                    {detail.provider} · {detail.createdAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRechargeDetail(null)}
                  aria-label="Close receipt modal"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 overflow-y-auto space-y-3.5">
                {/* Summary Strip */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold text-[#786446]">
                        Recharge Amount
                      </div>
                      <div className="font-mono-num text-lg font-extrabold text-[#d97706]">
                        +{formatMmk(detail.amountMmk)}
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          isConfirmed
                            ? 'bg-emerald-50 text-[#15803d] border border-emerald-200'
                            : isRejected
                              ? 'bg-red-50 text-red-600 border border-red-200'
                              : 'bg-[#fef3c7] text-[#b45309] border border-[#e8cfa0]'
                        }`}
                      >
                        {isConfirmed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isRejected ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{detail.status}</span>
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#f3e4c3] grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-[#9c8665]">Payment Method</div>
                      <div className="font-bold text-[#292012]">{detail.provider}</div>
                      <div className="font-mono-num text-[11px] text-[#786446]">
                        {detail.accountNumber}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9c8665]">Exact ID &amp; Date</div>
                      <div className="font-mono-num font-bold text-[#292012]">
                        {detail.rechargeNo} ({numericId})
                      </div>
                      <div className="font-mono-num text-[11px] text-[#786446]">
                        {detail.createdAt}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`text-xs rounded-xl px-3.5 py-2.5 border leading-relaxed ${
                      isConfirmed
                        ? 'bg-emerald-50/70 border-emerald-200 text-[#15803d] font-bold'
                        : isRejected
                          ? 'bg-red-50/70 border-red-200 text-red-700 font-bold'
                          : 'text-[11px] text-[#786446] bg-[#fffaf0] border-[#f3e4c3]'
                    }`}
                  >
                    {isConfirmed
                      ? 'Wallet ထဲသို့ ငွေထည့်သွင်း အတည်ပြုပြီးပါပြီ။'
                      : isRejected
                        ? hasCustomRejectReason
                          ? `ပယ်ဖျက်ပြီး — အကြောင်းပြချက်: ${detail.adminNote}`
                          : `ပယ်ဖျက်ပြီး — ${defaultRejectedText}`
                        : 'Admin စစ်ဆေးနေပါသည် — အတည်ပြုပြီးပါက Wallet ထဲသို့ ငွေထည့်သွင်းပေးပါမည်။'}
                  </div>
                </div>

                {/* Uploaded Payment Receipt Image */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#292012]">
                      Payment Receipt Image (ပြေစာပုံ)
                    </div>
                    {detail.screenshotPreview && (
                      <button
                        type="button"
                        onClick={() => setReceiptZoomed((z) => !z)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold hover:bg-[#fde68a] cursor-pointer"
                      >
                        {receiptZoomed ? (
                          <>
                            <ZoomOut className="w-3.5 h-3.5" />
                            <span>Fit View</span>
                          </>
                        ) : (
                          <>
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Zoom In</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {detail.screenshotPreview ? (
                    <div
                      onClick={() => setReceiptZoomed((z) => !z)}
                      className={`rounded-xl border border-[#e8cfa0] bg-[#fffaf0] max-h-[50vh] cursor-zoom-in ${
                        receiptZoomed ? 'overflow-auto cursor-zoom-out' : 'overflow-hidden flex items-center justify-center'
                      }`}
                    >
                      <img
                        src={detail.screenshotPreview}
                        alt={`Receipt image for ${detail.rechargeNo}`}
                        referrerPolicy="no-referrer"
                        className={
                          receiptZoomed
                            ? 'w-[175%] max-w-none h-auto block'
                            : 'w-full max-h-[48vh] object-contain block'
                        }
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#e8cfa0] bg-[#fffaf0] p-6 text-center space-y-1">
                      <ImagePlus className="w-6 h-6 text-[#d97706] mx-auto opacity-75" />
                      <p className="text-xs font-bold text-[#292012]">
                        ပြေစာပုံ (Screenshot) သိမ်းဆည်းထားခြင်း မရှိပါ
                      </p>
                      <p className="text-[11px] text-[#786446]">
                        No receipt image was attached to {detail.rechargeNo}.
                      </p>
                    </div>
                  )}

                  {detail.screenshotName && (
                    <div className="text-[10px] text-[#9c8665] truncate">
                      File: {detail.screenshotName}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedRechargeDetail(null)}
                  className="w-full h-11 rounded-xl bg-[#292012] text-[#fef3c7] text-xs font-bold hover:bg-[#3a2e1b] cursor-pointer"
                >
                  ပိတ်မည် (Close)
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
