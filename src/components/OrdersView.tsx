import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  Inbox,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { ANNOUNCEMENTS, formatMmk } from '../data/catalog';
import type {
  InboxMessage,
  MessageSubTab,
  OrderFilter,
  OrderRecord,
  OrdersSubView,
} from '../types/store';

interface OrdersViewProps {
  subView: OrdersSubView;
  orders: OrderRecord[];
  messages: InboxMessage[];
  unreadCount: number;
  onChangeSubView: (view: OrdersSubView) => void;
  onMarkMessageRead: (id: string) => void;
  onMarkAllRead: () => void;
  onGoShop: () => void;
  onNotify?: (msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

const ORDER_FILTERS: OrderFilter[] = ['အားလုံး', 'စစ်ဆေးဆဲ', 'အတည်ပြုပြီး'];

export function OrdersView({
  subView,
  orders,
  messages,
  unreadCount,
  onChangeSubView,
  onMarkMessageRead,
  onMarkAllRead,
  onGoShop,
  onNotify,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('အားလုံး');
  const [searchQuery, setSearchQuery] = useState('');
  const [messageTab, setMessageTab] = useState<MessageSubTab>('inbox');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [copiedField, setCopiedField] = useState<'order' | 'player' | null>(null);

  const openOrderDetail = (order: OrderRecord) => {
    setCopiedField(null);
    setSelectedOrder(order);
  };

  const handleCopyText = async (
    value: string,
    field: 'order' | 'player',
    label: string,
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onNotify?.(`${label} (${value}) ကို Copy ကူးပြီးပါပြီ။`, 'success');
      window.setTimeout(() => {
        setCopiedField((current) => (current === field ? null : current));
      }, 1800);
    } catch {
      onNotify?.(`Copy မကူးနိုင်ပါ — ကိုယ်တိုင်ရွေးချယ်ကူးယူပါ (${value})`, 'warn');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'အားလုံး' && order.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderNo.toLowerCase().includes(q) ||
        order.gameUserId.toLowerCase().includes(q) ||
        order.gameTitle.toLowerCase().includes(q) ||
        order.packageName.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Top Sub-View Switcher (Orders | Messages) */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-[#f3e4c3] rounded-2xl shadow-[0_2px_8px_rgba(180,115,12,0.05)]">
        <button
          type="button"
          onClick={() => onChangeSubView('orders')}
          className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subView === 'orders'
              ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white shadow-xs'
              : 'text-[#786446] hover:text-[#292012]'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Orders ({orders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSubView('messages')}
          className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subView === 'messages'
              ? 'bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white shadow-xs'
              : 'text-[#786446] hover:text-[#292012]'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Messages</span>
          {unreadCount > 0 && (
            <span
              className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-full leading-none ${
                subView === 'messages'
                  ? 'bg-[#292012] text-[#fef3c7]'
                  : 'bg-[#fef3c7] text-[#b45309]'
              }`}
            >
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {subView === 'orders' ? (
        <section aria-label="Order history" className="space-y-3">
          {/* Status Filter Chips & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 p-1 bg-white border border-[#f3e4c3] rounded-xl overflow-x-auto">
              {ORDER_FILTERS.map((filter) => {
                const active = statusFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setStatusFilter(filter)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#292012] text-[#fef3c7]'
                        : 'text-[#786446] hover:text-[#292012]'
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>

            <div className="relative flex items-center bg-white border border-[#f3e4c3] rounded-xl px-3 py-2 sm:w-64 focus-within:border-[#d97706]">
              <Search className="w-3.5 h-3.5 text-[#9c8665] mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Order No (#0001) or Game ID..."
                aria-label="Search orders by Order No or Game ID"
                className="w-full bg-transparent border-none outline-none text-xs text-[#292012] placeholder:text-[#9c8665]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear order search"
                  className="text-[#786446] hover:text-[#292012] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Orders List / Table */}
          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-[#f3e4c3] rounded-2xl p-8 text-center">
              <ClipboardList className="w-8 h-8 text-[#d97706] mx-auto mb-2 opacity-80" />
              <p className="text-xs font-bold text-[#292012]">
                {orders.length === 0
                  ? 'Order မှတ်တမ်း မရှိသေးပါ'
                  : 'ရှာဖွေမှုနှင့် ကိုက်ညီသော Order မတွေ့ပါ'}
              </p>
              <p className="text-[11px] text-[#786446] mt-1">
                ဂိမ်းတစ်ခုခုကို ရွေးချယ်ပြီး Top-Up ဝယ်ယူမှု ပြုလုပ်နိုင်ပါသည်။
              </p>
              {orders.length === 0 && (
                <button
                  type="button"
                  onClick={onGoShop}
                  className="mt-3 px-4 py-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-white text-xs font-bold cursor-pointer"
                >
                  ဂိမ်းများကြည့်မည်
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white border border-[#f3e4c3] rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(180,115,12,0.05)]">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#f3e4c3] bg-[#fffaf0] text-[11px] font-bold text-[#786446]">
                      <th className="py-2.5 px-4">Order No</th>
                      <th className="py-2.5 px-4">Game &amp; Package</th>
                      <th className="py-2.5 px-4">Game ID</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f3e4c3]/70 text-xs">
                    {filteredOrders.map((order) => {
                      const isConfirmed = order.status === 'အတည်ပြုပြီး';
                      const isRejected = order.status === 'ပယ်ဖျက်ပြီး';
                      return (
                        <tr
                          key={order.id}
                          onClick={() => openOrderDetail(order)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openOrderDetail(order);
                            }
                          }}
                          className="hover:bg-[#fffaf0] active:bg-[#fef3c7]/50 transition-colors cursor-pointer group"
                        >
                          <td className="py-3 px-4 font-mono-num font-bold text-[#292012]">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{order.orderNo}</span>
                              <Eye className="w-3.5 h-3.5 text-[#d97706] opacity-70 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#292012]">
                              {order.gameTitle}
                            </div>
                            <div className="text-[11px] text-[#786446]">
                              {order.packageName} × {order.quantity} · {order.serverRegion}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-[#292012]">
                            {order.gameUserId}
                            {order.gameServerId ? ` (${order.gameServerId})` : ''}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-extrabold text-[#d97706]">
                            {formatMmk(order.totalPriceMmk)}
                          </td>
                          <td className="py-3 px-4">
                            <div
                              className={`inline-flex items-center gap-1 font-bold text-xs ${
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
                            </div>
                            {!isConfirmed && !isRejected && (
                              <div className="text-[10px] text-[#786446] mt-0.5">
                                Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်
                              </div>
                            )}
                            {isRejected && order.adminNote && (
                              <div className="text-[10px] text-red-700 mt-0.5 max-w-[220px] truncate">
                                အကြောင်းပြချက်: {order.adminNote}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-[11px] text-[#786446]">
                            {order.createdAt}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Order Rows */}
              <div className="md:hidden divide-y divide-[#f3e4c3]">
                {filteredOrders.map((order) => {
                  const isConfirmed = order.status === 'အတည်ပြုပြီး';
                  const isRejected = order.status === 'ပယ်ဖျက်ပြီး';
                  return (
                    <div
                      key={order.id}
                      onClick={() => openOrderDetail(order)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openOrderDetail(order);
                        }
                      }}
                      className="p-3.5 space-y-1.5 hover:bg-[#fffaf0]/80 active:bg-[#fef3c7]/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-xs font-extrabold text-[#292012]">
                          {order.orderNo} · {order.gameTitle}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold ${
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

                      <div className="text-xs font-semibold text-[#292012]">
                        {order.packageName} × {order.quantity} ({order.serverRegion})
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#786446]">
                        <span className="font-mono-num truncate">
                          ID: {order.gameUserId}
                          {order.gameServerId ? ` (${order.gameServerId})` : ''}
                        </span>
                        <span className="font-mono-num font-extrabold text-[#d97706] shrink-0">
                          {formatMmk(order.totalPriceMmk)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono-num text-[10px] text-[#9c8665]">
                          {order.createdAt}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#d97706]">
                          <Eye className="w-3 h-3" />
                          <span>အသေးစိတ်ကြည့်ရန် (Tap)</span>
                        </span>
                      </div>

                      {!isConfirmed && !isRejected && (
                        <div className="text-[10px] font-medium text-[#b45309]">
                          Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်
                        </div>
                      )}
                      {isRejected && order.adminNote && (
                        <div className="text-[10px] font-medium text-red-700 truncate">
                          အကြောင်းပြချက်: {order.adminNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ) : (
        /* Messages (Inbox | Announcements) */
        <section aria-label="Messages" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#f3e4c3] rounded-xl">
              <button
                type="button"
                onClick={() => setMessageTab('inbox')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  messageTab === 'inbox'
                    ? 'bg-[#292012] text-[#fef3c7]'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                <span>Inbox</span>
                {unreadCount > 0 && (
                  <span className="font-mono-num text-[10px]">({unreadCount})</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMessageTab('announcements')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  messageTab === 'announcements'
                    ? 'bg-[#292012] text-[#fef3c7]'
                    : 'text-[#786446] hover:text-[#292012]'
                }`}
              >
                Announcements
              </button>
            </div>

            {messageTab === 'inbox' && unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#b45309] hover:bg-[#fef3c7] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {messageTab === 'inbox' ? (
            <div className="space-y-2.5">
              {messages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => onMarkMessageRead(msg.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                    msg.read
                      ? 'bg-white border-[#f3e4c3]'
                      : 'bg-[#fffbeb] border-[#f59e0b]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-bold text-[#292012] leading-snug">
                      {msg.title}
                    </h3>
                    {!msg.read && (
                      <span className="text-[10px] font-bold text-[#d97706] shrink-0">
                        New
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#786446] leading-relaxed">
                    {msg.body}
                  </p>
                  <div className="mt-2 font-mono-num text-[10px] text-[#9c8665]">
                    {msg.createdAt}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {ANNOUNCEMENTS.map((ann) => (
                <div
                  key={ann.id}
                  className="bg-white border border-[#f3e4c3] rounded-2xl p-3.5 space-y-1.5 shadow-[0_2px_8px_rgba(180,115,12,0.05)]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#786446]">
                    <span className="inline-flex items-center gap-1 font-bold text-[#b45309]">
                      <Bell className="w-3.5 h-3.5" />
                      {ann.category}
                    </span>
                    <span>{ann.dateLabel}</span>
                  </div>
                  <h3 className="text-xs font-bold text-[#292012]">{ann.title}</h3>
                  <p className="text-xs text-[#786446] leading-relaxed">{ann.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Large Order Detail Modal */}
      {selectedOrder && (() => {
        const detail = orders.find((o) => o.id === selectedOrder.id) || selectedOrder;
        const isConfirmed = detail.status === 'အတည်ပြုပြီး';
        const isRejected = detail.status === 'ပယ်ဖျက်ပြီး';
        const playerIdDisplay = detail.gameServerId
          ? `${detail.gameUserId} (${detail.gameServerId})`
          : detail.gameUserId;
        const defaultRejectedText =
          'Order ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။';
        const hasCustomRejectReason =
          Boolean(detail.adminNote) && detail.adminNote !== defaultRejectedText;

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => setSelectedOrder(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
          >
            <div
              className="w-full max-w-[430px] sm:max-w-lg bg-[#fdf8ee] rounded-t-3xl sm:rounded-2xl border border-[#e8cfa0] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden w-10 h-1.5 bg-[#e8cfa0] rounded-full mx-auto mt-2.5 shrink-0" />

              {/* Modal Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#f3e4c3] bg-white shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2
                      id="order-detail-title"
                      className="text-sm font-bold text-[#292012] font-mono-num truncate"
                    >
                      Order {detail.orderNo}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#fef3c7] text-[#b45309] text-[10px] font-extrabold shrink-0">
                      {detail.serverRegion}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#786446] truncate">
                    {detail.gameTitle} · {detail.packageName} × {detail.quantity}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Close order detail modal"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#786446] hover:bg-[#fffaf0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 overflow-y-auto space-y-3.5">
                {/* Total Price & Status Card */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-[#786446]">
                        Total Price (စုစုပေါင်း ကျသင့်ငွေ)
                      </div>
                      <div className="font-mono-num text-xl font-extrabold text-[#d97706] mt-0.5">
                        {formatMmk(detail.totalPriceMmk)}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#786446] mt-0.5">
                        {formatMmk(detail.unitPriceMmk)} × {detail.quantity}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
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

                  {/* Status Approval Note */}
                  <div
                    className={`text-xs rounded-xl px-3.5 py-2.5 border leading-relaxed ${
                      isConfirmed
                        ? 'bg-emerald-50/70 border-emerald-200 text-[#15803d]'
                        : isRejected
                          ? 'bg-red-50/70 border-red-200 text-red-700'
                          : 'bg-[#fffaf0] border-[#e8cfa0] text-[#b45309]'
                    }`}
                  >
                    <div className="font-bold">
                      {isConfirmed
                        ? 'အတည်ပြုပြီး — ဂိမ်း ID ထဲသို့ ပေးပို့အတည်ပြုပြီးပါပြီ။'
                        : isRejected
                          ? hasCustomRejectReason
                            ? `ပယ်ဖျက်ပြီး — အကြောင်းပြချက်: ${detail.adminNote} (Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ)`
                            : `ပယ်ဖျက်ပြီး — ${defaultRejectedText}`
                          : 'Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်'}
                    </div>
                    {!isConfirmed && !isRejected && (
                      <div className="text-[11px] text-[#786446] mt-0.5">
                        Shop Owner စစ်ဆေးအတည်ပြုပြီးသည်နှင့် ဂိမ်းအကောင့်ထဲသို့ ထည့်သွင်းပေးပါမည်။
                      </div>
                    )}
                    {isRejected && (
                      <div className="text-[11px] text-red-600 mt-0.5">
                        {formatMmk(detail.totalPriceMmk)} ကို သင့် Wallet ထဲသို့ ပြန်လည်ထည့်သွင်းပေးပြီးပါပြီ။
                      </div>
                    )}
                  </div>
                </div>

                {/* Full Order Information Card */}
                <div className="bg-white border border-[#f3e4c3] rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f3e4c3]">
                    <div>
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Order ID
                      </div>
                      <div className="font-mono-num text-sm font-extrabold text-[#292012]">
                        {detail.orderNo}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(detail.orderNo, 'order', 'Order ID')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#292012] hover:bg-[#fef3c7] cursor-pointer"
                    >
                      {copiedField === 'order' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803d]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#d97706]" />
                          <span>Copy Order ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Game Name (ဂိမ်းအမည်)
                      </div>
                      <div className="font-bold text-[#292012] mt-0.5">
                        {detail.gameTitle}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Pack / Item (ဝယ်ယူသည့် ပစ္စည်း)
                      </div>
                      <div className="font-bold text-[#292012] mt-0.5">
                        {detail.packageName} × {detail.quantity}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Selected Server (ဆာဗာ)
                      </div>
                      <div className="font-bold text-[#292012] mt-0.5">
                        {detail.serverRegion}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Order Date &amp; Time (အချိန်)
                      </div>
                      <div className="font-mono-num font-bold text-[#292012] mt-0.5">
                        {detail.createdAt}
                      </div>
                    </div>
                  </div>

                  {/* Player Game ID & Server ID Box */}
                  <div className="pt-2.5 border-t border-[#f3e4c3] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-[#9c8665]">
                        Player Game ID &amp; Server ID
                      </div>
                      <div className="font-mono-num text-sm font-extrabold text-[#292012] mt-0.5 break-all">
                        {playerIdDisplay}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          playerIdDisplay,
                          'player',
                          'Player ID',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fffaf0] border border-[#e8cfa0] text-[11px] font-bold text-[#292012] hover:bg-[#fef3c7] cursor-pointer shrink-0"
                    >
                      {copiedField === 'player' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803d]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#d97706]" />
                          <span>Copy Player ID</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Modal Footer Actions */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(detail.orderNo, 'order', 'Order ID')
                    }
                    className="flex-1 h-11 rounded-xl bg-white border border-[#e8cfa0] text-[#292012] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#fef3c7] cursor-pointer"
                  >
                    {copiedField === 'order' ? (
                      <>
                        <Check className="w-4 h-4 text-[#15803d]" />
                        <span>Copied {detail.orderNo}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#d97706]" />
                        <span>Copy {detail.orderNo}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="flex-1 h-11 rounded-xl bg-[#292012] text-[#fef3c7] text-xs font-bold hover:bg-[#3a2e1b] cursor-pointer"
                  >
                    ပိတ်မည် (Close)
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
