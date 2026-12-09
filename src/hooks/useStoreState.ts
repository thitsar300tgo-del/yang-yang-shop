import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GAMES_CATALOG,
  INITIAL_INBOX_MESSAGES,
  PAYMENT_ACCOUNTS,
  PROMO_SLIDES,
  SHOP_CONTACT,
} from '../data/catalog';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import {
  approveCloudOrder,
  approveCloudRecharge,
  createCloudOrder,
  createCloudRecharge,
  deriveUserIdFromPhone,
  fetchCloudSnapshot,
  rejectCloudOrder,
  rejectCloudRecharge,
  syncShopSettingsToCloud,
} from '../lib/supabaseStore';
import type {
  GameItem,
  GamePackage,
  InboxMessage,
  OrderRecord,
  PaymentAccount,
  PromoSlide,
  RechargeRecord,
  SavedGameId,
  ServerRegion,
  ShopSettings,
  UserAccount,
} from '../types/store';
import { hashSecret, verifySecret } from '../utils/crypto';

const STORAGE_KEYS = {
  user: 'yanyan_user_v1',
  wallet: 'yanyan_wallet_mmk_v1',
  savedIds: 'yanyan_saved_ids_v1',
  orders: 'yanyan_orders_v1',
  recharges: 'yanyan_recharges_v1',
  messages: 'yanyan_messages_v1',
  orderCounter: 'yanyan_order_counter_v1',
  rechargeCounter: 'yanyan_recharge_counter_v1',
  shopSettings: 'yanyan_shop_settings_v1',
  gamesCatalog: 'yanyan_games_catalog_v1',
  paymentAccounts: 'yanyan_payment_accounts_v1',
  promoSlides: 'yanyan_promo_slides_v1',
  legacyAdminPin: 'yanyan_admin_pin_v1',
};

const DEFAULT_ADMIN_PIN = '1234';

const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: SHOP_CONTACT.brandName,
  shopTagline: SHOP_CONTACT.brandTagline,
  shopBio: 'Instant Delivery · 24/7 MMK Top-Up',
  bgColor: '#fdf8ee',
  supportContact: {
    phone: SHOP_CONTACT.phone,
    phoneEnabled: true,
    viber: SHOP_CONTACT.viber,
    viberEnabled: true,
    facebookLabel: SHOP_CONTACT.facebookLabel,
    facebookUrl: SHOP_CONTACT.facebookUrl,
    facebookEnabled: true,
    hours: SHOP_CONTACT.hours,
    extraChannels: [],
  },
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function formatNow(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function sanitizeStoredRechargesForCache(list: RechargeRecord[]): RechargeRecord[] {
  // Never store giant base64 strings in localStorage when a cloud URL exists or size is huge
  return list.map((item) => {
    if (
      item.screenshotPreview &&
      item.screenshotPreview.startsWith('data:image/') &&
      isSupabaseConfigured
    ) {
      return { ...item, screenshotPreview: undefined };
    }
    return item;
  });
}

export function useStoreState() {
  const [user, setUser] = useState<UserAccount | null>(() => {
    const stored = readStorage<Partial<UserAccount> | null>(STORAGE_KEYS.user, null);
    if (!stored || !stored.phone || !stored.name || !stored.email) return null;
    return {
      userId: stored.userId || deriveUserIdFromPhone(stored.phone),
      name: stored.name,
      phone: stored.phone,
      email: stored.email,
      verifiedAt: stored.verifiedAt || new Date().toISOString(),
      lastLoginAt: stored.lastLoginAt,
    };
  });
  const [walletBalance, setWalletBalance] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.wallet, 0),
  );
  const [savedIds, setSavedIds] = useState<Record<string, SavedGameId>>(() =>
    readStorage<Record<string, SavedGameId>>(STORAGE_KEYS.savedIds, {}),
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStorage<OrderRecord[]>(STORAGE_KEYS.orders, []),
  );
  const [recharges, setRecharges] = useState<RechargeRecord[]>(() =>
    readStorage<RechargeRecord[]>(STORAGE_KEYS.recharges, []),
  );
  const [messages, setMessages] = useState<InboxMessage[]>(() =>
    readStorage<InboxMessage[]>(STORAGE_KEYS.messages, INITIAL_INBOX_MESSAGES),
  );
  const [orderCounter, setOrderCounter] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.orderCounter, 0),
  );
  const [rechargeCounter, setRechargeCounter] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.rechargeCounter, 0),
  );
  const [shopSettings, setShopSettings] = useState<ShopSettings>(() =>
    readStorage<ShopSettings>(STORAGE_KEYS.shopSettings, DEFAULT_SHOP_SETTINGS),
  );
  const [games, setGames] = useState<GameItem[]>(() =>
    readStorage<GameItem[]>(STORAGE_KEYS.gamesCatalog, GAMES_CATALOG),
  );
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>(() =>
    readStorage<PaymentAccount[]>(STORAGE_KEYS.paymentAccounts, PAYMENT_ACCOUNTS),
  );
  const [promoSlides, setPromoSlides] = useState<PromoSlide[]>(() =>
    readStorage<PromoSlide[]>(STORAGE_KEYS.promoSlides, PROMO_SLIDES),
  );
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  const latestRef = useRef({
    shopSettings,
    games,
    paymentAccounts,
    promoSlides,
    user,
  });
  latestRef.current = {
    shopSettings,
    games,
    paymentAccounts,
    promoSlides,
    user,
  };

  // Migrate any legacy plain-text Admin PIN into PBKDF2 hash and remove legacy key
  useEffect(() => {
    const migrateLegacyPin = async () => {
      try {
        const legacyRaw = window.localStorage.getItem(STORAGE_KEYS.legacyAdminPin);
        if (!legacyRaw) return;
        const parsed = JSON.parse(legacyRaw) as string;
        window.localStorage.removeItem(STORAGE_KEYS.legacyAdminPin);
        if (typeof parsed === 'string' && parsed.trim().length >= 4 && !shopSettings.adminPinHash) {
          const hashed = await hashSecret(parsed.trim());
          setShopSettings((prev) => ({ ...prev, adminPinHash: hashed }));
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEYS.legacyAdminPin);
      }
    };
    void migrateLegacyPin();
  }, [shopSettings.adminPinHash]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.user, user);
  }, [user]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.wallet, walletBalance);
  }, [walletBalance]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.savedIds, savedIds);
  }, [savedIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.orders, orders);
  }, [orders]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.recharges, sanitizeStoredRechargesForCache(recharges));
  }, [recharges]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.messages, messages);
  }, [messages]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.orderCounter, orderCounter);
  }, [orderCounter]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.rechargeCounter, rechargeCounter);
  }, [rechargeCounter]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.shopSettings, shopSettings);
  }, [shopSettings]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.gamesCatalog, games);
  }, [games]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.paymentAccounts, paymentAccounts);
  }, [paymentAccounts]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.promoSlides, promoSlides);
  }, [promoSlides]);

  const refreshCloudData = useCallback(async (explicitUserId?: string): Promise<boolean> => {
    if (!isSupabaseConfigured) return false;
    setIsSyncingCloud(true);
    try {
      const uid = explicitUserId ?? latestRef.current.user?.userId;
      const snapshot = await fetchCloudSnapshot(uid);
      if (!snapshot) return false;

      setOrders(snapshot.orders);
      setRecharges(snapshot.recharges);

      if (snapshot.shopSettings) {
        setShopSettings((prev) => ({
          ...prev,
          ...snapshot.shopSettings,
          shopName: snapshot.shopSettings?.shopName || prev.shopName,
          shopTagline: snapshot.shopSettings?.shopTagline || prev.shopTagline,
          shopBio: snapshot.shopSettings?.shopBio || prev.shopBio,
          bgColor: snapshot.shopSettings?.bgColor || prev.bgColor,
          supportContact: snapshot.shopSettings?.supportContact || prev.supportContact,
        }));
      }
      if (snapshot.games) setGames(snapshot.games);
      if (snapshot.paymentAccounts) setPaymentAccounts(snapshot.paymentAccounts);
      if (snapshot.promoSlides) setPromoSlides(snapshot.promoSlides);
      if (typeof snapshot.userWalletBalance === 'number') {
        setWalletBalance(snapshot.userWalletBalance);
      }
      return true;
    } catch {
      return false;
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured) {
      void refreshCloudData(user?.userId);
    }
  }, [refreshCloudData, user?.userId]);

  const pushSettingsSnapshotToCloud = useCallback(
    (overrides?: {
      shopSettings?: ShopSettings;
      games?: GameItem[];
      paymentAccounts?: PaymentAccount[];
      promoSlides?: PromoSlide[];
    }) => {
      if (!isSupabaseConfigured) return;
      const snap = {
        shopSettings: overrides?.shopSettings || latestRef.current.shopSettings,
        games: overrides?.games || latestRef.current.games,
        paymentAccounts: overrides?.paymentAccounts || latestRef.current.paymentAccounts,
        promoSlides: overrides?.promoSlides || latestRef.current.promoSlides,
      };
      void syncShopSettingsToCloud(snap).catch(() => {
        // Keep local state resilient if network fails temporarily
      });
    },
    [],
  );

  const loginUser = useCallback((account: UserAccount, cloudWalletBalance?: number) => {
    setUser(account);
    if (typeof cloudWalletBalance === 'number') {
      setWalletBalance(cloudWalletBalance);
    }
    const welcomeMsg: InboxMessage = {
      id: `msg-login-${Date.now()}`,
      title: `မင်္ဂလာပါ ${account.name}`,
      body: `Gmail (${account.email}) ဖြင့် အကောင့်အတည်ပြု ဝင်ရောက်ပြီးပါပြီ။ Recharge ပြုလုပ်ပြီး ဂိမ်းပစ္စည်းများ ဝယ်ယူနိုင်ပါပြီ။`,
      createdAt: formatNow(),
      read: false,
      kind: 'system',
    };
    setMessages((prev) => [welcomeMsg, ...prev]);
  }, []);

  const logoutUser = useCallback(() => {
    setUser(null);
    if (isSupabaseConfigured) {
      setWalletBalance(0);
    }
  }, []);

  const saveGameId = useCallback((gameId: string, userId: string, serverId?: string) => {
    setSavedIds((prev) => ({
      ...prev,
      [gameId]: {
        gameId,
        userId: userId.trim(),
        serverId: serverId?.trim() || undefined,
        updatedAt: formatNow(),
      },
    }));
  }, []);

  const removeSavedGameId = useCallback((gameId: string) => {
    setSavedIds((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  }, []);

  const placeOrder = useCallback(
    async (params: {
      gameId: string;
      gameTitle: string;
      serverRegion: ServerRegion;
      packageId: string;
      packageName: string;
      quantity: number;
      unitPriceMmk: number;
      gameUserId: string;
      gameServerId?: string;
    }): Promise<OrderRecord | null> => {
      const totalPriceMmk = params.unitPriceMmk * params.quantity;
      if (walletBalance < totalPriceMmk) {
        return null;
      }

      const id = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const currentUser = latestRef.current.user;

      if (isSupabaseConfigured) {
        try {
          const created = await createCloudOrder({
            id,
            user: currentUser,
            gameId: params.gameId,
            gameTitle: params.gameTitle,
            serverRegion: params.serverRegion,
            packageId: params.packageId,
            packageName: params.packageName,
            quantity: params.quantity,
            unitPriceMmk: params.unitPriceMmk,
            totalPriceMmk,
            gameUserId: params.gameUserId,
            gameServerId: params.gameServerId,
          });

          setWalletBalance((prev) => Math.max(0, prev - totalPriceMmk));
          setOrders((prev) => [created, ...prev]);
          setMessages((prev) => [
            {
              id: `msg-ord-${Date.now()}`,
              title: `Order ${created.orderNo} လက်ခံရရှိပါပြီ`,
              body: `${params.gameTitle} (${params.packageName} x${params.quantity}) · ID: ${params.gameUserId}${params.gameServerId ? ` (${params.gameServerId})` : ''} ကို Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်။`,
              createdAt: created.createdAt || formatNow(),
              read: false,
              kind: 'order',
            },
            ...prev,
          ]);
          return created;
        } catch {
          return null;
        }
      }

      const nextCounter = orderCounter + 1;
      const orderNo = `#${String(nextCounter).padStart(4, '0')}`;
      const createdAt = formatNow();

      const newOrder: OrderRecord = {
        id,
        orderNo,
        userId: currentUser?.userId,
        userName: currentUser?.name,
        userPhone: currentUser?.phone,
        userEmail: currentUser?.email,
        gameId: params.gameId,
        gameTitle: params.gameTitle,
        serverRegion: params.serverRegion,
        packageId: params.packageId,
        packageName: params.packageName,
        quantity: params.quantity,
        unitPriceMmk: params.unitPriceMmk,
        totalPriceMmk,
        gameUserId: params.gameUserId,
        gameServerId: params.gameServerId,
        status: 'စစ်ဆေးဆဲ',
        createdAt,
      };

      setOrderCounter(nextCounter);
      setWalletBalance((prev) => Math.max(0, prev - totalPriceMmk));
      setOrders((prev) => [newOrder, ...prev]);
      setMessages((prev) => [
        {
          id: `msg-ord-${Date.now()}`,
          title: `Order ${orderNo} လက်ခံရရှိပါပြီ`,
          body: `${params.gameTitle} (${params.packageName} x${params.quantity}) · ID: ${params.gameUserId}${params.gameServerId ? ` (${params.gameServerId})` : ''} ကို Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်။`,
          createdAt,
          read: false,
          kind: 'order',
        },
        ...prev,
      ]);

      return newOrder;
    },
    [orderCounter, walletBalance],
  );

  const approveOrder = useCallback(
    async (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target || target.status !== 'စစ်ဆေးဆဲ') return;

      if (isSupabaseConfigured) {
        const updated = await approveCloudOrder(orderId).catch(() => null);
        if (!updated) return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: 'အတည်ပြုပြီး' } : o,
        ),
      );
      setMessages((msgs) => [
        {
          id: `msg-ord-ok-${Date.now()}`,
          title: `Order ${target.orderNo} အတည်ပြုပြီးပါပြီ`,
          body: `${target.gameTitle} (${target.packageName} x${target.quantity}) ကို ID: ${target.gameUserId}${target.gameServerId ? ` (${target.gameServerId})` : ''} သို့ ပေးပို့အတည်ပြုပြီးပါပြီ။`,
          createdAt: formatNow(),
          read: false,
          kind: 'order',
        },
        ...msgs,
      ]);
    },
    [orders],
  );

  const rejectOrder = useCallback(
    async (orderId: string, reason?: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target || target.status !== 'စစ်ဆေးဆဲ') return;

      const trimmedReason = reason?.trim() || '';
      const defaultReason = 'Order ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။';
      const savedNote = trimmedReason || defaultReason;
      const now = formatNow();

      if (isSupabaseConfigured) {
        const updated = await rejectCloudOrder(orderId, savedNote).catch(() => null);
        if (!updated) return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: 'ပယ်ဖျက်ပြီး', adminNote: savedNote }
            : o,
        ),
      );

      const currentUserId = latestRef.current.user?.userId;
      if (!target.userId || !currentUserId || target.userId === currentUserId) {
        setWalletBalance((bal) => bal + target.totalPriceMmk);
      }

      setMessages((msgs) => [
        {
          id: `msg-ord-rej-${Date.now()}`,
          title: `Order ${target.orderNo} ပယ်ဖျက်ပြီး ငွေပြန်အမ်းပြီးပါပြီ`,
          body: trimmedReason
            ? `${target.gameTitle} (${target.packageName}) — အကြောင်းပြချက်: ${trimmedReason} · ${target.totalPriceMmk.toLocaleString('en-US')} MMK ကို Wallet ထဲသို့ ပြန်လည်ထည့်သွင်းပေးပြီးပါပြီ။`
            : `${target.gameTitle} (${target.packageName}) — ${defaultReason} (${target.totalPriceMmk.toLocaleString('en-US')} MMK ကို Wallet ထဲသို့ ပြန်လည်ထည့်သွင်းပေးပြီးပါပြီ။)`,
          createdAt: now,
          read: false,
          kind: 'order',
        },
        ...msgs,
      ]);
    },
    [orders],
  );

  const submitRecharge = useCallback(
    async (params: {
      amountMmk: number;
      provider: string;
      accountNumber: string;
      receiptFile?: File;
      screenshotPreview?: string;
      screenshotName?: string;
    }): Promise<RechargeRecord> => {
      const id = `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const currentUser = latestRef.current.user;

      if (isSupabaseConfigured) {
        const created = await createCloudRecharge({
          id,
          user: currentUser,
          amountMmk: params.amountMmk,
          provider: params.provider,
          accountNumber: params.accountNumber,
          receiptFile: params.receiptFile,
          receiptName: params.screenshotName,
        });

        setRecharges((prev) => [created, ...prev]);
        setMessages((prev) => [
          {
            id: `msg-rec-${Date.now()}`,
            title: `Recharge ${created.rechargeNo} လက်ခံရရှိပါပြီ`,
            body: `${params.provider} မှ ${params.amountMmk.toLocaleString('en-US')} MMK ငွေဖြည့်သွင်းမှုကို Admin စစ်ဆေးနေပါသည်။`,
            createdAt: created.createdAt || formatNow(),
            read: false,
            kind: 'recharge',
          },
          ...prev,
        ]);
        return created;
      }

      const nextCounter = rechargeCounter + 1;
      const rechargeNo = `RC-${String(nextCounter).padStart(4, '0')}`;
      const createdAt = formatNow();

      const newRecharge: RechargeRecord = {
        id,
        rechargeNo,
        userId: currentUser?.userId,
        userName: currentUser?.name,
        userPhone: currentUser?.phone,
        userEmail: currentUser?.email,
        amountMmk: params.amountMmk,
        provider: params.provider,
        accountNumber: params.accountNumber,
        screenshotPreview: params.screenshotPreview,
        screenshotName: params.screenshotName,
        status: 'စစ်ဆေးဆဲ',
        createdAt,
      };

      setRechargeCounter(nextCounter);
      setRecharges((prev) => [newRecharge, ...prev]);
      setMessages((prev) => [
        {
          id: `msg-rec-${Date.now()}`,
          title: `Recharge ${rechargeNo} လက်ခံရရှိပါပြီ`,
          body: `${params.provider} မှ ${params.amountMmk.toLocaleString('en-US')} MMK ငွေဖြည့်သွင်းမှုကို Admin စစ်ဆေးနေပါသည်။`,
          createdAt,
          read: false,
          kind: 'recharge',
        },
        ...prev,
      ]);

      return newRecharge;
    },
    [rechargeCounter],
  );

  const approveRecharge = useCallback(
    async (rechargeId: string) => {
      const target = recharges.find((r) => r.id === rechargeId);
      if (!target || target.status !== 'စစ်ဆေးဆဲ') return;

      if (isSupabaseConfigured) {
        const updated = await approveCloudRecharge(rechargeId).catch(() => null);
        if (!updated) return;
      }

      setRecharges((prev) =>
        prev.map((r) =>
          r.id === rechargeId ? { ...r, status: 'အတည်ပြုပြီး' } : r,
        ),
      );

      const currentUserId = latestRef.current.user?.userId;
      if (!target.userId || !currentUserId || target.userId === currentUserId) {
        setWalletBalance((bal) => bal + target.amountMmk);
      }

      setMessages((msgs) => [
        {
          id: `msg-rec-ok-${Date.now()}`,
          title: `Recharge ${target.rechargeNo} အတည်ပြုပြီးပါပြီ`,
          body: `သင့် Wallet ထဲသို့ ${target.amountMmk.toLocaleString('en-US')} MMK ထည့်သွင်းပြီးပါပြီ။`,
          createdAt: formatNow(),
          read: false,
          kind: 'recharge',
        },
        ...msgs,
      ]);
    },
    [recharges],
  );

  const rejectRecharge = useCallback(
    async (rechargeId: string, reason?: string) => {
      const target = recharges.find((r) => r.id === rechargeId);
      if (!target || target.status !== 'စစ်ဆေးဆဲ') return;

      const trimmedReason = reason?.trim() || '';
      const defaultReason =
        'ငွေဖြည့်သွင်းမှု အချက်အလက် မကိုက်ညီပါသဖြင့် ပယ်ဖျက်ထားပါသည်။';
      const savedNote = trimmedReason || defaultReason;
      const now = formatNow();

      if (isSupabaseConfigured) {
        const updated = await rejectCloudRecharge(rechargeId, savedNote).catch(() => null);
        if (!updated) return;
      }

      setRecharges((prev) =>
        prev.map((r) =>
          r.id === rechargeId
            ? { ...r, status: 'ပယ်ဖျက်ပြီး', adminNote: savedNote }
            : r,
        ),
      );
      setMessages((msgs) => [
        {
          id: `msg-rec-rej-${Date.now()}`,
          title: `Recharge ${target.rechargeNo} ငြင်းပယ်ခံရပါသည်`,
          body: trimmedReason
            ? `${target.provider} မှ ${target.amountMmk.toLocaleString('en-US')} MMK ငွေဖြည့်သွင်းမှု — အကြောင်းပြချက်: ${trimmedReason}`
            : `${target.provider} မှ ${target.amountMmk.toLocaleString('en-US')} MMK ငွေဖြည့်သွင်းမှု — ${defaultReason}`,
          createdAt: now,
          read: false,
          kind: 'recharge',
        },
        ...msgs,
      ]);
    },
    [recharges],
  );

  const updateShopSettings = useCallback(
    (patch: Partial<ShopSettings>) => {
      setShopSettings((prev) => {
        const next = { ...prev, ...patch };
        pushSettingsSnapshotToCloud({ shopSettings: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const verifyAdminPin = useCallback(
    async (candidatePin: string): Promise<boolean> => {
      const clean = candidatePin.trim();
      if (!clean) return false;
      const storedHash = latestRef.current.shopSettings.adminPinHash;
      if (storedHash) {
        return verifySecret(clean, storedHash);
      }
      return clean === DEFAULT_ADMIN_PIN;
    },
    [],
  );

  const updateAdminPin = useCallback(
    async (newPin: string): Promise<void> => {
      const cleanPin = newPin.trim();
      if (cleanPin.length < 4) return;
      const hashed = await hashSecret(cleanPin);
      updateShopSettings({ adminPinHash: hashed });
    },
    [updateShopSettings],
  );

  const updateGame = useCallback(
    (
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
    ) => {
      setGames((prev) => {
        const next = prev.map((g) => (g.id === gameId ? { ...g, ...patch } : g));
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const addGameSlot = useCallback(
    (params?: {
      title?: string;
      subtitle?: string;
      currencyName?: string;
      image?: string;
      iconBadge?: string;
      asBlankSlot?: boolean;
    }) => {
      const isBlank = Boolean(params?.asBlankSlot);
      const id = `custom-game-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const title =
        params?.title?.trim() || (isBlank ? 'New Game Slot (Draft)' : 'New Game');
      const newGame: GameItem = {
        id,
        title,
        shortTitle: title,
        subtitle: params?.subtitle?.trim() || (isBlank ? 'Placeholder Slot' : 'Top-Up'),
        currencyName: params?.currencyName?.trim() || 'Coins',
        image: params?.image || undefined,
        iconBadge: params?.iconBadge?.trim() || '🎮',
        accentColor: '#d97706',
        isPlaceholder: isBlank,
        enabled: !isBlank,
        idLabel: 'Player ID',
        idPlaceholder: 'Enter Player ID',
        hasServerId: true,
        serverIdLabel: 'Server ID',
        serverIdPlaceholder: 'Server',
        packages: {
          Global: [],
          Myanmar: [],
        },
      };
      setGames((prev) => {
        const next = [...prev, newGame];
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
      return newGame;
    },
    [pushSettingsSnapshotToCloud],
  );

  const updatePackage = useCallback(
    (
      gameId: string,
      server: ServerRegion,
      pkgId: string,
      patch: Partial<GamePackage>,
    ) => {
      setGames((prev) => {
        const next = prev.map((g) => {
          if (g.id !== gameId) return g;
          return {
            ...g,
            packages: {
              ...g.packages,
              [server]: (g.packages[server] || []).map((p) =>
                p.id === pkgId ? { ...p, ...patch } : p,
              ),
            },
          };
        });
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const addPackage = useCallback(
    (
      gameId: string,
      servers: ServerRegion[],
      pkgData: Omit<GamePackage, 'id'>,
    ) => {
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setGames((prev) => {
        const next = prev.map((g) => {
          if (g.id !== gameId) return g;
          const nextPackages = { ...g.packages };
          servers.forEach((srv) => {
            const newPkg: GamePackage = {
              ...pkgData,
              id: `${gameId}-${srv.toLowerCase()}-${stamp}`,
            };
            nextPackages[srv] = [...(nextPackages[srv] || []), newPkg];
          });
          return {
            ...g,
            packages: nextPackages,
          };
        });
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const addBlankPackageSlots = useCallback(
    (gameId: string, server: ServerRegion, count = 1) => {
      setGames((prev) => {
        const next = prev.map((g) => {
          if (g.id !== gameId) return g;
          const existing = g.packages[server] || [];
          const baseIndex = existing.filter((p) => p.isPlaceholder).length + 1;
          const newSlots: GamePackage[] = Array.from({ length: count }, (_, idx) => ({
            id: `${gameId}-${server.toLowerCase()}-slot-${Date.now()}-${idx}`,
            name: `Extra Slot #${baseIndex + idx} (နေရာလွတ်)`,
            subLabel: 'Editable template slot',
            priceMmk: 0,
            category: 'packs',
            instantDelivery: true,
            popular: false,
            iconBadge: '✨',
            badgeText: 'Slot',
            customNote: '',
            isPlaceholder: true,
            enabled: false,
          }));

          return {
            ...g,
            packages: {
              ...g.packages,
              [server]: [...existing, ...newSlots],
            },
          };
        });
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const deletePackage = useCallback(
    (gameId: string, server: ServerRegion, pkgId: string) => {
      setGames((prev) => {
        const next = prev.map((g) => {
          if (g.id !== gameId) return g;
          return {
            ...g,
            packages: {
              ...g.packages,
              [server]: (g.packages[server] || []).filter((p) => p.id !== pkgId),
            },
          };
        });
        pushSettingsSnapshotToCloud({ games: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const updatePaymentAccount = useCallback(
    (id: string, patch: Partial<PaymentAccount>) => {
      setPaymentAccounts((prev) => {
        const next = prev.map((acc) => (acc.id === id ? { ...acc, ...patch } : acc));
        pushSettingsSnapshotToCloud({ paymentAccounts: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const addPaymentAccount = useCallback(
    (params: Omit<PaymentAccount, 'id'>): PaymentAccount => {
      const id = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newAccount: PaymentAccount = {
        ...params,
        id,
        enabled: params.enabled ?? true,
        isCustom: true,
      };
      setPaymentAccounts((prev) => {
        const next = [...prev, newAccount];
        pushSettingsSnapshotToCloud({ paymentAccounts: next });
        return next;
      });
      return newAccount;
    },
    [pushSettingsSnapshotToCloud],
  );

  const deletePaymentAccount = useCallback(
    (id: string) => {
      setPaymentAccounts((prev) => {
        const next = prev.filter((acc) => acc.id !== id);
        pushSettingsSnapshotToCloud({ paymentAccounts: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const restoreDefaultPaymentAccounts = useCallback(() => {
    setPaymentAccounts(PAYMENT_ACCOUNTS);
    pushSettingsSnapshotToCloud({ paymentAccounts: PAYMENT_ACCOUNTS });
  }, [pushSettingsSnapshotToCloud]);

  const addPromoSlide = useCallback(
    (params: Omit<PromoSlide, 'id'>): PromoSlide => {
      const id = `slide-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newSlide: PromoSlide = {
        ...params,
        id,
      };
      setPromoSlides((prev) => {
        const next = [...prev, newSlide];
        pushSettingsSnapshotToCloud({ promoSlides: next });
        return next;
      });
      return newSlide;
    },
    [pushSettingsSnapshotToCloud],
  );

  const updatePromoSlide = useCallback(
    (id: string, patch: Partial<PromoSlide>) => {
      setPromoSlides((prev) => {
        const next = prev.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide));
        pushSettingsSnapshotToCloud({ promoSlides: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const deletePromoSlide = useCallback(
    (id: string) => {
      setPromoSlides((prev) => {
        const next = prev.filter((slide) => slide.id !== id);
        pushSettingsSnapshotToCloud({ promoSlides: next });
        return next;
      });
    },
    [pushSettingsSnapshotToCloud],
  );

  const resetPromoSlides = useCallback(() => {
    setPromoSlides(PROMO_SLIDES);
    pushSettingsSnapshotToCloud({ promoSlides: PROMO_SLIDES });
  }, [pushSettingsSnapshotToCloud]);

  const markMessageRead = useCallback((messageId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, read: true } : m)),
    );
  }, []);

  const markAllMessagesRead = useCallback(() => {
    setMessages((prev) => prev.map((m) => ({ ...m, read: true })));
  }, []);

  const unreadCount = messages.filter((m) => !m.read).length;

  return {
    user,
    walletBalance,
    savedIds,
    orders,
    recharges,
    messages,
    unreadCount,
    shopSettings,
    games,
    paymentAccounts,
    promoSlides,
    isSyncingCloud,
    refreshCloudData,
    loginUser,
    logoutUser,
    saveGameId,
    removeSavedGameId,
    placeOrder,
    approveOrder,
    rejectOrder,
    submitRecharge,
    approveRecharge,
    rejectRecharge,
    updateShopSettings,
    verifyAdminPin,
    updateAdminPin,
    updateGame,
    addGameSlot,
    updatePackage,
    addPackage,
    addBlankPackageSlots,
    deletePackage,
    updatePaymentAccount,
    addPaymentAccount,
    deletePaymentAccount,
    restoreDefaultPaymentAccounts,
    addPromoSlide,
    updatePromoSlide,
    deletePromoSlide,
    resetPromoSlides,
    markMessageRead,
    markAllMessagesRead,
  };
}
