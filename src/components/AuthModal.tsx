import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User,
  X,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import {
  authenticateOrRegisterCloudUser,
  deriveUserIdFromPhone,
} from '../lib/supabaseStore';
import type { UserAccount } from '../types/store';
import { hashSecret, verifySecret } from '../utils/crypto';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (account: UserAccount, cloudWalletBalance?: number) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

interface LocalAuthRecord {
  userId: string;
  name: string;
  phone: string;
  email: string;
  passwordHash: string;
  lastLoginAt: string;
}

const LOCAL_AUTH_RECORDS_KEY = 'yanyan_auth_records_v1';

function readLocalAuthRecords(): Record<string, LocalAuthRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_AUTH_RECORDS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalAuthRecord>;
  } catch {
    return {};
  }
}

function writeLocalAuthRecords(records: Record<string, LocalAuthRecord>): void {
  try {
    window.localStorage.setItem(LOCAL_AUTH_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function generateOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function AuthModal({ isOpen, onClose, onSuccess, onNotify }: AuthModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [expectedOtp, setExpectedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setPassword('');
      setShowPassword(false);
      setOtpInput('');
      setExpectedOtp('');
      setResendCooldown(0);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  if (!isOpen) return null;

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (cleanName.length < 2) {
      onNotify('ကျေးဇူးပြု၍ အမည် အပြည့်အစုံ ထည့်သွင်းပါ။', 'warn');
      return;
    }
    if (!/^09\d{7,10}$/.test(cleanPhone)) {
      onNotify('09 ဖြင့်စသော ဖုန်းနံပါတ် မှန်ကန်စွာ ထည့်သွင်းပါ။', 'warn');
      return;
    }
    if (!cleanEmail.endsWith('@gmail.com') || cleanEmail.length < 11) {
      onNotify('@gmail.com အကောင့် မှန်ကန်စွာ ထည့်သွင်းပါ။', 'warn');
      return;
    }
    if (cleanPassword.length < 6) {
      onNotify('စကားဝှက် (Password) သည် အနည်းဆုံး စာလုံး ၆ လုံး ရှိရပါမည်။', 'warn');
      return;
    }

    const code = generateOtpCode();
    setExpectedOtp(code);
    setOtpInput('');
    setStep(2);
    setResendCooldown(30);
    onNotify(`Verification Code (${code}) ကို ${cleanEmail} သို့ ပေးပို့ပြီးပါပြီ။`, 'success');
  };

  const handleResendOtp = () => {
    if (resendCooldown > 0) return;
    const code = generateOtpCode();
    setExpectedOtp(code);
    setOtpInput('');
    setResendCooldown(30);
    onNotify(`Code အသစ် (${code}) ကို ပေးပို့ပြီးပါပြီ။`, 'info');
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (otpInput.trim() !== expectedOtp) {
      onNotify('6-digit OTP Code မမှန်ကန်ပါ။ ထပ်မံစစ်ဆေးပါ။', 'error');
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    const nowIso = new Date().toISOString();

    setIsSubmitting(true);
    try {
      if (isSupabaseConfigured) {
        const result = await authenticateOrRegisterCloudUser({
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          password: cleanPassword,
        });
        onSuccess(result.account, result.walletBalance);
        onNotify('အကောင့်အတည်ပြု ဝင်ရောက်ခြင်း အောင်မြင်ပါသည်။', 'success');
        onClose();
        return;
      }

      // Offline / localStorage fallback with salted PBKDF2 password hash (never plain text)
      const records = readLocalAuthRecords();
      const existing = records[cleanPhone];
      if (existing) {
        const matches = await verifySecret(cleanPassword, existing.passwordHash);
        if (!matches) {
          onNotify(
            'စကားဝှက် (Password) မှားယွင်းနေပါသည်။ ထပ်မံစစ်ဆေးပါ။',
            'error',
          );
          setIsSubmitting(false);
          return;
        }
      }

      const userId = existing?.userId || deriveUserIdFromPhone(cleanPhone);
      const passwordHash = existing?.passwordHash || (await hashSecret(cleanPassword));
      records[cleanPhone] = {
        userId,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        passwordHash,
        lastLoginAt: nowIso,
      };
      writeLocalAuthRecords(records);

      onSuccess({
        userId,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        verifiedAt: nowIso,
        lastLoginAt: nowIso,
      });
      onNotify('အကောင့်အတည်ပြု ဝင်ရောက်ခြင်း အောင်မြင်ပါသည်။', 'success');
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'အကောင့်ဝင်ရောက်ရာတွင် အမှားဖြစ်ပေါ်ပါသည်။';
      onNotify(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div className="w-full max-w-[430px] sm:max-w-md bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[#e8cfa0] rounded-full mx-auto mt-2.5" />

        <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white">
          <div className="flex items-center gap-2">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                aria-label="Back to step 1"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 id="auth-modal-title" className="text-sm font-bold text-[#292012]">
                {step === 1 ? 'Account Register / Login' : 'Enter 6-Digit OTP'}
              </h2>
              <p className="text-[11px] text-[#786446]">
                Step {step} of 2 · Yan Yan Gaming Shop
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 1 ? (
          <form onSubmit={handleSendOtp} className="p-4 space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[#786446] mb-1">
                Name (အမည်)
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-[#9c8665] absolute left-3" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ဥပမာ - Kyaw Kyaw"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#786446] mb-1">
                Phone Number (ဖုန်းနံပါတ်)
              </label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-[#9c8665] absolute left-3" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09xxxxxxxxx"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#e8cfa0] font-mono-num text-xs text-[#292012] outline-none focus:border-[#d97706]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#786446] mb-1">
                Gmail Address (@gmail.com)
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-[#9c8665] absolute left-3" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#786446] mb-1">
                Password (စကားဝှက် · အနည်းဆုံး ၆ လုံး)
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-[#9c8665] absolute left-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 w-7 h-7 rounded-lg flex items-center justify-center text-[#786446] hover:text-[#292012] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold shadow-sm hover:brightness-105 cursor-pointer"
            >
              Send 6-Digit Verification Code
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="p-4 space-y-3.5">
            <div className="p-3 rounded-xl bg-[#fef3c7] border border-[#e8cfa0] text-xs text-[#92400e] space-y-1">
              <div className="font-bold">Verification Code Sent</div>
              <p className="text-[11px]">
                <span className="font-semibold">{email.trim().toLowerCase()}</span> သို့
                6-digit OTP ပေးပို့ထားပါသည်။
              </p>
              <div className="pt-1 flex items-center justify-between text-[11px]">
                <span>Demo OTP Code:</span>
                <button
                  type="button"
                  onClick={() => setOtpInput(expectedOtp)}
                  className="font-mono-num font-extrabold text-[#292012] underline cursor-pointer"
                >
                  {expectedOtp} (Tap to fill)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#786446] mb-1">
                6-Digit OTP Code
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-[#9c8665] absolute left-3" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="6-digit code"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#e8cfa0] font-mono-num text-sm font-bold tracking-widest text-[#292012] outline-none focus:border-[#d97706]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0}
                className="font-bold text-[#d97706] disabled:text-[#9c8665] cursor-pointer disabled:cursor-default"
              >
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : 'Resend Code'}
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Verifying...' : 'Verify & Login'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
