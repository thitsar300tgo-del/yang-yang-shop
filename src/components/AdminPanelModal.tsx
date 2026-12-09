import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Edit3,
  Eye,
  EyeOff,
  Headphones,
  ImagePlus,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  Megaphone,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  WalletCards,
  X,
  XCircle,
} from 'lucide-react';
import {
  BACKGROUND_THEMES,
  PAYMENT_THEME_PRESETS,
  SHOP_CONTACT,
  formatMmk,
} from '../data/catalog';
import {
  SUPABASE_SETUP_GUIDE,
  dataUrlToBlob,
  isSupabaseConfigured,
  uploadReceiptToStorage,
} from '../lib/supabaseClient';
import type {
  CustomSupportChannel,
  GameItem,
  GamePackage,
  OrderRecord,
  PaymentAccount,
  PromoSlide,
  RechargeRecord,
  ServerRegion,
  ShopSettings,
} from '../types/store';
import { compressImageToDataUrl, compressLogoToDataUrl } from '../utils/imageHelper';
import { resolveSupportContact, sanitizeExternalUrl } from '../utils/supportContact';

interface AdminPanelModalProps {
  isOpen: boolean;
  isSyncingCloud?: boolean;
  recharges: RechargeRecord[];
  orders: OrderRecord[];
  shopSettings: ShopSettings;
  games: GameItem[];
  paymentAccounts: PaymentAccount[];
  promoSlides: PromoSlide[];
  onClose: () => void;
  onRefreshCloud?: () => Promise<boolean>;
  onVerifyAdminPin: (candidate: string) => Promise<boolean>;
  onApproveRecharge: (rechargeId: string) => Promise<void> | void;
  onRejectRecharge: (rechargeId: string, reason?: string) => Promise<void> | void;
  onApproveOrder: (orderId: string) => Promise<void> | void;
  onRejectOrder: (orderId: string, reason?: string) => Promise<void> | void;
  onUpdateShopSettings: (patch: Partial<ShopSettings>) => void;
  onUpdateAdminPin: (newPin: string) => Promise<void> | void;
  onUpdateGame: (
    gameId: string,
    patch: Partial<
      Pick<
        GameItem,
        | 'title'
        | 'shortTitle'
        | 'subtitle'
        | 'currencyName'
        | 'image'
        | 'iconBadge'
        | 'enabled'
        | 'isPlaceholder'
      >
    >,
  ) => void;
  onAddGameSlot: (params?: {
    title?: string;
    subtitle?: string;
    currencyName?: string;
    image?: string;
    iconBadge?: string;
    asBlankSlot?: boolean;
  }) => GameItem;
  onUpdatePackage: (
    gameId: string,
    server: ServerRegion,
    pkgId: string,
    patch: Partial<GamePackage>,
  ) => void;
  onAddPackage: (
    gameId: string,
    servers: ServerRegion[],
    pkgData: Omit<GamePackage, 'id'>,
  ) => void;
  onAddBlankPackageSlots: (
    gameId: string,
    server: ServerRegion,
    count: number,
  ) => void;
  onDeletePackage: (
    gameId: string,
    server: ServerRegion,
    pkgId: string,
  ) => void;
  onUpdatePaymentAccount: (
    id: string,
    patch: Partial<PaymentAccount>,
  ) => void;
  onAddPaymentAccount: (
    params: Omit<PaymentAccount, 'id'>,
  ) => PaymentAccount;
  onDeletePaymentAccount: (id: string) => void;
  onRestoreDefaultPaymentAccounts: () => void;
  onAddPromoSlide: (params: Omit<PromoSlide, 'id'>) => PromoSlide;
  onUpdatePromoSlide: (id: string, patch: Partial<PromoSlide>) => void;
  onDeletePromoSlide: (id: string) => void;
  onResetPromoSlides: () => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

type AdminTab = 'recharges' | 'orders' | 'catalog' | 'payments' | 'promos' | 'shop';

const DEFAULT_PROMO_IMAGE = '/src/assets/images/promo_gaming_events_1796725310668.jpg';

const REJECT_QUICK_REASONS_ORDER = [
  'Game ID မှားယွင်းနေပါသည်',
  'Server မမှန်ပါ',
  'ပစ္စည်းပြတ်လပ်နေပါသည်',
  'ပြေစာမမှန်ကန်ပါ',
];

const REJECT_QUICK_REASONS_RECHARGE = [
  'ပြေစာမမှန်ကန်ပါ',
  'ငွေလွှဲပမာဏ မကိုက်ညီပါ',
  'Screenshot မထင်ရှားပါ',
  'ငွေဝင်ရောက်ခြင်း မရှိသေးပါ',
];

export function AdminPanelModal({
  isOpen,
  isSyncingCloud = false,
  recharges,
  orders,
  shopSettings,
  games,
  paymentAccounts,
  promoSlides,
  onClose,
  onRefreshCloud,
  onVerifyAdminPin,
  onApproveRecharge,
  onRejectRecharge,
  onApproveOrder,
  onRejectOrder,
  onUpdateShopSettings,
  onUpdateAdminPin,
  onUpdateGame,
  onAddGameSlot,
  onUpdatePackage,
  onAddPackage,
  onAddBlankPackageSlots,
  onDeletePackage,
  onUpdatePaymentAccount,
  onAddPaymentAccount,
  onDeletePaymentAccount,
  onRestoreDefaultPaymentAccounts,
  onAddPromoSlide,
  onUpdatePromoSlide,
  onDeletePromoSlide,
  onResetPromoSlides,
  onNotify,
}: AdminPanelModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [isCheckingPin, setIsCheckingPin] = useState(false);
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('recharges');
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<
    | { type: 'order'; item: OrderRecord }
    | { type: 'recharge'; item: RechargeRecord }
    | null
  >(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  // Change Admin PIN / Password State
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPinFields, setShowPinFields] = useState(false);
  const [pinFormError, setPinFormError] = useState('');
  const [pinFormSuccess, setPinFormSuccess] = useState('');
  const pinSectionRef = useRef<HTMLFormElement | null>(null);

  // Shop Info Form State
  const [shopNameInput, setShopNameInput] = useState(shopSettings.shopName);
  const [shopTaglineInput, setShopTaglineInput] = useState(shopSettings.shopTagline);
  const [shopBioInput, setShopBioInput] = useState(shopSettings.shopBio);
  const [shopLogoInput, setShopLogoInput] = useState(shopSettings.shopLogo || '');
  const [shopBgColorInput, setShopBgColorInput] = useState(
    shopSettings.bgColor || BACKGROUND_THEMES[0].color,
  );

  // Customer Support & Contact Editor State
  const initialSupport = resolveSupportContact(shopSettings);
  const [supportPhoneInput, setSupportPhoneInput] = useState(initialSupport.phone);
  const [supportPhoneEnabled, setSupportPhoneEnabled] = useState(
    initialSupport.phoneEnabled !== false,
  );
  const [supportViberInput, setSupportViberInput] = useState(initialSupport.viber);
  const [supportViberEnabled, setSupportViberEnabled] = useState(
    initialSupport.viberEnabled !== false,
  );
  const [supportFbLabelInput, setSupportFbLabelInput] = useState(
    initialSupport.facebookLabel,
  );
  const [supportFbUrlInput, setSupportFbUrlInput] = useState(
    initialSupport.facebookUrl,
  );
  const [supportFbEnabled, setSupportFbEnabled] = useState(
    initialSupport.facebookEnabled !== false,
  );
  const [supportHoursInput, setSupportHoursInput] = useState(
    initialSupport.hours || SHOP_CONTACT.hours,
  );
  const [extraChannels, setExtraChannels] = useState<CustomSupportChannel[]>(
    initialSupport.extraChannels || [],
  );
  const [newChannelLabel, setNewChannelLabel] = useState('');
  const [newChannelValue, setNewChannelValue] = useState('');
  const [newChannelUrl, setNewChannelUrl] = useState('');

  // Catalog Editor State
  const editableGames = useMemo(
    () => games.filter((g) => !g.isNewsCard),
    [games],
  );
  const [selectedGameId, setSelectedGameId] = useState<string>(
    editableGames[0]?.id || '',
  );
  const [selectedServer, setSelectedServer] = useState<ServerRegion>('Global');

  const selectedGame = useMemo(
    () =>
      editableGames.find((g) => g.id === selectedGameId) || editableGames[0],
    [editableGames, selectedGameId],
  );

  // Game Editor Draft
  const [editingGameOpen, setEditingGameOpen] = useState(false);
  const [gameTitleInput, setGameTitleInput] = useState('');
  const [gameSubtitleInput, setGameSubtitleInput] = useState('');
  const [gameCurrencyInput, setGameCurrencyInput] = useState('');
  const [gameImageInput, setGameImageInput] = useState('');
  const [gameIconBadgeInput, setGameIconBadgeInput] = useState('');
  const [gameEnabledInput, setGameEnabledInput] = useState(true);

  // New Item Form State
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<'packs' | 'small_diamond'>('packs');
  const [newItemSubLabel, setNewItemSubLabel] = useState('Instant Delivery');
  const [newItemBadge, setNewItemBadge] = useState('');
  const [newItemNote, setNewItemNote] = useState('');
  const [newItemImage, setNewItemImage] = useState('');
  const [newItemIconBadge, setNewItemIconBadge] = useState('💎');
  const [newItemApplyBothServers, setNewItemApplyBothServers] = useState(false);
  const [newItemEnabled, setNewItemEnabled] = useState(true);

  // Package Inline Editor State
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgNameInput, setPkgNameInput] = useState('');
  const [pkgPriceInput, setPkgPriceInput] = useState('');
  const [pkgCategoryInput, setPkgCategoryInput] = useState<'packs' | 'small_diamond'>('packs');
  const [pkgSubLabelInput, setPkgSubLabelInput] = useState('');
  const [pkgBadgeInput, setPkgBadgeInput] = useState('');
  const [pkgNoteInput, setPkgNoteInput] = useState('');
  const [pkgImageInput, setPkgImageInput] = useState('');
  const [pkgIconBadgeInput, setPkgIconBadgeInput] = useState('');
  const [pkgEnabledInput, setPkgEnabledInput] = useState(true);

  // Payment Channels Editor State
  const [addPayOpen, setAddPayOpen] = useState(false);
  const [newPayProvider, setNewPayProvider] = useState('');
  const [newPayShortCode, setNewPayShortCode] = useState('');
  const [newPayNumber, setNewPayNumber] = useState('');
  const [newPayHolder, setNewPayHolder] = useState('');
  const [newPayThemeId, setNewPayThemeId] = useState('emerald');
  const [newPayGuide, setNewPayGuide] = useState('');
  const [newPayEnabled, setNewPayEnabled] = useState(true);

  const [editingPayId, setEditingPayId] = useState<string | null>(null);
  const [confirmDeletePayId, setConfirmDeletePayId] = useState<string | null>(null);
  const [editPayProvider, setEditPayProvider] = useState('');
  const [editPayShortCode, setEditPayShortCode] = useState('');
  const [editPayNumber, setEditPayNumber] = useState('');
  const [editPayHolder, setEditPayHolder] = useState('');
  const [editPayThemeId, setEditPayThemeId] = useState('blue');
  const [editPayGuide, setEditPayGuide] = useState('');
  const [editPayEnabled, setEditPayEnabled] = useState(true);

  // Promo Slides Editor State
  const [addPromoOpen, setAddPromoOpen] = useState(false);
  const [newPromoKicker, setNewPromoKicker] = useState('');
  const [newPromoTitle, setNewPromoTitle] = useState('');
  const [newPromoSubtitle, setNewPromoSubtitle] = useState('');
  const [newPromoActionType, setNewPromoActionType] = useState<'game' | 'recharge' | 'news'>('game');
  const [newPromoTargetGameId, setNewPromoTargetGameId] = useState(
    editableGames[0]?.id || '',
  );
  const [newPromoCtaLabel, setNewPromoCtaLabel] = useState('Top-Up Now');
  const [newPromoImage, setNewPromoImage] = useState(DEFAULT_PROMO_IMAGE);

  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [editPromoKicker, setEditPromoKicker] = useState('');
  const [editPromoTitle, setEditPromoTitle] = useState('');
  const [editPromoSubtitle, setEditPromoSubtitle] = useState('');
  const [editPromoActionType, setEditPromoActionType] = useState<'game' | 'recharge' | 'news'>('game');
  const [editPromoTargetGameId, setEditPromoTargetGameId] = useState('');
  const [editPromoCtaLabel, setEditPromoCtaLabel] = useState('');
  const [editPromoImage, setEditPromoImage] = useState('');

  useEffect(() => {
    setShopNameInput(shopSettings.shopName);
    setShopTaglineInput(shopSettings.shopTagline);
    setShopBioInput(shopSettings.shopBio);
    setShopLogoInput(shopSettings.shopLogo || '');
    setShopBgColorInput(shopSettings.bgColor || BACKGROUND_THEMES[0].color);
    const resolved = resolveSupportContact(shopSettings);
    setSupportPhoneInput(resolved.phone);
    setSupportPhoneEnabled(resolved.phoneEnabled !== false);
    setSupportViberInput(resolved.viber);
    setSupportViberEnabled(resolved.viberEnabled !== false);
    setSupportFbLabelInput(resolved.facebookLabel);
    setSupportFbUrlInput(resolved.facebookUrl);
    setSupportFbEnabled(resolved.facebookEnabled !== false);
    setSupportHoursInput(resolved.hours || SHOP_CONTACT.hours);
    setExtraChannels(resolved.extraChannels || []);
  }, [shopSettings]);

  useEffect(() => {
    if (selectedGame) {
      setGameTitleInput(selectedGame.title);
      setGameSubtitleInput(selectedGame.subtitle);
      setGameCurrencyInput(selectedGame.currencyName);
      setGameImageInput(selectedGame.image || '');
      setGameIconBadgeInput(selectedGame.iconBadge || '');
      setGameEnabledInput(selectedGame.enabled !== false);
    }
  }, [selectedGame]);

  const pendingRechargesCount = useMemo(
    () => recharges.filter((r) => r.status === 'စစ်ဆေးဆဲ').length,
    [recharges],
  );
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'စစ်ဆေးဆဲ').length,
    [orders],
  );

  if (!isOpen) return null;

  const resetPinChangeForm = () => {
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setShowPinFields(false);
    setPinFormError('');
    setPinFormSuccess('');
  };

  const handleClose = () => {
    setUnlocked(false);
    setPinInput('');
    resetPinChangeForm();
    setRejectTarget(null);
    setRejectReasonInput('');
    setPreviewSlipUrl(null);
    setEditingPkgId(null);
    setAddItemOpen(false);
    setEditingGameOpen(false);
    setEditingPayId(null);
    setConfirmDeletePayId(null);
    setAddPayOpen(false);
    setEditingPromoId(null);
    setAddPromoOpen(false);
    onClose();
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const cleanReason = rejectReasonInput.trim();

    if (rejectTarget.type === 'order') {
      await onRejectOrder(rejectTarget.item.id, cleanReason || undefined);
      onNotify(
        cleanReason
          ? `Order ${rejectTarget.item.orderNo} ကို "${cleanReason}" ဖြင့် ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။`
          : `Order ${rejectTarget.item.orderNo} ကို ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။`,
        'warn',
      );
    } else {
      await onRejectRecharge(rejectTarget.item.id, cleanReason || undefined);
      onNotify(
        cleanReason
          ? `${rejectTarget.item.rechargeNo} ကို "${cleanReason}" ဖြင့် ငြင်းပယ်ပြီးပါပြီ။`
          : `${rejectTarget.item.rechargeNo} ကို ငြင်းပယ်ပြီးပါပြီ။`,
        'warn',
      );
    }

    setRejectTarget(null);
    setRejectReasonInput('');
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingPin) return;
    setIsCheckingPin(true);
    try {
      const ok = await onVerifyAdminPin(pinInput.trim());
      if (ok) {
        setUnlocked(true);
        setPinInput('');
        resetPinChangeForm();
        void onRefreshCloud?.();
      } else {
        setPinInput('');
        setUnlocked(false);
        onClose();
        onNotify('Invalid code.', 'error');
      }
    } finally {
      setIsCheckingPin(false);
    }
  };

  const handleOpenPinSection = () => {
    setActiveTab('shop');
    setPinFormError('');
    setPinFormSuccess('');
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        pinSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const inputEl = document.getElementById('current-admin-pin') as HTMLInputElement | null;
        inputEl?.focus();
      }, 60);
    });
  };

  const handleChangeAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdatingPin) return;
    setPinFormError('');
    setPinFormSuccess('');

    const cleanCurrent = currentPinInput.trim();
    const cleanNew = newPinInput.trim();
    const cleanConfirm = confirmPinInput.trim();

    if (!cleanCurrent) {
      setPinFormError('လက်ရှိ Admin PIN / Password ကို ထည့်သွင်းပေးပါ။');
      return;
    }

    setIsUpdatingPin(true);
    try {
      const currentValid = await onVerifyAdminPin(cleanCurrent);
      if (!currentValid) {
        setPinFormError('လက်ရှိ Admin PIN / Password မှားယွင်းနေပါသည်။ ထပ်မံစစ်ဆေးပါ။');
        return;
      }
      if (cleanNew.length < 4) {
        setPinFormError(
          'Admin PIN / Password အသစ်သည် အနည်းဆုံး စာလုံး ၄ လုံး (4+ characters) ရှိရပါမည်။',
        );
        return;
      }
      if (cleanNew !== cleanConfirm) {
        setPinFormError('PIN / Password အသစ် နှင့် အတည်ပြုချက် မတူညီပါ။');
        return;
      }

      await onUpdateAdminPin(cleanNew);
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
      setShowPinFields(false);
      const successMsg = 'Admin PIN / Password အသစ်ကို ပြောင်းလဲသိမ်းဆည်းပြီးပါပြီ။';
      setPinFormSuccess(successMsg);
      onNotify(successMsg, 'success');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const handleSaveShopInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopNameInput.trim()) {
      onNotify('ဆိုင်နာမည် ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    onUpdateShopSettings({
      shopName: shopNameInput.trim(),
      shopTagline: shopTaglineInput.trim() || 'Game Top-Up Store',
      shopBio: shopBioInput.trim() || 'Instant Delivery · 24/7 MMK Top-Up',
      shopLogo: shopLogoInput.trim() || undefined,
      bgColor: shopBgColorInput || BACKGROUND_THEMES[0].color,
    });
    onNotify('Shop Logo, Theme, Name နှင့် Bio ကို သိမ်းဆည်းပြီးပါပြီ။', 'success');
  };

  const handleSaveSupportContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = supportPhoneInput.trim();
    const cleanViber = supportViberInput.trim();
    const cleanFbLabel = supportFbLabelInput.trim();
    const rawFbUrl = supportFbUrlInput.trim();
    const safeFbUrl = rawFbUrl
      ? sanitizeExternalUrl(rawFbUrl)
      : SHOP_CONTACT.facebookUrl;

    if (supportPhoneEnabled && !cleanPhone) {
      onNotify('Phone Hotline နံပါတ် ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    if (supportViberEnabled && !cleanViber) {
      onNotify('Viber Support နံပါတ် သို့မဟုတ် Link ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    if (supportFbEnabled && (!cleanFbLabel || !safeFbUrl)) {
      onNotify(
        'Facebook Page နာမည် နှင့် မှန်ကန်သော URL Link (https://...) ထည့်သွင်းပေးပါ။',
        'warn',
      );
      return;
    }

    onUpdateShopSettings({
      supportContact: {
        phone: cleanPhone || SHOP_CONTACT.phone,
        phoneEnabled: supportPhoneEnabled,
        viber: cleanViber || SHOP_CONTACT.viber,
        viberEnabled: supportViberEnabled,
        facebookLabel: cleanFbLabel || shopSettings.shopName || SHOP_CONTACT.facebookLabel,
        facebookUrl: safeFbUrl || SHOP_CONTACT.facebookUrl,
        facebookEnabled: supportFbEnabled,
        hours: supportHoursInput.trim() || SHOP_CONTACT.hours,
        extraChannels,
      },
    });
    onNotify(
      'Customer Support & Contact အချက်အလက်များကို သိမ်းဆည်းပြီးပါပြီ။',
      'success',
    );
  };

  const handleAddExtraSupportChannel = () => {
    const label = newChannelLabel.trim();
    const value = newChannelValue.trim();
    const rawUrl = newChannelUrl.trim();
    if (!label || !value) {
      onNotify('Channel နာမည် နှင့် ဆက်သွယ်ရန် ID/နံပါတ် ထည့်သွင်းပါ။', 'warn');
      return;
    }
    if (rawUrl && !sanitizeExternalUrl(rawUrl)) {
      onNotify('URL Link ပုံစံ မမှန်ကန်ပါ (https://... ဖြင့်ထည့်ပါ)။', 'warn');
      return;
    }

    const nextChannels: CustomSupportChannel[] = [
      ...extraChannels,
      {
        id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        value,
        url: rawUrl ? sanitizeExternalUrl(rawUrl) : undefined,
        enabled: true,
      },
    ];
    setExtraChannels(nextChannels);
    setNewChannelLabel('');
    setNewChannelValue('');
    setNewChannelUrl('');
    onUpdateShopSettings({
      supportContact: {
        phone: supportPhoneInput.trim() || SHOP_CONTACT.phone,
        phoneEnabled: supportPhoneEnabled,
        viber: supportViberInput.trim() || SHOP_CONTACT.viber,
        viberEnabled: supportViberEnabled,
        facebookLabel:
          supportFbLabelInput.trim() ||
          shopSettings.shopName ||
          SHOP_CONTACT.facebookLabel,
        facebookUrl:
          sanitizeExternalUrl(supportFbUrlInput) || SHOP_CONTACT.facebookUrl,
        facebookEnabled: supportFbEnabled,
        hours: supportHoursInput.trim() || SHOP_CONTACT.hours,
        extraChannels: nextChannels,
      },
    });
    onNotify(`${label} Support Channel အသစ်ထည့်သွင်းပြီးပါပြီ။`, 'success');
  };

  const handleResetSupportDefaults = () => {
    const defaults = {
      phone: SHOP_CONTACT.phone,
      phoneEnabled: true,
      viber: SHOP_CONTACT.viber,
      viberEnabled: true,
      facebookLabel: SHOP_CONTACT.facebookLabel,
      facebookUrl: SHOP_CONTACT.facebookUrl,
      facebookEnabled: true,
      hours: SHOP_CONTACT.hours,
      extraChannels: [] as CustomSupportChannel[],
    };
    setSupportPhoneInput(defaults.phone);
    setSupportPhoneEnabled(true);
    setSupportViberInput(defaults.viber);
    setSupportViberEnabled(true);
    setSupportFbLabelInput(defaults.facebookLabel);
    setSupportFbUrlInput(defaults.facebookUrl);
    setSupportFbEnabled(true);
    setSupportHoursInput(defaults.hours);
    setExtraChannels([]);
    onUpdateShopSettings({ supportContact: defaults });
    onNotify('Support Contact များကို မူလအတိုင်း ပြန်လည်သတ်မှတ်ပြီးပါပြီ။', 'info');
  };

  const handleShopLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Image ဖိုင် (PNG/JPG/WebP) သာ ရွေးချယ်ပါ။', 'warn');
      return;
    }
    setIsUploadingLogo(true);
    try {
      const logoDataUrl = await compressLogoToDataUrl(file, 128);
      let finalLogoUrl = logoDataUrl;
      if (isSupabaseConfigured) {
        try {
          const blob = await dataUrlToBlob(logoDataUrl);
          const uploaded = await uploadReceiptToStorage(blob, {
            folder: 'logos',
            fileName: file.name,
          });
          finalLogoUrl = uploaded.publicUrl;
        } catch {
          // Fall back to compressed 128x128 data URL if Storage upload fails
        }
      }
      setShopLogoInput(finalLogoUrl);
      onUpdateShopSettings({ shopLogo: finalLogoUrl });
      onNotify('Shop Logo ကို 128×128px ဖြင့် ပြောင်းလဲသိမ်းဆည်းပြီးပါပြီ။', 'success');
    } catch {
      onNotify('Logo ပုံဖတ်ရှုရာတွင် အမှားဖြစ်ပေါ်ပါသည်။', 'error');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleSaveGameDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGame) return;
    const cleanTitle = gameTitleInput.trim();
    if (!cleanTitle) {
      onNotify('ဂိမ်းနာမည် ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    onUpdateGame(selectedGame.id, {
      title: cleanTitle,
      shortTitle: cleanTitle,
      subtitle: gameSubtitleInput.trim() || 'Top-Up',
      currencyName: gameCurrencyInput.trim() || 'Coins',
      image: gameImageInput.trim() || undefined,
      iconBadge: gameIconBadgeInput.trim() || undefined,
      enabled: gameEnabledInput,
      isPlaceholder: false,
    });
    setEditingGameOpen(false);
    onNotify(`${cleanTitle} အချက်အလက်များကို Update လုပ်ပြီးပါပြီ။`, 'success');
  };

  const handleCreateGameSlot = (asBlankSlot: boolean) => {
    const created = onAddGameSlot({
      title: asBlankSlot ? undefined : 'New Custom Game',
      asBlankSlot,
    });
    setSelectedGameId(created.id);
    setEditingGameOpen(true);
    onNotify(
      asBlankSlot
        ? 'Game နေရာလွတ် (Blank Slot) အသစ်ထည့်ပြီးပါပြီ။'
        : 'Game အသစ်ထည့်သွင်းပြီးပါပြီ။',
      'success',
    );
  };

  const startEditPackage = (pkg: GamePackage) => {
    setEditingPkgId(pkg.id);
    setPkgNameInput(pkg.name);
    setPkgPriceInput(String(pkg.priceMmk));
    setPkgCategoryInput(pkg.category);
    setPkgSubLabelInput(pkg.subLabel || '');
    setPkgBadgeInput(pkg.badgeText || (pkg.popular ? 'Hot' : ''));
    setPkgNoteInput(pkg.customNote || '');
    setPkgImageInput(pkg.image || '');
    setPkgIconBadgeInput(pkg.iconBadge || '');
    setPkgEnabledInput(pkg.enabled !== false);
  };

  const handleSavePackageEdit = (pkgId: string) => {
    if (!selectedGame) return;
    const price = Number(pkgPriceInput.replace(/[^0-9]/g, ''));
    if (!pkgNameInput.trim()) {
      onNotify('Item နာမည် ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    onUpdatePackage(selectedGame.id, selectedServer, pkgId, {
      name: pkgNameInput.trim(),
      priceMmk: Number.isFinite(price) ? price : 0,
      category: pkgCategoryInput,
      subLabel: pkgSubLabelInput.trim() || undefined,
      badgeText: pkgBadgeInput.trim() || undefined,
      popular: pkgBadgeInput.trim().toLowerCase() === 'hot',
      customNote: pkgNoteInput.trim() || undefined,
      image: pkgImageInput.trim() || undefined,
      iconBadge: pkgIconBadgeInput.trim() || undefined,
      enabled: pkgEnabledInput,
      isPlaceholder: !pkgEnabledInput && price === 0,
    });
    setEditingPkgId(null);
    onNotify('Item စျေးနှုန်းနှင့် ပုံကို သိမ်းဆည်းပြီးပါပြီ။', 'success');
  };

  const handleAddNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGame) return;
    const price = Number(newItemPrice.replace(/[^0-9]/g, ''));
    if (!newItemName.trim()) {
      onNotify('Item နာမည် ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    if (!price || price < 0) {
      onNotify('MMK စျေးနှုန်း မှန်ကန်စွာ ထည့်သွင်းပါ။', 'warn');
      return;
    }

    const targets: ServerRegion[] = newItemApplyBothServers
      ? ['Global', 'Myanmar']
      : [selectedServer];

    onAddPackage(selectedGame.id, targets, {
      name: newItemName.trim(),
      priceMmk: price,
      category: newItemCategory,
      subLabel: newItemSubLabel.trim() || 'Instant Delivery',
      instantDelivery: true,
      popular: newItemBadge.trim().toLowerCase() === 'hot',
      badgeText: newItemBadge.trim() || undefined,
      customNote: newItemNote.trim() || undefined,
      image: newItemImage.trim() || undefined,
      iconBadge: newItemIconBadge.trim() || undefined,
      enabled: newItemEnabled,
      isPlaceholder: false,
    });

    setNewItemName('');
    setNewItemPrice('');
    setNewItemBadge('');
    setNewItemNote('');
    setNewItemImage('');
    setAddItemOpen(false);
    onNotify(
      `${selectedGame.title} ထဲသို့ Item အသစ်ထည့်သွင်းပြီးပါပြီ။`,
      'success',
    );
  };

  const handleImageFileUpload = async (
    file: File | undefined,
    onLoaded: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Image ဖိုင် (PNG/JPG) သာ ရွေးချယ်ပါ။', 'warn');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file, 420);
      onLoaded(dataUrl);
      onNotify('ပုံ Upload တင်ပြီးပါပြီ။', 'success');
    } catch {
      onNotify('ပုံဖတ်ရှုရာတွင် အမှားဖြစ်ပေါ်ပါသည်။', 'error');
    }
  };

  const resolveThemeId = (brandBg: string, brandText: string) => {
    const found = PAYMENT_THEME_PRESETS.find(
      (p) => p.brandBg === brandBg && p.brandText === brandText,
    );
    return found?.id || 'blue';
  };

  const startEditPayment = (acc: PaymentAccount) => {
    setEditingPayId(acc.id);
    setEditPayProvider(acc.provider);
    setEditPayShortCode(acc.shortCode);
    setEditPayNumber(acc.accountNumber);
    setEditPayHolder(acc.accountName);
    setEditPayThemeId(resolveThemeId(acc.brandBg, acc.brandText));
    setEditPayGuide((acc.guideSteps || []).join('\n'));
    setEditPayEnabled(acc.enabled !== false);
  };

  const handleSavePaymentEdit = (id: string) => {
    const provider = editPayProvider.trim();
    const accountNumber = editPayNumber.trim();
    const accountName = editPayHolder.trim();
    if (!provider || !accountNumber || !accountName) {
      onNotify(
        'Payment နာမည်၊ အကောင့်နံပါတ် နှင့် ငွေလွှဲနာမည် တို့ကို ပြည့်စုံစွာ ဖြည့်ပါ။',
        'warn',
      );
      return;
    }
    const theme =
      PAYMENT_THEME_PRESETS.find((t) => t.id === editPayThemeId) ||
      PAYMENT_THEME_PRESETS[0];
    const parsedSteps = editPayGuide
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const guideSteps =
      parsedSteps.length > 0
        ? parsedSteps
        : [
            `${provider} App ကိုဖွင့်ပြီး ${accountNumber} (${accountName}) သို့ လွှဲပေးပါ။`,
            'ငွေလွှဲပြေစာ Screenshot ကို Upload တင်ပြီး Submit နှိပ်ပါ။',
          ];

    onUpdatePaymentAccount(id, {
      provider,
      shortCode: editPayShortCode.trim() || provider.slice(0, 5),
      accountNumber,
      accountName,
      brandBg: theme.brandBg,
      brandText: theme.brandText,
      guideSteps,
      enabled: editPayEnabled,
    });
    setEditingPayId(null);
    onNotify(`${provider} အချက်အလက်များကို Update လုပ်ပြီးပါပြီ။`, 'success');
  };

  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const provider = newPayProvider.trim();
    const accountNumber = newPayNumber.trim();
    const accountName = newPayHolder.trim();
    if (!provider || !accountNumber || !accountName) {
      onNotify(
        'Payment နာမည်၊ ဖုန်း/အကောင့်နံပါတ် နှင့် ငွေလွှဲနာမည် ထည့်သွင်းပေးပါ။',
        'warn',
      );
      return;
    }
    const theme =
      PAYMENT_THEME_PRESETS.find((t) => t.id === newPayThemeId) ||
      PAYMENT_THEME_PRESETS[0];
    const parsedSteps = newPayGuide
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const guideSteps =
      parsedSteps.length > 0
        ? parsedSteps
        : [
            `${provider} ကိုဖွင့်ပြီး "Transfer" ကို နှိပ်ပါ။`,
            `${accountNumber} (${accountName}) သို့ ဖြည့်သွင်းလိုသော MMK ပမာဏကို လွှဲပေးပါ။`,
            'ငွေလွှဲပြေစာ Screenshot ပုံကို Upload တင်ပြီး Submit ပြုလုပ်ပါ။',
          ];

    onAddPaymentAccount({
      provider,
      shortCode: newPayShortCode.trim() || provider.slice(0, 5),
      accountNumber,
      accountName,
      brandBg: theme.brandBg,
      brandText: theme.brandText,
      guideSteps,
      enabled: newPayEnabled,
    });

    setNewPayProvider('');
    setNewPayShortCode('');
    setNewPayNumber('');
    setNewPayHolder('');
    setNewPayGuide('');
    setNewPayEnabled(true);
    setAddPayOpen(false);
    onNotify(`${provider} Payment Channel အသစ်ထည့်သွင်းပြီးပါပြီ။`, 'success');
  };

  const startEditPromo = (slide: PromoSlide) => {
    setEditingPromoId(slide.id);
    setEditPromoKicker(slide.kicker);
    setEditPromoTitle(slide.title);
    setEditPromoSubtitle(slide.subtitle);
    setEditPromoActionType(slide.actionType);
    setEditPromoTargetGameId(slide.targetGameId || editableGames[0]?.id || '');
    setEditPromoCtaLabel(slide.ctaLabel);
    setEditPromoImage(slide.image || DEFAULT_PROMO_IMAGE);
  };

  const handleSavePromoEdit = (id: string) => {
    if (!editPromoTitle.trim()) {
      onNotify('Promotion Headline Title ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    onUpdatePromoSlide(id, {
      kicker: editPromoKicker.trim() || 'Special Promotion',
      title: editPromoTitle.trim(),
      subtitle: editPromoSubtitle.trim(),
      actionType: editPromoActionType,
      targetGameId:
        editPromoActionType === 'game'
          ? editPromoTargetGameId || editableGames[0]?.id
          : undefined,
      ctaLabel: editPromoCtaLabel.trim() || 'Top-Up Now',
      image: editPromoImage.trim() || undefined,
    });
    setEditingPromoId(null);
    onNotify('Promotion Banner ကို Update လုပ်ပြီးပါပြီ။', 'success');
  };

  const handleAddPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoTitle.trim()) {
      onNotify('Promotion Headline Title ထည့်သွင်းပေးပါ။', 'warn');
      return;
    }
    onAddPromoSlide({
      kicker: newPromoKicker.trim() || 'Special Promotion',
      title: newPromoTitle.trim(),
      subtitle: newPromoSubtitle.trim(),
      actionType: newPromoActionType,
      targetGameId:
        newPromoActionType === 'game'
          ? newPromoTargetGameId || editableGames[0]?.id
          : undefined,
      ctaLabel: newPromoCtaLabel.trim() || 'Top-Up Now',
      image: newPromoImage.trim() || DEFAULT_PROMO_IMAGE,
    });
    setNewPromoKicker('');
    setNewPromoTitle('');
    setNewPromoSubtitle('');
    setNewPromoCtaLabel('Top-Up Now');
    setNewPromoImage(DEFAULT_PROMO_IMAGE);
    setAddPromoOpen(false);
    onNotify('Promotion Slide အသစ်ထည့်သွင်းပြီးပါပြီ။', 'success');
  };

  const currentServerPackages = selectedGame
    ? selectedGame.packages[selectedServer] || []
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        className={`w-full max-w-[430px] ${
          unlocked ? 'sm:max-w-2xl' : 'sm:max-w-sm'
        } bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col`}
      >
        <div className="sm:hidden w-10 h-1.5 bg-[#e8cfa0] rounded-full mx-auto mt-2.5" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#292012] text-[#fbbf24] flex items-center justify-center shrink-0">
              {unlocked ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="admin-modal-title"
                className="text-sm font-bold text-[#292012] truncate"
              >
                {unlocked ? 'Shop Owner Workspace' : 'Verification'}
              </h2>
              <p className="text-[11px] text-[#786446] truncate">
                {unlocked
                  ? 'Approvals · Payments · Items & Slots · Shop Bio'
                  : 'Enter access code'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {unlocked && (
              <>
                {isSupabaseConfigured && onRefreshCloud && (
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={async () => {
                      const ok = await onRefreshCloud();
                      onNotify(
                        ok ? 'Cloud data synced.' : 'Unable to reach Supabase right now.',
                        ok ? 'success' : 'warn',
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ecfdf5] border border-emerald-200 text-[11px] font-bold text-[#15803d] hover:bg-emerald-100 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isSyncingCloud ? 'animate-spin' : ''}`}
                    />
                    <span>{isSyncingCloud ? 'Syncing' : 'Sync'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenPinSection}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef3c7] border border-[#e8cfa0] text-[11px] font-bold text-[#b45309] hover:bg-[#fde68a] cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>Change PIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlocked(false);
                    setPinInput('');
                    resetPinChangeForm();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3 h-3" />
                  <span>Lock</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!unlocked ? (
          /* Discreet Neutral Code Gate */
          <form onSubmit={handleUnlock} className="p-4 space-y-3.5">
            <div>
              <label
                htmlFor="access-code-input"
                className="block text-[11px] font-bold text-[#786446] mb-1"
              >
                Code
              </label>
              <input
                id="access-code-input"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e8cfa0] font-mono-num text-sm font-bold tracking-widest text-[#292012] outline-none focus:border-[#d97706]"
              />
            </div>

            <button
              type="submit"
              disabled={isCheckingPin}
              className="w-full h-11 rounded-xl bg-[#292012] text-[#fef3c7] text-xs font-bold hover:bg-[#3f311c] cursor-pointer disabled:opacity-60"
            >
              {isCheckingPin ? 'Checking...' : 'Continue'}
            </button>
          </form>
        ) : (
          /* Unlocked Admin Workspace */
          <div className="p-4 overflow-y-auto space-y-3.5">
            {/* 6-Tab Workspace Navigation */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-white border border-[#f3e4c3] rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('recharges')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'recharges'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <WalletCards className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Recharges ({pendingRechargesCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'orders'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Orders ({pendingOrdersCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'catalog'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Items</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'payments'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Payments ({paymentAccounts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('promos')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'promos'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Promos ({promoSlides.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('shop')}
                className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  activeTab === 'shop'
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Shop Info</span>
              </button>
            </div>

            {/* TAB 1: RECHARGES */}
            {activeTab === 'recharges' && (
              recharges.length === 0 ? (
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-6 text-center text-xs text-[#786446]">
                  Recharge တင်သွင်းမှု မရှိသေးပါ။
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recharges.map((item) => {
                    const isConfirmed = item.status === 'အတည်ပြုပြီး';
                    const isRejected = item.status === 'ပယ်ဖျက်ပြီး';
                    const isPending = !isConfirmed && !isRejected;

                    return (
                      <div
                        key={item.id}
                        className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {item.screenshotPreview && (
                              <button
                                type="button"
                                onClick={() => setPreviewSlipUrl(item.screenshotPreview || null)}
                                className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#e8cfa0] shrink-0 group cursor-pointer"
                                title="View payment slip"
                              >
                                <img
                                  src={item.screenshotPreview}
                                  alt={`Slip ${item.rechargeNo}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                  <Eye className="w-4 h-4" />
                                </span>
                              </button>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#292012] font-mono-num">
                                {item.rechargeNo} · {item.provider}
                              </div>
                              <div className="font-mono-num text-sm font-extrabold text-[#d97706]">
                                +{formatMmk(item.amountMmk)}
                              </div>
                              <div className="font-mono-num text-[10px] text-[#9c8665]">
                                {item.createdAt}
                                {item.userName ? ` · ${item.userName}` : ''}
                                {item.userPhone ? ` (${item.userPhone})` : ''}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 ${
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
                        </div>

                        {isRejected && item.adminNote && (
                          <div className="rounded-xl bg-red-50/70 border border-red-200 px-3 py-2 text-[11px] text-red-700">
                            <span className="font-bold">Admin မှတ်ချက်: </span>
                            <span>{item.adminNote}</span>
                          </div>
                        )}

                        {isPending && (
                          <div className="pt-2 border-t border-[#f3e4c3] flex items-center justify-end gap-2">
                            {item.screenshotPreview && (
                              <button
                                type="button"
                                onClick={() => setPreviewSlipUrl(item.screenshotPreview || null)}
                                className="px-3 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#292012] cursor-pointer mr-auto"
                              >
                                View Slip
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReasonInput('');
                                setRejectTarget({ type: 'recharge', item });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold hover:bg-red-100 cursor-pointer"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onApproveRecharge(item.id);
                                onNotify(
                                  `${item.rechargeNo} (${formatMmk(item.amountMmk)}) ကို အတည်ပြုပြီး Wallet ထဲသို့ ထည့်သွင်းပြီးပါပြီ။`,
                                  'success',
                                );
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-[11px] font-bold hover:brightness-105 cursor-pointer"
                            >
                              Verify &amp; Credit
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* TAB 2: ORDERS */}
            {activeTab === 'orders' && (
              orders.length === 0 ? (
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-6 text-center text-xs text-[#786446]">
                  Order မှတ်တမ်း မရှိသေးပါ။
                </div>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((order) => {
                    const isConfirmed = order.status === 'အတည်ပြုပြီး';
                    const isRejected = order.status === 'ပယ်ဖျက်ပြီး';
                    const isPending = !isConfirmed && !isRejected;

                    return (
                      <div
                        key={order.id}
                        className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono-num text-xs font-extrabold text-[#292012]">
                              {order.orderNo} · {order.gameTitle}
                            </div>
                            <div className="text-xs font-semibold text-[#292012] mt-0.5">
                              {order.packageName} × {order.quantity} ({order.serverRegion})
                            </div>
                            <div className="font-mono-num text-[11px] text-[#786446] mt-0.5">
                              ID: {order.gameUserId}
                              {order.gameServerId ? ` (${order.gameServerId})` : ''} ·{' '}
                              <span className="font-bold text-[#d97706]">
                                {formatMmk(order.totalPriceMmk)}
                              </span>
                            </div>
                            <div className="font-mono-num text-[10px] text-[#9c8665] mt-0.5">
                              {order.createdAt}
                              {order.userName ? ` · ${order.userName}` : ''}
                              {order.userPhone ? ` (${order.userPhone})` : ''}
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 ${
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
                            <span>{order.status}</span>
                          </span>
                        </div>

                        {isRejected && order.adminNote && (
                          <div className="rounded-xl bg-red-50/70 border border-red-200 px-3 py-2 text-[11px] text-red-700">
                            <span className="font-bold">Admin မှတ်ချက်: </span>
                            <span>{order.adminNote}</span>
                          </div>
                        )}

                        {isPending && (
                          <div className="pt-2 border-t border-[#f3e4c3] flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReasonInput('');
                                setRejectTarget({ type: 'order', item: order });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold hover:bg-red-100 cursor-pointer"
                            >
                              Reject &amp; Refund
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onApproveOrder(order.id);
                                onNotify(
                                  `Order ${order.orderNo} ကို အတည်ပြုပြီးပါပြီ။`,
                                  'success',
                                );
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-[#15803d] text-white text-[11px] font-bold hover:bg-[#166534] cursor-pointer"
                            >
                              Approve Order
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* TAB 3: CATALOG & EXTRA SLOTS */}
            {activeTab === 'catalog' && selectedGame && (
              <div className="space-y-3">
                {/* Game Selector + Add Game Slot */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#292012]">
                      Select Game (ဂိမ်းရွေးချယ်ရန်)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCreateGameSlot(true)}
                        className="px-2.5 py-1 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer"
                      >
                        + Blank Game Slot
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCreateGameSlot(false)}
                        className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[11px] font-bold text-[#b45309] hover:bg-[#fde68a] cursor-pointer"
                      >
                        + New Game
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {editableGames.map((g) => {
                      const active = g.id === selectedGame.id;
                      const isDraft = g.enabled === false;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGameId(g.id);
                            setEditingPkgId(null);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#292012] text-[#fef3c7]'
                              : 'bg-[#fffaf0] text-[#786446] border border-[#f3e4c3] hover:text-[#292012]'
                          }`}
                        >
                          {g.title}
                          {isDraft ? ' (Draft)' : ''}
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Game Card Summary + Edit Toggle */}
                  <div className="pt-2 border-t border-[#f3e4c3] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] overflow-hidden flex items-center justify-center shrink-0">
                        {selectedGame.image ? (
                          <img
                            src={selectedGame.image}
                            alt={selectedGame.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-bold text-[#d97706]">
                            {selectedGame.iconBadge || '🎮'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#292012] truncate">
                          {selectedGame.title}
                        </div>
                        <div className="text-[11px] text-[#786446] truncate">
                          {selectedGame.subtitle} · {selectedGame.enabled === false ? 'Hidden Draft' : 'Visible'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingGameOpen((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{editingGameOpen ? 'Close' : 'Edit Game'}</span>
                    </button>
                  </div>

                  {/* Game Editor Form */}
                  {editingGameOpen && (
                    <form
                      onSubmit={handleSaveGameDetails}
                      className="pt-2.5 border-t border-[#f3e4c3] space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Game Title
                          </label>
                          <input
                            type="text"
                            value={gameTitleInput}
                            onChange={(e) => setGameTitleInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Subtitle
                          </label>
                          <input
                            type="text"
                            value={gameSubtitleInput}
                            onChange={(e) => setGameSubtitleInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Currency Name
                          </label>
                          <input
                            type="text"
                            value={gameCurrencyInput}
                            onChange={(e) => setGameCurrencyInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Image URL or Upload
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={gameImageInput}
                              onChange={(e) => setGameImageInput(e.target.value)}
                              placeholder="https://... or upload"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                            />
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageFileUpload(e.target.files?.[0], (url) =>
                                    setGameImageInput(url),
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Custom Icon / Monogram (if no image)
                          </label>
                          <input
                            type="text"
                            value={gameIconBadgeInput}
                            onChange={(e) => setGameIconBadgeInput(e.target.value)}
                            placeholder="e.g. 🎮 or ML"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-[#292012] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={gameEnabledInput}
                            onChange={(e) => setGameEnabledInput(e.target.checked)}
                            className="w-4 h-4 accent-[#d97706]"
                          />
                          <span>Visible on Storefront (Active)</span>
                        </label>

                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save Game</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Server Toggle + Add Item & Extra Blank Slots Actions */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#fffaf0] border border-[#f3e4c3] rounded-xl">
                      {(['Global', 'Myanmar'] as ServerRegion[]).map((srv) => (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => {
                            setSelectedServer(srv);
                            setEditingPkgId(null);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            selectedServer === srv
                              ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white'
                              : 'text-[#786446]'
                          }`}
                        >
                          {srv}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onAddBlankPackageSlots(selectedGame.id, selectedServer, 1);
                          onNotify('နေရာလွတ် (Blank Slot) ၁ ခု ထည့်သွင်းပြီးပါပြီ။', 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer"
                      >
                        +1 Blank Slot (နေရာလွတ်)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddBlankPackageSlots(selectedGame.id, selectedServer, 3);
                          onNotify('Extra Slots ၃ ခု ထည့်သွင်းပြီးပါပြီ။', 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer"
                      >
                        +3 Extra Slots
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddItemOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add New Item</span>
                      </button>
                    </div>
                  </div>

                  {/* Add New Item Form */}
                  {addItemOpen && (
                    <form
                      onSubmit={handleAddNewItem}
                      className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#292012]">
                          New Game Item ({selectedGame.title} · {selectedServer})
                        </span>
                        <button
                          type="button"
                          onClick={() => setAddItemOpen(false)}
                          className="text-[11px] font-bold text-[#786446] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Item Name
                          </label>
                          <input
                            type="text"
                            value={newItemName}
                            onChange={(e) => setNewItemName(e.target.value)}
                            placeholder="e.g. 500 Diamonds"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Price (MMK)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={newItemPrice}
                            onChange={(e) => setNewItemPrice(e.target.value)}
                            placeholder="e.g. 25000"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] font-mono-num text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Category
                          </label>
                          <select
                            value={newItemCategory}
                            onChange={(e) =>
                              setNewItemCategory(e.target.value as 'packs' | 'small_diamond')
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                          >
                            <option value="packs">Packs</option>
                            <option value="small_diamond">Small Diamond</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Delivery / SubLabel
                          </label>
                          <input
                            type="text"
                            value={newItemSubLabel}
                            onChange={(e) => setNewItemSubLabel(e.target.value)}
                            placeholder="Instant Delivery"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Badge Tag (Optional)
                          </label>
                          <input
                            type="text"
                            value={newItemBadge}
                            onChange={(e) => setNewItemBadge(e.target.value)}
                            placeholder="Hot, New, Promo"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Custom Note / Extra Field
                          </label>
                          <input
                            type="text"
                            value={newItemNote}
                            onChange={(e) => setNewItemNote(e.target.value)}
                            placeholder="Extra details..."
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Item Image (URL or Upload)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={newItemImage}
                              onChange={(e) => setNewItemImage(e.target.value)}
                              placeholder="https://... or upload"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                            />
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageFileUpload(e.target.files?.[0], (url) =>
                                    setNewItemImage(url),
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Icon / Monogram Badge
                          </label>
                          <input
                            type="text"
                            value={newItemIconBadge}
                            onChange={(e) => setNewItemIconBadge(e.target.value)}
                            placeholder="💎 or WDP"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#292012]">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newItemApplyBothServers}
                              onChange={(e) =>
                                setNewItemApplyBothServers(e.target.checked)
                              }
                              className="w-3.5 h-3.5 accent-[#d97706]"
                            />
                            <span>Add to both Global &amp; Myanmar</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newItemEnabled}
                              onChange={(e) => setNewItemEnabled(e.target.checked)}
                              className="w-3.5 h-3.5 accent-[#d97706]"
                            />
                            <span>Active (Show immediately)</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                        >
                          Create Item
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Items & Extra Slots List */}
                <div className="space-y-2">
                  {currentServerPackages.length === 0 ? (
                    <div className="bg-white border border-[#f3e4c3] rounded-2xl p-6 text-center text-xs text-[#786446]">
                      {selectedGame.title} ({selectedServer}) တွင် Item မရှိသေးပါ။
                      အပေါ်မှ Add New Item သို့မဟုတ် Blank Slot ထည့်သွင်းနိုင်ပါသည်။
                    </div>
                  ) : (
                    currentServerPackages.map((pkg) => {
                      const isEditing = editingPkgId === pkg.id;
                      const isDraft = pkg.enabled === false;
                      return (
                        <div
                          key={pkg.id}
                          className={`bg-white border rounded-2xl p-3 space-y-2.5 ${
                            isDraft ? 'border-dashed border-[#e8cfa0] bg-[#fffaf0]/60' : 'border-[#f3e4c3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-[#fffaf0] border border-[#f3e4c3] overflow-hidden flex items-center justify-center shrink-0">
                                {pkg.image ? (
                                  <img
                                    src={pkg.image}
                                    alt={pkg.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-sm font-bold text-[#d97706]">
                                    {pkg.iconBadge || '💎'}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#292012] truncate">
                                    {pkg.name}
                                  </span>
                                  {isDraft && (
                                    <span className="text-[10px] font-bold text-[#b45309] shrink-0">
                                      (Blank/Draft)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#786446] flex items-center gap-1.5">
                                  <span className="font-mono-num font-bold text-[#d97706]">
                                    {formatMmk(pkg.priceMmk)}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {pkg.category === 'packs' ? 'Packs' : 'Small Diamond'}
                                  </span>
                                  {pkg.badgeText && (
                                    <>
                                      <span>·</span>
                                      <span className="font-semibold text-[#b45309]">
                                        {pkg.badgeText}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? setEditingPkgId(null)
                                    : startEditPackage(pkg)
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${pkg.name}`}
                                onClick={() => {
                                  onDeletePackage(selectedGame.id, selectedServer, pkg.id);
                                  onNotify(`${pkg.name} ကို ဖျက်ပြီးပါပြီ။`, 'info');
                                }}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9c8665] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2.5 border-t border-[#f3e4c3] space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Item Name
                                  </label>
                                  <input
                                    type="text"
                                    value={pkgNameInput}
                                    onChange={(e) => setPkgNameInput(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Price (MMK)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={pkgPriceInput}
                                    onChange={(e) => setPkgPriceInput(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Category
                                  </label>
                                  <select
                                    value={pkgCategoryInput}
                                    onChange={(e) =>
                                      setPkgCategoryInput(
                                        e.target.value as 'packs' | 'small_diamond',
                                      )
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                                  >
                                    <option value="packs">Packs</option>
                                    <option value="small_diamond">Small Diamond</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Delivery / SubLabel
                                  </label>
                                  <input
                                    type="text"
                                    value={pkgSubLabelInput}
                                    onChange={(e) => setPkgSubLabelInput(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Badge Tag
                                  </label>
                                  <input
                                    type="text"
                                    value={pkgBadgeInput}
                                    onChange={(e) => setPkgBadgeInput(e.target.value)}
                                    placeholder="Hot, New, Slot"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Custom Note / Extra Field
                                  </label>
                                  <input
                                    type="text"
                                    value={pkgNoteInput}
                                    onChange={(e) => setPkgNoteInput(e.target.value)}
                                    placeholder="Optional extra note"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Image (URL or Upload)
                                  </label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={pkgImageInput}
                                      onChange={(e) => setPkgImageInput(e.target.value)}
                                      placeholder="https://... or upload"
                                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                    />
                                    <label className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                                      <ImagePlus className="w-3.5 h-3.5" />
                                      <span>Upload</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) =>
                                          handleImageFileUpload(e.target.files?.[0], (url) =>
                                            setPkgImageInput(url),
                                          )
                                        }
                                      />
                                    </label>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Icon / Monogram Badge
                                  </label>
                                  <input
                                    type="text"
                                    value={pkgIconBadgeInput}
                                    onChange={(e) => setPkgIconBadgeInput(e.target.value)}
                                    placeholder="💎 or WDP"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#292012] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={pkgEnabledInput}
                                    onChange={(e) => setPkgEnabledInput(e.target.checked)}
                                    className="w-4 h-4 accent-[#d97706]"
                                  />
                                  <span>Visible to Customers (Active)</span>
                                </label>

                                <button
                                  type="button"
                                  onClick={() => handleSavePackageEdit(pkg.id)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>Save Item</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: PAYMENT CHANNELS MANAGER */}
            {activeTab === 'payments' && (
              <div className="space-y-3">
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#292012]">
                        Payment Methods (ငွေပေးချေမှု နည်းလမ်းများ)
                      </h3>
                      <p className="text-[11px] text-[#786446] mt-0.5">
                        KBZ Pay, WAVEPAY, AYA Bank အပါအဝင် မည်သည့် Payment ကိုမဆို ပြင်ဆင်/ဖျက်သိမ်း/အသစ်ထည့်နိုင်ပါသည်။
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeletePayId(null);
                          setEditingPayId(null);
                          onRestoreDefaultPaymentAccounts();
                          onNotify('Default Payment Methods များကို ပြန်လည်ထည့်သွင်းပြီးပါပြီ။', 'info');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[#786446] hover:text-[#292012] text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore Defaults</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddPayOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{addPayOpen ? 'Close Form' : 'Add Payment Method'}</span>
                      </button>
                    </div>
                  </div>

                  {/* + Add Payment Method Form */}
                  {addPayOpen && (
                    <form
                      onSubmit={handleAddPayment}
                      className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#292012]">
                          + Add Payment Method (ပေးအသစ်ထည့်ရန်)
                        </span>
                        <button
                          type="button"
                          onClick={() => setAddPayOpen(false)}
                          className="text-[11px] font-bold text-[#786446] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Payment Method Name
                          </label>
                          <input
                            type="text"
                            value={newPayProvider}
                            onChange={(e) => setNewPayProvider(e.target.value)}
                            placeholder="e.g. CB Pay, UAB Pay, Citizens"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Short Tag / Badge Text
                          </label>
                          <input
                            type="text"
                            value={newPayShortCode}
                            onChange={(e) => setNewPayShortCode(e.target.value)}
                            placeholder="e.g. CBP, UAB (Optional)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Account / Phone Number (ဖုန်း/အကောင့်နံပါတ်)
                          </label>
                          <input
                            type="text"
                            value={newPayNumber}
                            onChange={(e) => setNewPayNumber(e.target.value)}
                            placeholder="e.g. 09xxxxxxxxx"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Account Holder Name (ငွေလွှဲနာမည်)
                          </label>
                          <input
                            type="text"
                            value={newPayHolder}
                            onChange={(e) => setNewPayHolder(e.target.value)}
                            placeholder="e.g. Ma Thandar Myo"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold text-[#786446] mb-1.5">
                          Badge Theme Color
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {PAYMENT_THEME_PRESETS.map((preset) => {
                            const selected = newPayThemeId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setNewPayThemeId(preset.id)}
                                className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${preset.brandBg} ${preset.brandText} ${
                                  selected
                                    ? 'ring-2 ring-[#d97706] ring-offset-1'
                                    : 'opacity-80 hover:opacity-100'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Transfer Instructions / Guide (Optional · 1 step per line)
                        </label>
                        <textarea
                          rows={3}
                          value={newPayGuide}
                          onChange={(e) => setNewPayGuide(e.target.value)}
                          placeholder={'App ကိုဖွင့်ပြီး Transfer နှိပ်ပါ\nအကောင့်နံပါတ်သို့ ငွေလွှဲပြီး Screenshot တင်ပါ'}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#292012] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newPayEnabled}
                            onChange={(e) => setNewPayEnabled(e.target.checked)}
                            className="w-4 h-4 accent-[#d97706]"
                          />
                          <span>Active (Show on Recharge)</span>
                        </label>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Save Method</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Payment Accounts List */}
                <div className="space-y-2">
                  {paymentAccounts.length === 0 ? (
                    <div className="bg-white border border-dashed border-[#e8cfa0] rounded-2xl p-6 text-center space-y-2.5">
                      <p className="text-xs font-bold text-[#292012]">
                        Payment Method အားလုံး ဖျက်ထားပါသည်။
                      </p>
                      <p className="text-[11px] text-[#786446]">
                        ပေးအသစ်ထည့်သွင်းနိုင်သလို Restore Defaults ဖြင့် မူလ KBZ Pay / WAVEPAY / AYA Bank ကို ပြန်ထည့်နိုင်ပါသည်။
                      </p>
                    </div>
                  ) : (
                    paymentAccounts.map((acc) => {
                      const isEditing = editingPayId === acc.id;
                      const isConfirmingDelete = confirmDeletePayId === acc.id;
                      const isEnabled = acc.enabled !== false;
                      return (
                        <div
                          key={acc.id}
                          className={`bg-white border rounded-2xl p-3 space-y-2.5 ${
                            isEnabled
                              ? 'border-[#f3e4c3]'
                              : 'border-dashed border-[#e8cfa0] bg-[#fffaf0]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold shrink-0 ${acc.brandBg} ${acc.brandText}`}
                              >
                                {acc.shortCode}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#292012] truncate">
                                    {acc.provider} · {acc.accountName}
                                  </span>
                                  {!isEnabled && (
                                    <span className="text-[10px] font-bold text-red-600 shrink-0">
                                      (Disabled)
                                    </span>
                                  )}
                                  {acc.isCustom && (
                                    <span className="text-[10px] font-bold text-[#b45309] shrink-0">
                                      (Custom)
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono-num text-xs font-bold text-[#d97706]">
                                  {acc.accountNumber}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdatePaymentAccount(acc.id, {
                                    enabled: !isEnabled,
                                  });
                                  onNotify(
                                    `${acc.provider} ကို ${!isEnabled ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
                                    'info',
                                  );
                                }}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                  isEnabled
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-[#fffaf0] border-[#e8cfa0] text-[#786446]'
                                }`}
                              >
                                {isEnabled ? 'Active' : 'Hidden'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeletePayId(null);
                                  if (isEditing) {
                                    setEditingPayId(null);
                                  } else {
                                    startEditPayment(acc);
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Edit'}
                              </button>

                              <button
                                type="button"
                                aria-label={`Delete ${acc.provider}`}
                                onClick={() =>
                                  setConfirmDeletePayId(isConfirmingDelete ? null : acc.id)
                                }
                                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                                  isConfirmingDelete
                                    ? 'bg-red-600 text-white'
                                    : 'text-[#9c8665] hover:text-red-600 hover:bg-red-50'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* In-App Delete Confirmation Dialog */}
                          {isConfirmingDelete && (
                            <div
                              role="alertdialog"
                              aria-label={`Confirm deleting ${acc.provider}`}
                              className="p-2.5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="text-[11px] font-bold text-red-800">
                                Delete {acc.provider} ({acc.accountNumber})? Customer Recharge စာမျက်နှာမှ ဖယ်ရှားပါမည်။
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePayId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[11px] font-bold text-[#292012] cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingPayId === acc.id) setEditingPayId(null);
                                    setConfirmDeletePayId(null);
                                    onDeletePaymentAccount(acc.id);
                                    onNotify(`${acc.provider} ကို ဖျက်ပြီးပါပြီ။`, 'info');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                              </div>
                            </div>
                          )}

                          {isEditing && (
                            <div className="pt-2.5 border-t border-[#f3e4c3] space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Payment Name
                                  </label>
                                  <input
                                    type="text"
                                    value={editPayProvider}
                                    onChange={(e) => setEditPayProvider(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Short Tag / Badge
                                  </label>
                                  <input
                                    type="text"
                                    value={editPayShortCode}
                                    onChange={(e) => setEditPayShortCode(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Account / Phone Number (ဖုန်း/အကောင့်နံပါတ်)
                                  </label>
                                  <input
                                    type="text"
                                    value={editPayNumber}
                                    onChange={(e) => setEditPayNumber(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Account Holder Name (ငွေလွှဲနာမည်)
                                  </label>
                                  <input
                                    type="text"
                                    value={editPayHolder}
                                    onChange={(e) => setEditPayHolder(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                              </div>

                              <div>
                                <span className="block text-[10px] font-bold text-[#786446] mb-1.5">
                                  Badge Theme Color
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {PAYMENT_THEME_PRESETS.map((preset) => {
                                    const selected = editPayThemeId === preset.id;
                                    return (
                                      <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => setEditPayThemeId(preset.id)}
                                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${preset.brandBg} ${preset.brandText} ${
                                          selected
                                            ? 'ring-2 ring-[#d97706] ring-offset-1'
                                            : 'opacity-80 hover:opacity-100'
                                        }`}
                                      >
                                        {preset.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                  Transfer Guide Text (1 step per line)
                                </label>
                                <textarea
                                  rows={3}
                                  value={editPayGuide}
                                  onChange={(e) => setEditPayGuide(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#292012] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editPayEnabled}
                                    onChange={(e) => setEditPayEnabled(e.target.checked)}
                                    className="w-4 h-4 accent-[#d97706]"
                                  />
                                  <span>Visible on Recharge Screen</span>
                                </label>

                                <button
                                  type="button"
                                  onClick={() => handleSavePaymentEdit(acc.id)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>Save Payment</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: PROMOTIONS BANNER MANAGER */}
            {activeTab === 'promos' && (
              <div className="space-y-3">
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#292012]">
                        Promotions &amp; Banner Slides (ကြော်ငြာစာသားများ)
                      </h3>
                      <p className="text-[11px] text-[#786446] mt-0.5">
                        Home မျက်နှာပြင်ရှိ Promotion Banner စာသားနှင့် ချိတ်ဆက်ထားသော ဂိမ်းများကို ပြင်ဆင်/ထည့်သွင်းနိုင်ပါသည်။
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPromoId(null);
                          onResetPromoSlides();
                          onNotify('Default Promotion Slides များကို ပြန်လည်ထည့်သွင်းပြီးပါပြီ။', 'info');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[#786446] hover:text-[#292012] text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Slides</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddPromoOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{addPromoOpen ? 'Close Form' : 'Add Promotion'}</span>
                      </button>
                    </div>
                  </div>

                  {/* + Add Promotion Form */}
                  {addPromoOpen && (
                    <form
                      onSubmit={handleAddPromo}
                      className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#292012]">
                          + New Promotion Slide
                        </span>
                        <button
                          type="button"
                          onClick={() => setAddPromoOpen(false)}
                          className="text-[11px] font-bold text-[#786446] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Promotion Tag (Kicker)
                          </label>
                          <input
                            type="text"
                            value={newPromoKicker}
                            onChange={(e) => setNewPromoKicker(e.target.value)}
                            placeholder="e.g. Weekend Bonus · MLBB"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Button Label
                          </label>
                          <input
                            type="text"
                            value={newPromoCtaLabel}
                            onChange={(e) => setNewPromoCtaLabel(e.target.value)}
                            placeholder="e.g. Top-Up Now"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Headline Title
                        </label>
                        <input
                          type="text"
                          value={newPromoTitle}
                          onChange={(e) => setNewPromoTitle(e.target.value)}
                          placeholder="e.g. Weekly Diamond Pass Special Price"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Promotion Description
                        </label>
                        <textarea
                          rows={2}
                          value={newPromoSubtitle}
                          onChange={(e) => setNewPromoSubtitle(e.target.value)}
                          placeholder="Promotion အကြောင်းအရာ စာသားထည့်သွင်းပါ..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#786446] mb-1">
                            Button Action
                          </label>
                          <select
                            value={newPromoActionType}
                            onChange={(e) =>
                              setNewPromoActionType(
                                e.target.value as 'game' | 'recharge' | 'news',
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                          >
                            <option value="game">Open Linked Game</option>
                            <option value="recharge">Open Recharge Page</option>
                            <option value="news">Open Game News &amp; Events</option>
                          </select>
                        </div>

                        {newPromoActionType === 'game' && (
                          <div>
                            <label className="block text-[10px] font-bold text-[#786446] mb-1">
                              Linked Game
                            </label>
                            <select
                              value={newPromoTargetGameId}
                              onChange={(e) => setNewPromoTargetGameId(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                            >
                              {editableGames.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Banner Background Image (Optional URL or Upload)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newPromoImage}
                            onChange={(e) => setNewPromoImage(e.target.value)}
                            placeholder="https://... or upload"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                          />
                          <label className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImageFileUpload(e.target.files?.[0], (url) =>
                                  setNewPromoImage(url),
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Save Promotion</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Existing Promo Slides List */}
                <div className="space-y-2">
                  {promoSlides.length === 0 ? (
                    <div className="bg-white border border-dashed border-[#e8cfa0] rounded-2xl p-6 text-center text-xs text-[#786446]">
                      Promotion Slide မရှိသေးပါ။ Add Promotion ဖြင့် အသစ်ထည့်သွင်းနိုင်ပါသည်။
                    </div>
                  ) : (
                    promoSlides.map((slide, idx) => {
                      const isEditing = editingPromoId === slide.id;
                      const linkedGame = editableGames.find(
                        (g) => g.id === slide.targetGameId,
                      );
                      return (
                        <div
                          key={slide.id}
                          className="bg-white border border-[#f3e4c3] rounded-2xl p-3 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#fef3c7] text-[#b45309]">
                                  #{idx + 1}
                                </span>
                                <span className="text-[11px] font-bold text-[#d97706] truncate">
                                  {slide.kicker}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-[#292012] mt-1">
                                {slide.title}
                              </div>
                              {slide.subtitle && (
                                <p className="text-[11px] text-[#786446] mt-0.5 line-clamp-2">
                                  {slide.subtitle}
                                </p>
                              )}
                              <div className="text-[10px] text-[#9c8665] mt-1">
                                Button: <strong className="text-[#292012]">{slide.ctaLabel}</strong> ·{' '}
                                {slide.actionType === 'game'
                                  ? `Game: ${linkedGame?.title || slide.targetGameId || 'N/A'}`
                                  : slide.actionType === 'recharge'
                                    ? 'Action: Recharge Wallet'
                                    : 'Action: News & Events'}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? setEditingPromoId(null)
                                    : startEditPromo(slide)
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${slide.title}`}
                                onClick={() => {
                                  if (editingPromoId === slide.id) setEditingPromoId(null);
                                  onDeletePromoSlide(slide.id);
                                  onNotify('Promotion Slide ကို ဖျက်ပြီးပါပြီ။', 'info');
                                }}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9c8665] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2.5 border-t border-[#f3e4c3] space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Promotion Tag (Kicker)
                                  </label>
                                  <input
                                    type="text"
                                    value={editPromoKicker}
                                    onChange={(e) => setEditPromoKicker(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Button Label
                                  </label>
                                  <input
                                    type="text"
                                    value={editPromoCtaLabel}
                                    onChange={(e) => setEditPromoCtaLabel(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                  Headline Title
                                </label>
                                <input
                                  type="text"
                                  value={editPromoTitle}
                                  onChange={(e) => setEditPromoTitle(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                  Promotion Description
                                </label>
                                <textarea
                                  rows={2}
                                  value={editPromoSubtitle}
                                  onChange={(e) => setEditPromoSubtitle(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                                />
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                    Button Action
                                  </label>
                                  <select
                                    value={editPromoActionType}
                                    onChange={(e) =>
                                      setEditPromoActionType(
                                        e.target.value as 'game' | 'recharge' | 'news',
                                      )
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                                  >
                                    <option value="game">Open Linked Game</option>
                                    <option value="recharge">Open Recharge Page</option>
                                    <option value="news">Open Game News &amp; Events</option>
                                  </select>
                                </div>

                                {editPromoActionType === 'game' && (
                                  <div>
                                    <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                      Linked Game
                                    </label>
                                    <select
                                      value={editPromoTargetGameId}
                                      onChange={(e) =>
                                        setEditPromoTargetGameId(e.target.value)
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none"
                                    >
                                      {editableGames.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.title}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-[#786446] mb-1">
                                  Banner Background Image (URL or Upload)
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editPromoImage}
                                    onChange={(e) => setEditPromoImage(e.target.value)}
                                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                                  />
                                  <label className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                                    <ImagePlus className="w-3.5 h-3.5" />
                                    <span>Upload</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) =>
                                        handleImageFileUpload(e.target.files?.[0], (url) =>
                                          setEditPromoImage(url),
                                        )
                                      }
                                    />
                                  </label>
                                </div>
                              </div>

                              <div className="flex justify-end pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleSavePromoEdit(slide.id)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-xs font-bold cursor-pointer"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>Save Slide</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: SHOP LOGO, NAME, BIO & ADMIN PIN SECURITY */}
            {activeTab === 'shop' && (
              <div className="space-y-3.5">
                <form
                  onSubmit={handleSaveShopInfo}
                  className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-3.5"
                >
                  <div>
                    <h3 className="text-xs font-bold text-[#292012]">
                      Shop Logo, Name &amp; Bio Editor (ဆိုင် Logo နှင့် အချက်အလက်များ)
                    </h3>
                    <p className="text-[11px] text-[#786446] mt-0.5">
                      သိမ်းဆည်းပြီးသည်နှင့် Top Header Logo, Home Storefront နှင့် localStorage တွင်
                      ချက်ချင်းပြောင်းလဲသွားပါမည်။
                    </p>
                  </div>

                  {/* Shop Logo Image Upload */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#f59e0b] to-[#d97706] p-0.5 shrink-0">
                        <div className="w-full h-full rounded-[10px] bg-white flex items-center justify-center overflow-hidden text-[#d97706] font-extrabold text-sm">
                          {shopLogoInput ? (
                            <img
                              src={shopLogoInput}
                              alt="Shop logo preview"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>YY</span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#292012]">
                          Shop Brand Logo (Top Header)
                        </div>
                        <div className="text-[11px] text-[#786446]">
                          {shopLogoInput
                            ? 'Custom logo uploaded (128×128 compressed)'
                            : 'Default YY badge active · Upload PNG/JPG'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef3c7] text-[#b45309] hover:bg-[#fde68a] text-[11px] font-bold cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>{isUploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingLogo}
                          className="hidden"
                          onChange={(e) => {
                            void handleShopLogoUpload(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {shopLogoInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setShopLogoInput('');
                            onUpdateShopSettings({ shopLogo: undefined });
                            onNotify('Shop Logo ကို မူလ YY Badge သို့ ပြန်ပြောင်းပြီးပါပြီ။', 'info');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4-Color Background Theme Switcher */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#292012]">
                        <Palette className="w-3.5 h-3.5 text-[#d97706]" />
                        <span>App Background Theme (နောက်ခံအရောင် ၄ မျိုး)</span>
                      </div>
                      <span className="font-mono-num text-[10px] font-bold text-[#786446]">
                        {shopBgColorInput}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {BACKGROUND_THEMES.map((theme) => {
                        const active =
                          (shopBgColorInput || BACKGROUND_THEMES[0].color).toLowerCase() ===
                          theme.color.toLowerCase();
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => {
                              setShopBgColorInput(theme.color);
                              onUpdateShopSettings({ bgColor: theme.color });
                              onNotify(
                                `Background Theme ကို ${theme.label} သို့ ပြောင်းလဲပြီးပါပြီ။`,
                                'success',
                              );
                            }}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                              active
                                ? 'bg-white border-[#d97706] ring-2 ring-[#d97706]/30'
                                : 'bg-white/75 border-[#e8cfa0] hover:border-[#d97706]'
                            }`}
                          >
                            <span
                              style={{ backgroundColor: theme.color }}
                              className="w-6 h-6 rounded-lg border border-[#d97706]/40 shrink-0 flex items-center justify-center"
                            >
                              {active && <Check className="w-3.5 h-3.5 text-[#292012]" />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-[#292012] truncate">
                                {theme.label}
                              </div>
                              <div className="text-[9px] text-[#786446] truncate">
                                {theme.myanmarLabel}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="shop-name-input"
                      className="block text-[11px] font-bold text-[#786446] mb-1"
                    >
                      Shop Name (ဆိုင်နာမည်)
                    </label>
                    <input
                      id="shop-name-input"
                      type="text"
                      value={shopNameInput}
                      onChange={(e) => setShopNameInput(e.target.value)}
                      placeholder="Yan Yan Gaming Shop"
                      className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="shop-tagline-input"
                      className="block text-[11px] font-bold text-[#786446] mb-1"
                    >
                      Header Tagline (ခေါင်းစဉ်ခွဲ)
                    </label>
                    <input
                      id="shop-tagline-input"
                      type="text"
                      value={shopTaglineInput}
                      onChange={(e) => setShopTaglineInput(e.target.value)}
                      placeholder="Game Top-Up Store"
                      className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="shop-bio-input"
                      className="block text-[11px] font-bold text-[#786446] mb-1"
                    >
                      Shop Bio / Subtitle (ဆိုင် Bio)
                    </label>
                    <textarea
                      id="shop-bio-input"
                      rows={3}
                      value={shopBioInput}
                      onChange={(e) => setShopBioInput(e.target.value)}
                      placeholder="Instant Delivery · 24/7 MMK Top-Up"
                      className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Shop Info</span>
                  </button>
                </form>

                {/* Customer Support & Contact Editor */}
                <form
                  onSubmit={handleSaveSupportContact}
                  className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Headphones className="w-4 h-4 text-[#d97706] shrink-0" />
                        <h3 className="text-xs font-bold text-[#292012]">
                          Customer Support &amp; Contact Editor (ဆက်သွယ်ရန် ဖုန်း / Viber / Facebook)
                        </h3>
                      </div>
                      <p className="text-[11px] text-[#786446] mt-0.5">
                        Account နှင့် Support Modal ထဲမှ ဆက်သွယ်ရန် ဖုန်းနံပါတ်၊ Viber နှင့် Facebook Page Link များကို ပြင်ဆင်နိုင်ပါသည်။
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetSupportDefaults}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  {/* Phone Hotline */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#292012]">
                        <Phone className="w-3.5 h-3.5 text-[#d97706]" />
                        <span>Phone Hotline (Copy &amp; Call)</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#786446] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={supportPhoneEnabled}
                          onChange={(e) => setSupportPhoneEnabled(e.target.checked)}
                          className="w-3.5 h-3.5 accent-[#d97706]"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={supportPhoneInput}
                      onChange={(e) => setSupportPhoneInput(e.target.value)}
                      placeholder="09679445088"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  {/* Viber Support */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#292012]">
                        <MessageCircle className="w-3.5 h-3.5 text-purple-700" />
                        <span>Viber Support (ဖုန်းနံပါတ် သို့မဟုတ် Viber Link)</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#786446] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={supportViberEnabled}
                          onChange={(e) => setSupportViberEnabled(e.target.checked)}
                          className="w-3.5 h-3.5 accent-[#d97706]"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={supportViberInput}
                      onChange={(e) => setSupportViberInput(e.target.value)}
                      placeholder="09679445088 or viber://chat?number=+959..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  {/* Facebook Page */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#292012]">
                        <span className="w-4 h-4 rounded bg-blue-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center">
                          f
                        </span>
                        <span>Facebook Page</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#786446] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={supportFbEnabled}
                          onChange={(e) => setSupportFbEnabled(e.target.checked)}
                          className="w-3.5 h-3.5 accent-[#d97706]"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Page Name (ပြသမည့်နာမည်)
                        </label>
                        <input
                          type="text"
                          value={supportFbLabelInput}
                          onChange={(e) => setSupportFbLabelInput(e.target.value)}
                          placeholder="Yan Yan Gaming Shop"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#786446] mb-1">
                          Page URL Link
                        </label>
                        <input
                          type="text"
                          value={supportFbUrlInput}
                          onChange={(e) => setSupportFbUrlInput(e.target.value)}
                          placeholder="https://www.facebook.com/..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Support Hours Label */}
                  <div>
                    <label
                      htmlFor="support-hours-input"
                      className="block text-[11px] font-bold text-[#786446] mb-1"
                    >
                      Service Hours / Availability Note
                    </label>
                    <input
                      id="support-hours-input"
                      type="text"
                      value={supportHoursInput}
                      onChange={(e) => setSupportHoursInput(e.target.value)}
                      placeholder="24/7 Instant & Fast Service"
                      className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  {/* Extra Support Channels */}
                  <div className="p-3 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] space-y-2.5">
                    <div className="text-[11px] font-bold text-[#292012]">
                      Extra Support Channels (Telegram / Messenger / Line — Optional)
                    </div>

                    {extraChannels.length > 0 && (
                      <div className="space-y-1.5">
                        {extraChannels.map((ch) => {
                          const enabled = ch.enabled !== false;
                          return (
                            <div
                              key={ch.id}
                              className="flex items-center justify-between gap-2 bg-white border border-[#f3e4c3] rounded-xl px-3 py-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#292012] truncate">
                                  {ch.label} · {ch.value}
                                </div>
                                {ch.url && (
                                  <div className="text-[10px] text-[#786446] truncate">
                                    {ch.url}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = extraChannels.map((item) =>
                                      item.id === ch.id
                                        ? { ...item, enabled: !enabled }
                                        : item,
                                    );
                                    setExtraChannels(next);
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                    enabled
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                      : 'bg-[#fffaf0] border-[#e8cfa0] text-[#786446]'
                                  }`}
                                >
                                  {enabled ? 'Active' : 'Hidden'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${ch.label}`}
                                  onClick={() =>
                                    setExtraChannels((prev) =>
                                      prev.filter((item) => item.id !== ch.id),
                                    )
                                  }
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9c8665] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={newChannelLabel}
                        onChange={(e) => setNewChannelLabel(e.target.value)}
                        placeholder="Label (e.g. Telegram)"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                      />
                      <input
                        type="text"
                        value={newChannelValue}
                        onChange={(e) => setNewChannelValue(e.target.value)}
                        placeholder="Handle / Phone"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newChannelUrl}
                          onChange={(e) => setNewChannelUrl(e.target.value)}
                          placeholder="https://t.me/..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddExtraSupportChannel}
                          className="px-2.5 py-1.5 rounded-lg bg-[#292012] text-[#fef3c7] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Customer Support &amp; Contact</span>
                  </button>
                </form>

                {/* Change Admin PIN / Password Section */}
                <form
                  ref={pinSectionRef}
                  id="change-admin-pin-section"
                  onSubmit={handleChangeAdminPin}
                  className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-[#d97706] shrink-0" />
                        <h3 className="text-xs font-bold text-[#292012]">
                          Change Admin PIN / Password (လျှို့ဝှက်နံပါတ် ပြောင်းလဲရန်)
                        </h3>
                      </div>
                      <p className="text-[11px] text-[#786446] mt-0.5">
                        4-digit PIN သို့မဟုတ် စိတ်ကြိုက် Password (အနည်းဆုံး ၄ လုံး) သတ်မှတ်နိုင်ပြီး
                        နောက်အကြိမ် Admin ဝင်ရောက်မှုတိုင်းတွင် အသုံးပြုပါမည်။
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPinFields((prev) => !prev)}
                      aria-label={showPinFields ? 'Hide PIN inputs' : 'Show PIN inputs'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#786446] hover:text-[#292012] cursor-pointer shrink-0"
                    >
                      {showPinFields ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                  </div>

                  {pinFormError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{pinFormError}</span>
                    </div>
                  )}

                  {pinFormSuccess && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-[#15803d] font-bold"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{pinFormSuccess}</span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="current-admin-pin"
                      className="block text-[11px] font-bold text-[#786446] mb-1"
                    >
                      Current Admin PIN / Password (လက်ရှိ PIN)
                    </label>
                    <input
                      id="current-admin-pin"
                      type={showPinFields ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={currentPinInput}
                      onChange={(e) => {
                        setCurrentPinInput(e.target.value);
                        if (pinFormError) setPinFormError('');
                        if (pinFormSuccess) setPinFormSuccess('');
                      }}
                      placeholder="Enter current PIN or password"
                      className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="new-admin-pin"
                        className="block text-[11px] font-bold text-[#786446] mb-1"
                      >
                        New Admin PIN / Password (အသစ် · 4+ chars)
                      </label>
                      <input
                        id="new-admin-pin"
                        type={showPinFields ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPinInput}
                        onChange={(e) => {
                          setNewPinInput(e.target.value);
                          if (pinFormError) setPinFormError('');
                          if (pinFormSuccess) setPinFormSuccess('');
                        }}
                        placeholder="e.g. 5678 or custom pass"
                        className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="confirm-admin-pin"
                        className="block text-[11px] font-bold text-[#786446] mb-1"
                      >
                        Confirm New PIN / Password (ထပ်မံအတည်ပြုရန်)
                      </label>
                      <input
                        id="confirm-admin-pin"
                        type={showPinFields ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPinInput}
                        onChange={(e) => {
                          setConfirmPinInput(e.target.value);
                          if (pinFormError) setPinFormError('');
                          if (pinFormSuccess) setPinFormSuccess('');
                        }}
                        placeholder="Re-enter new PIN or password"
                        className="w-full px-3 py-2 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] font-mono-num text-xs font-bold text-[#292012] outline-none focus:border-[#d97706]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isUpdatingPin}
                    className="w-full h-11 rounded-xl bg-[#292012] text-[#fef3c7] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#3f311c] cursor-pointer disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4 text-[#fbbf24]" />
                    <span>
                      {isUpdatingPin ? 'Updating...' : 'Update Admin PIN / Password'}
                    </span>
                  </button>
                </form>

                {/* Cloud Persistence & Supabase Configuration Guide (Owner Only) */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isSupabaseConfigured
                            ? 'bg-emerald-50 text-[#15803d] border border-emerald-200'
                            : 'bg-[#fffaf0] text-[#b45309] border border-[#e8cfa0]'
                        }`}
                      >
                        {isSupabaseConfigured ? (
                          <Cloud className="w-4 h-4" />
                        ) : (
                          <CloudOff className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-[#292012]">
                          {isSupabaseConfigured
                            ? 'Supabase Cloud Connected'
                            : 'Local Fallback Mode (Cloud Not Configured)'}
                        </h3>
                        <p className="text-[11px] text-[#786446] truncate">
                          {isSupabaseConfigured
                            ? 'Shared orders, recharges, settings & receipt Storage active'
                            : 'Using browser storage until Supabase env variables are added'}
                        </p>
                      </div>
                    </div>

                    {isSupabaseConfigured && onRefreshCloud && (
                      <button
                        type="button"
                        disabled={isSyncingCloud}
                        onClick={async () => {
                          const ok = await onRefreshCloud();
                          onNotify(
                            ok ? 'Cloud snapshot refreshed.' : 'Could not sync right now.',
                            ok ? 'success' : 'warn',
                          );
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef3c7] border border-[#e8cfa0] text-[11px] font-bold text-[#b45309] cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                        />
                        <span>{isSyncingCloud ? 'Syncing...' : 'Refresh Cloud Data'}</span>
                      </button>
                    )}
                  </div>

                  {!isSupabaseConfigured && (
                    <div className="rounded-xl bg-[#fffaf0] border border-[#e8cfa0] p-3 space-y-1.5 text-[11px] text-[#786446]">
                      <p className="font-semibold text-[#292012]">
                        {SUPABASE_SETUP_GUIDE.summary}
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 font-mono-num text-[10px]">
                        <li>
                          Env Vars: {SUPABASE_SETUP_GUIDE.envVars.join(', ')}
                        </li>
                        <li>SQL Schema: {SUPABASE_SETUP_GUIDE.schemaFile}</li>
                        <li>Storage Bucket: {SUPABASE_SETUP_GUIDE.storageBucket}</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Reject / Refund Reason Modal */}
            {rejectTarget && (() => {
              const isOrder = rejectTarget.type === 'order';
              const quickTags = isOrder
                ? REJECT_QUICK_REASONS_ORDER
                : REJECT_QUICK_REASONS_RECHARGE;

              return (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="reject-reason-modal-title"
                  onClick={() => {
                    setRejectTarget(null);
                    setRejectReasonInput('');
                  }}
                  className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <form
                    onSubmit={handleConfirmReject}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-[430px] sm:max-w-md bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white">
                      <div className="min-w-0">
                        <h3
                          id="reject-reason-modal-title"
                          className="text-sm font-bold text-[#292012] truncate"
                        >
                          {isOrder
                            ? `Reject & Refund ${rejectTarget.item.orderNo}`
                            : `Reject Recharge ${rejectTarget.item.rechargeNo}`}
                        </h3>
                        <p className="text-[11px] text-[#786446] truncate">
                          {isOrder
                            ? `${rejectTarget.item.gameTitle} · ${formatMmk(rejectTarget.item.totalPriceMmk)} ကို Wallet ထဲသို့ ပြန်အမ်းပါမည်`
                            : `${rejectTarget.item.provider} · ${formatMmk(rejectTarget.item.amountMmk)}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(null);
                          setRejectReasonInput('');
                        }}
                        aria-label="Close reject reason modal"
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#786446]">
                          Quick Reasons (အမြန်ရွေးရန် နှိပ်ပါ)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {quickTags.map((tag) => {
                            const selected = rejectReasonInput.trim() === tag;
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setRejectReasonInput((prev) =>
                                    prev.trim() === tag ? '' : tag,
                                  )
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#292012] text-[#fef3c7] border-[#292012]'
                                    : 'bg-white text-[#786446] border-[#e8cfa0] hover:border-[#d97706] hover:text-[#292012]'
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-reject-reason-input"
                          className="block text-[11px] font-bold text-[#786446] mb-1"
                        >
                          Admin မှတ်ချက် / အကြောင်းပြချက် (Customer မြင်ရပါမည်)
                        </label>
                        <textarea
                          id="admin-reject-reason-input"
                          rows={3}
                          autoFocus
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder={
                            isOrder
                              ? 'ဥပမာ - Game ID မှားယွင်းနေပါသည် (အလွတ်ထားပါက Default စာသားပို့ပါမည်)'
                              : 'ဥပမာ - ပြေစာမမှန်ကန်ပါ (အလွတ်ထားပါက Default စာသားပို့ပါမည်)'
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#e8cfa0] text-xs text-[#292012] outline-none focus:border-[#d97706] resize-none"
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(null);
                            setRejectReasonInput('');
                          }}
                          className="flex-1 h-11 rounded-xl bg-white border border-[#e8cfa0] text-xs font-bold text-[#786446] hover:text-[#292012] cursor-pointer"
                        >
                          မပယ်ဖျက်ပါ (Cancel)
                        </button>
                        <button
                          type="submit"
                          className="flex-1 h-11 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                        >
                          {isOrder ? 'Confirm Reject & Refund' : 'Confirm Reject'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              );
            })()}

            {/* Slip Preview Lightbox */}
            {previewSlipUrl && (
              <div className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl overflow-hidden border border-[#e8cfa0]">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#f3e4c3]">
                    <span className="text-xs font-bold text-[#292012]">
                      Payment Screenshot
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewSlipUrl(null)}
                      className="px-2.5 py-1 rounded-lg bg-[#fffaf0] text-xs font-bold text-[#292012] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <img
                    src={previewSlipUrl}
                    alt="Full payment slip preview"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[70vh] object-contain bg-[#fdf8ee]"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
