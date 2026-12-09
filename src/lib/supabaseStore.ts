import type {
  GameItem,
  OrderRecord,
  OrderStatus,
  PaymentAccount,
  PromoSlide,
  RechargeRecord,
  ServerRegion,
  ShopSettings,
  SupportContactSettings,
  UserAccount,
} from '../types/store';
import { hashSecret, sanitizeMediaUrl, verifySecret } from '../utils/crypto';
import { compressImageToBlob } from '../utils/imageHelper';
import {
  isSupabaseConfigured,
  supabase,
  uploadReceiptToStorage,
} from './supabaseClient';

interface DbOrderRow {
  id: string;
  order_code: string;
  user_id: string | null;
  user_name: string | null;
  user_phone: string | null;
  user_email: string | null;
  game_id: string;
  game_title: string;
  pack_id: string;
  pack_name: string;
  server_region: string;
  game_id_value: string;
  server_id_value: string | null;
  quantity: number;
  unit_amount: number;
  total_amount: number;
  status: string;
  admin_note: string | null;
  created_at: string;
}

interface DbRechargeRow {
  id: string;
  recharge_code: string;
  user_id: string | null;
  user_name: string | null;
  user_phone: string | null;
  user_email: string | null;
  payment_method: string;
  account_number: string;
  amount: number;
  receipt_url: string | null;
  receipt_name: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
}

interface DbShopSettingsRow {
  id: string;
  shop_name: string;
  shop_tagline: string | null;
  shop_bio: string | null;
  logo_url: string | null;
  bg_theme: string | null;
  admin_pin_hash: string | null;
  support_contact?: unknown;
  custom_items: unknown;
  payment_methods: unknown;
  promotions: unknown;
  giveaways: unknown;
}

interface DbUserActivityRow {
  user_id: string;
  account_name: string;
  phone_number: string;
  email: string | null;
  password_hash: string;
  wallet_balance: number;
  last_login_at: string;
}

export function formatDbTimestamp(isoOrStr: string | null | undefined): string {
  if (!isoOrStr) return '';
  const date = new Date(isoOrStr);
  if (Number.isNaN(date.getTime())) return isoOrStr;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function deriveUserIdFromPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  return `usr_${digits || Date.now()}`;
}

function normalizeStatus(raw: string): OrderStatus {
  const lower = (raw || '').trim().toLowerCase();
  if (raw === 'အတည်ပြုပြီး' || lower === 'approved') {
    return 'အတည်ပြုပြီး';
  }
  if (raw === 'ပယ်ဖျက်ပြီး' || lower === 'rejected' || lower === 'cancelled' || lower === 'refunded') {
    return 'ပယ်ဖျက်ပြီး';
  }
  return 'စစ်ဆေးဆဲ';
}

function normalizeServer(raw: string): ServerRegion {
  return raw === 'Myanmar' ? 'Myanmar' : 'Global';
}

export function mapOrderRowToRecord(row: DbOrderRow): OrderRecord {
  return {
    id: row.id,
    orderNo: row.order_code,
    userId: row.user_id || undefined,
    userName: row.user_name || undefined,
    userPhone: row.user_phone || undefined,
    userEmail: row.user_email || undefined,
    gameId: row.game_id,
    gameTitle: row.game_title,
    serverRegion: normalizeServer(row.server_region),
    packageId: row.pack_id,
    packageName: row.pack_name,
    quantity: Number(row.quantity) || 1,
    unitPriceMmk: Number(row.unit_amount) || 0,
    totalPriceMmk: Number(row.total_amount) || 0,
    gameUserId: row.game_id_value,
    gameServerId: row.server_id_value || undefined,
    status: normalizeStatus(row.status),
    adminNote: row.admin_note || undefined,
    createdAt: formatDbTimestamp(row.created_at),
  };
}

export function mapRechargeRowToRecord(row: DbRechargeRow): RechargeRecord {
  return {
    id: row.id,
    rechargeNo: row.recharge_code,
    userId: row.user_id || undefined,
    userName: row.user_name || undefined,
    userPhone: row.user_phone || undefined,
    userEmail: row.user_email || undefined,
    amountMmk: Number(row.amount) || 0,
    provider: row.payment_method,
    accountNumber: row.account_number,
    screenshotPreview: sanitizeMediaUrl(row.receipt_url || undefined),
    screenshotName: row.receipt_name || undefined,
    status: normalizeStatus(row.status),
    adminNote: row.admin_note || undefined,
    createdAt: formatDbTimestamp(row.created_at),
  };
}

export interface CloudSnapshot {
  orders: OrderRecord[];
  recharges: RechargeRecord[];
  shopSettings?: Partial<ShopSettings>;
  games?: GameItem[];
  paymentAccounts?: PaymentAccount[];
  promoSlides?: PromoSlide[];
  userWalletBalance?: number;
}

export async function fetchCloudSnapshot(
  userId?: string,
): Promise<CloudSnapshot | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const [ordersRes, rechargesRes, settingsRes, userRes] = await Promise.all([
    supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('recharges')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('shop_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle(),
    userId
      ? supabase
          .from('users_activity')
          .select('user_id, account_name, phone_number, email, wallet_balance, last_login_at')
          .eq('user_id', userId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (ordersRes.error || rechargesRes.error) {
    throw ordersRes.error || rechargesRes.error;
  }

  const orders = ((ordersRes.data || []) as DbOrderRow[]).map(mapOrderRowToRecord);
  const recharges = ((rechargesRes.data || []) as DbRechargeRow[]).map(
    mapRechargeRowToRecord,
  );

  let shopSettings: Partial<ShopSettings> | undefined;
  let games: GameItem[] | undefined;
  let paymentAccounts: PaymentAccount[] | undefined;
  let promoSlides: PromoSlide[] | undefined;

  if (settingsRes.data) {
    const s = settingsRes.data as DbShopSettingsRow;
    const rawSupport =
      s.support_contact &&
      typeof s.support_contact === 'object' &&
      !Array.isArray(s.support_contact) &&
      Object.keys(s.support_contact as Record<string, unknown>).length > 0
        ? (s.support_contact as SupportContactSettings)
        : undefined;

    shopSettings = {
      shopName: s.shop_name || undefined,
      shopTagline: s.shop_tagline || undefined,
      shopBio: s.shop_bio || undefined,
      shopLogo: sanitizeMediaUrl(s.logo_url || undefined),
      bgColor: s.bg_theme || undefined,
      adminPinHash: s.admin_pin_hash || undefined,
      supportContact: rawSupport,
    };
    if (Array.isArray(s.custom_items) && s.custom_items.length > 0) {
      games = s.custom_items as GameItem[];
    }
    if (Array.isArray(s.payment_methods) && s.payment_methods.length > 0) {
      paymentAccounts = s.payment_methods as PaymentAccount[];
    }
    if (Array.isArray(s.promotions) && s.promotions.length > 0) {
      promoSlides = s.promotions as PromoSlide[];
    }
  }

  const userWalletBalance =
    userRes.data && typeof (userRes.data as { wallet_balance?: unknown }).wallet_balance === 'number'
      ? (userRes.data as { wallet_balance: number }).wallet_balance
      : undefined;

  return {
    orders,
    recharges,
    shopSettings,
    games,
    paymentAccounts,
    promoSlides,
    userWalletBalance,
  };
}

export async function authenticateOrRegisterCloudUser(params: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): Promise<{
  account: UserAccount;
  walletBalance: number;
  passwordHash: string;
}> {
  const cleanName = params.name.trim();
  const cleanPhone = params.phone.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const userId = deriveUserIdFromPhone(cleanPhone);
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const passwordHash = await hashSecret(params.password);
    return {
      account: {
        userId,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        verifiedAt: nowIso,
        lastLoginAt: nowIso,
      },
      walletBalance: 0,
      passwordHash,
    };
  }

  const { data: existing, error: fetchError } = await supabase
    .from('users_activity')
    .select('*')
    .eq('phone_number', cleanPhone)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  if (existing) {
    const row = existing as DbUserActivityRow;
    const isPasswordValid = await verifySecret(params.password, row.password_hash);
    if (!isPasswordValid) {
      throw new Error(
        'စကားဝှက် (Password) မှားယွင်းနေပါသည်။ ထပ်မံစစ်ဆေးပါ။',
      );
    }

    const { error: updateErr } = await supabase
      .from('users_activity')
      .update({
        account_name: cleanName,
        email: cleanEmail,
        last_login_at: nowIso,
      })
      .eq('user_id', row.user_id);

    if (updateErr) throw updateErr;

    return {
      account: {
        userId: row.user_id,
        name: cleanName,
        phone: row.phone_number,
        email: cleanEmail,
        verifiedAt: nowIso,
        lastLoginAt: nowIso,
      },
      walletBalance: Number(row.wallet_balance) || 0,
      passwordHash: row.password_hash,
    };
  }

  const passwordHash = await hashSecret(params.password);
  const { data: inserted, error: insertErr } = await supabase
    .from('users_activity')
    .insert({
      user_id: userId,
      account_name: cleanName,
      phone_number: cleanPhone,
      email: cleanEmail,
      password_hash: passwordHash,
      wallet_balance: 0,
      last_login_at: nowIso,
    })
    .select()
    .single();

  if (insertErr) throw insertErr;
  const created = inserted as DbUserActivityRow;

  return {
    account: {
      userId: created.user_id,
      name: created.account_name,
      phone: created.phone_number,
      email: created.email || cleanEmail,
      verifiedAt: nowIso,
      lastLoginAt: created.last_login_at,
    },
    walletBalance: Number(created.wallet_balance) || 0,
    passwordHash,
  };
}

export async function syncShopSettingsToCloud(params: {
  shopSettings: ShopSettings;
  games: GameItem[];
  paymentAccounts: PaymentAccount[];
  promoSlides: PromoSlide[];
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  const basePayload = {
    id: 'default',
    shop_name: params.shopSettings.shopName,
    shop_tagline: params.shopSettings.shopTagline,
    shop_bio: params.shopSettings.shopBio,
    logo_url: sanitizeMediaUrl(params.shopSettings.shopLogo) || null,
    bg_theme: params.shopSettings.bgColor || '#fdf8ee',
    admin_pin_hash: params.shopSettings.adminPinHash || null,
    custom_items: params.games,
    payment_methods: params.paymentAccounts,
    promotions: params.promoSlides,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from('shop_settings').upsert(
    {
      ...basePayload,
      support_contact: params.shopSettings.supportContact || {},
    },
    { onConflict: 'id' },
  );

  if (error) {
    if (error.message?.includes('support_contact')) {
      const retry = await supabase
        .from('shop_settings')
        .upsert(basePayload, { onConflict: 'id' });
      if (retry.error) throw retry.error;
      return;
    }
    throw error;
  }
}

export async function createCloudOrder(params: {
  id: string;
  user: UserAccount | null;
  gameId: string;
  gameTitle: string;
  serverRegion: ServerRegion;
  packageId: string;
  packageName: string;
  quantity: number;
  unitPriceMmk: number;
  totalPriceMmk: number;
  gameUserId: string;
  gameServerId?: string;
}): Promise<OrderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }

  const rpcRes = await supabase.rpc('place_order_atomic', {
    p_id: params.id,
    p_user_id: params.user?.userId || null,
    p_user_name: params.user?.name || null,
    p_user_phone: params.user?.phone || null,
    p_user_email: params.user?.email || null,
    p_game_id: params.gameId,
    p_game_title: params.gameTitle,
    p_pack_id: params.packageId,
    p_pack_name: params.packageName,
    p_server_region: params.serverRegion,
    p_game_id_value: params.gameUserId,
    p_server_id_value: params.gameServerId || null,
    p_quantity: params.quantity,
    p_unit_amount: params.unitPriceMmk,
    p_total_amount: params.totalPriceMmk,
  });

  if (!rpcRes.error && rpcRes.data) {
    return mapOrderRowToRecord(rpcRes.data as DbOrderRow);
  }

  // Fallback if SQL RPC hasn't been installed yet: direct insert using sequence default
  const { data: inserted, error: insertErr } = await supabase
    .from('orders')
    .insert({
      id: params.id,
      user_id: params.user?.userId || null,
      user_name: params.user?.name || null,
      user_phone: params.user?.phone || null,
      user_email: params.user?.email || null,
      game_id: params.gameId,
      game_title: params.gameTitle,
      pack_id: params.packageId,
      pack_name: params.packageName,
      server_region: params.serverRegion,
      game_id_value: params.gameUserId,
      server_id_value: params.gameServerId || null,
      quantity: params.quantity,
      unit_amount: params.unitPriceMmk,
      total_amount: params.totalPriceMmk,
      status: 'စစ်ဆေးဆဲ',
    })
    .select()
    .single();

  if (insertErr) throw insertErr;

  if (params.user?.userId) {
    const { data: userRow } = await supabase
      .from('users_activity')
      .select('wallet_balance')
      .eq('user_id', params.user.userId)
      .maybeSingle();

    if (userRow) {
      const nextBal = Math.max(
        0,
        (Number((userRow as { wallet_balance: number }).wallet_balance) || 0) -
          params.totalPriceMmk,
      );
      await supabase
        .from('users_activity')
        .update({ wallet_balance: nextBal })
        .eq('user_id', params.user.userId);
    }
  }

  return mapOrderRowToRecord(inserted as DbOrderRow);
}

export async function createCloudRecharge(params: {
  id: string;
  user: UserAccount | null;
  amountMmk: number;
  provider: string;
  accountNumber: string;
  receiptFile?: File;
  receiptName?: string;
}): Promise<RechargeRecord> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }

  let receiptUrl: string | null = null;
  if (params.receiptFile) {
    const compressedBlob = await compressImageToBlob(params.receiptFile, 960);
    const uploaded = await uploadReceiptToStorage(compressedBlob, {
      folder: 'slips',
      fileName: params.receiptName || params.receiptFile.name,
    });
    receiptUrl = uploaded.publicUrl;
  }

  const { data: inserted, error } = await supabase
    .from('recharges')
    .insert({
      id: params.id,
      user_id: params.user?.userId || null,
      user_name: params.user?.name || null,
      user_phone: params.user?.phone || null,
      user_email: params.user?.email || null,
      payment_method: params.provider,
      account_number: params.accountNumber,
      amount: params.amountMmk,
      receipt_url: receiptUrl,
      receipt_name: params.receiptName || params.receiptFile?.name || null,
      status: 'စစ်ဆေးဆဲ',
    })
    .select()
    .single();

  if (error) throw error;
  return mapRechargeRowToRecord(inserted as DbRechargeRow);
}

export async function approveCloudRecharge(
  rechargeId: string,
): Promise<RechargeRecord | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const rpcRes = await supabase.rpc('admin_approve_recharge_atomic', {
    p_recharge_id: rechargeId,
  });

  if (!rpcRes.error && rpcRes.data) {
    return mapRechargeRowToRecord(rpcRes.data as DbRechargeRow);
  }

  // Fallback guarded transition if SQL RPC isn't present
  const { data: updated, error } = await supabase
    .from('recharges')
    .update({ status: 'အတည်ပြုပြီး' })
    .eq('id', rechargeId)
    .eq('status', 'စစ်ဆေးဆဲ')
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!updated) return null;
  const row = updated as DbRechargeRow;

  if (row.user_id) {
    const { data: userRow } = await supabase
      .from('users_activity')
      .select('wallet_balance')
      .eq('user_id', row.user_id)
      .maybeSingle();

    if (userRow) {
      const nextBal =
        (Number((userRow as { wallet_balance: number }).wallet_balance) || 0) +
        (Number(row.amount) || 0);
      await supabase
        .from('users_activity')
        .update({ wallet_balance: nextBal })
        .eq('user_id', row.user_id);
    }
  }

  return mapRechargeRowToRecord(row);
}

export async function rejectCloudRecharge(
  rechargeId: string,
  adminNote: string,
): Promise<RechargeRecord | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data: updated, error } = await supabase
    .from('recharges')
    .update({
      status: 'ပယ်ဖျက်ပြီး',
      admin_note: adminNote,
    })
    .eq('id', rechargeId)
    .eq('status', 'စစ်ဆေးဆဲ')
    .select()
    .maybeSingle();

  if (error) throw error;
  return updated ? mapRechargeRowToRecord(updated as DbRechargeRow) : null;
}

export async function approveCloudOrder(
  orderId: string,
): Promise<OrderRecord | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data: updated, error } = await supabase
    .from('orders')
    .update({ status: 'အတည်ပြုပြီး' })
    .eq('id', orderId)
    .eq('status', 'စစ်ဆေးဆဲ')
    .select()
    .maybeSingle();

  if (error) throw error;
  return updated ? mapOrderRowToRecord(updated as DbOrderRow) : null;
}

export async function rejectCloudOrder(
  orderId: string,
  adminNote: string,
): Promise<OrderRecord | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const rpcRes = await supabase.rpc('admin_reject_order_atomic', {
    p_order_id: orderId,
    p_admin_note: adminNote,
  });

  if (!rpcRes.error && rpcRes.data) {
    return mapOrderRowToRecord(rpcRes.data as DbOrderRow);
  }

  const { data: updated, error } = await supabase
    .from('orders')
    .update({
      status: 'ပယ်ဖျက်ပြီး',
      admin_note: adminNote,
    })
    .eq('id', orderId)
    .eq('status', 'စစ်ဆေးဆဲ')
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!updated) return null;
  const row = updated as DbOrderRow;

  if (row.user_id) {
    const { data: userRow } = await supabase
      .from('users_activity')
      .select('wallet_balance')
      .eq('user_id', row.user_id)
      .maybeSingle();

    if (userRow) {
      const nextBal =
        (Number((userRow as { wallet_balance: number }).wallet_balance) || 0) +
        (Number(row.total_amount) || 0);
      await supabase
        .from('users_activity')
        .update({ wallet_balance: nextBal })
        .eq('user_id', row.user_id);
    }
  }

  return mapOrderRowToRecord(row);
}
