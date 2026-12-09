/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AccountView } from './components/AccountView';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AuthModal } from './components/AuthModal';
import { BottomNav } from './components/BottomNav';
import { GameDetailView } from './components/GameDetailView';
import { HomeView } from './components/HomeView';
import {
  GuideModal,
  NewsEventsModal,
  PaymentGuideModal,
  SupportModal,
} from './components/InfoModals';
import { OrdersView } from './components/OrdersView';
import { PurchaseModal } from './components/PurchaseModal';
import { RechargeView } from './components/RechargeView';
import { ToastContainer } from './components/ToastContainer';
import { TopHeader } from './components/TopHeader';
import { useStoreState } from './hooks/useStoreState';
import type {
  GameItem,
  GamePackage,
  NavTab,
  OrdersSubView,
  PaymentAccount,
  ServerRegion,
  ToastItem,
} from './types/store';

export default function App() {
  const store = useStoreState();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [ordersSubView, setOrdersSubView] = useState<OrdersSubView>('orders');
  const [rechargeHistoryOpen, setRechargeHistoryOpen] = useState(false);

  const [purchaseTarget, setPurchaseTarget] = useState<{
    gameId: string;
    pkg: GamePackage;
    server: ServerRegion;
  } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [paymentGuideAccount, setPaymentGuideAccount] = useState<PaymentAccount | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const selectedGame =
    store.games.find((g) => g.id === selectedGameId) || null;
  const purchaseGame = purchaseTarget
    ? store.games.find((g) => g.id === purchaseTarget.gameId) || null
    : null;

  useEffect(() => {
    document.title = `${store.shopSettings.shopName} — ${store.shopSettings.shopTagline}`;
  }, [store.shopSettings.shopName, store.shopSettings.shopTagline]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--bg-page',
      store.shopSettings.bgColor || '#fdf8ee',
    );
  }, [store.shopSettings.bgColor]);

  const notify = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin') {
        setAdminModalOpen(true);
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search,
        );
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  const handleNavigateTab = useCallback((tab: NavTab) => {
    setActiveTab(tab);
    if (tab !== 'home') {
      setSelectedGameId(null);
    }
    if (tab === 'home') {
      setSelectedGameId(null);
    }
    if (tab === 'recharge') {
      setRechargeHistoryOpen(false);
    }
  }, []);

  const handleNavigateOrders = useCallback((subView: OrdersSubView) => {
    setOrdersSubView(subView);
    setSelectedGameId(null);
    setActiveTab('orders');
  }, []);

  const handleSelectGame = useCallback((game: GameItem) => {
    setSelectedGameId(game.id);
    setActiveTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleConfirmPurchase = useCallback(
    async (params: {
      gameUserId: string;
      gameServerId?: string;
      quantity: number;
      saveIdChecked: boolean;
    }) => {
      if (!purchaseTarget || !purchaseGame) return;

      if (params.saveIdChecked) {
        store.saveGameId(
          purchaseGame.id,
          params.gameUserId,
          params.gameServerId,
        );
      }

      const created = await store.placeOrder({
        gameId: purchaseGame.id,
        gameTitle: purchaseGame.title,
        serverRegion: purchaseTarget.server,
        packageId: purchaseTarget.pkg.id,
        packageName: purchaseTarget.pkg.name,
        quantity: params.quantity,
        unitPriceMmk: purchaseTarget.pkg.priceMmk,
        gameUserId: params.gameUserId,
        gameServerId: params.gameServerId,
      });

      if (!created) {
        notify('Wallet လက်ကျန်ငွေ မလုံလောက်ပါ။', 'error');
        return;
      }

      setPurchaseTarget(null);
      notify(
        `Order ${created.orderNo} တင်သွင်းပြီးပါပြီ! Admin အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်။`,
        'success',
      );
      setOrdersSubView('orders');
      setSelectedGameId(null);
      setActiveTab('orders');
    },
    [purchaseTarget, purchaseGame, store, notify],
  );

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[#292012] pb-20 md:pb-10 transition-colors duration-200">
      <TopHeader
        activeTab={activeTab}
        walletBalance={store.walletBalance}
        user={store.user}
        unreadCount={store.unreadCount}
        shopSettings={store.shopSettings}
        onNavigate={handleNavigateTab}
        onQuickRecharge={() => {
          setRechargeHistoryOpen(false);
          setSelectedGameId(null);
          setActiveTab('recharge');
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSecretTrigger={() => setAdminModalOpen(true)}
      />

      <main className="max-w-[430px] md:max-w-5xl mx-auto px-3 md:px-6 pt-3 md:pt-5">
        {activeTab === 'home' && selectedGame && (
          <GameDetailView
            game={selectedGame}
            games={store.games}
            savedId={store.savedIds[selectedGame.id]}
            onBack={() => setSelectedGameId(null)}
            onGoHome={() => setSelectedGameId(null)}
            onSwitchGame={(game) => setSelectedGameId(game.id)}
            onSelectPackage={(pkg, server) =>
              setPurchaseTarget({ gameId: selectedGame.id, pkg, server })
            }
          />
        )}

        {activeTab === 'home' && !selectedGame && (
          <HomeView
            games={store.games}
            promoSlides={store.promoSlides}
            shopSettings={store.shopSettings}
            unreadCount={store.unreadCount}
            onSelectGame={handleSelectGame}
            onOpenGuide={() => setGuideModalOpen(true)}
            onOpenSupport={() => setSupportModalOpen(true)}
            onOpenNewsEvents={() => setNewsModalOpen(true)}
            onNavigateOrders={handleNavigateOrders}
            onNavigateTab={handleNavigateTab}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            subView={ordersSubView}
            orders={store.orders}
            messages={store.messages}
            unreadCount={store.unreadCount}
            onChangeSubView={setOrdersSubView}
            onMarkMessageRead={store.markMessageRead}
            onMarkAllRead={store.markAllMessagesRead}
            onGoShop={() => handleNavigateTab('home')}
            onNotify={notify}
          />
        )}

        {activeTab === 'recharge' && (
          <RechargeView
            key={rechargeHistoryOpen ? 'history' : 'form'}
            user={store.user}
            walletBalance={store.walletBalance}
            recharges={store.recharges}
            paymentAccounts={store.paymentAccounts}
            initialShowHistory={rechargeHistoryOpen}
            onSubmitRecharge={async (params) => {
              await store.submitRecharge(params);
              notify('Recharge တင်သွင်းမှု လက်ခံရရှိပါပြီ။ Admin စစ်ဆေးနေပါသည်။', 'success');
            }}
            onOpenPaymentGuide={(account) => setPaymentGuideAccount(account)}
            onRequireLogin={() => setAuthModalOpen(true)}
            onNotify={notify}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            user={store.user}
            walletBalance={store.walletBalance}
            ordersCount={store.orders.length}
            rechargesCount={store.recharges.length}
            unreadCount={store.unreadCount}
            savedIds={store.savedIds}
            games={store.games}
            shopSettings={store.shopSettings}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={store.logoutUser}
            onNavigateTab={handleNavigateTab}
            onNavigateOrders={handleNavigateOrders}
            onRemoveSavedId={store.removeSavedGameId}
            onChangeBgColor={(color) => store.updateShopSettings({ bgColor: color })}
            onNotify={notify}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        unreadCount={store.unreadCount}
        onSelectTab={handleNavigateTab}
      />

      <PurchaseModal
        isOpen={Boolean(purchaseTarget && purchaseGame)}
        game={purchaseGame}
        pkg={purchaseTarget?.pkg || null}
        server={purchaseTarget?.server || 'Global'}
        user={store.user}
        walletBalance={store.walletBalance}
        savedId={purchaseGame ? store.savedIds[purchaseGame.id] : undefined}
        onClose={() => setPurchaseTarget(null)}
        onSaveId={store.saveGameId}
        onConfirmPurchase={handleConfirmPurchase}
        onGoToRecharge={() => {
          setPurchaseTarget(null);
          setSelectedGameId(null);
          setActiveTab('recharge');
        }}
        onRequireLogin={() => setAuthModalOpen(true)}
        onNotify={notify}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(account, cloudBal) => store.loginUser(account, cloudBal)}
        onNotify={notify}
      />

      <GuideModal isOpen={guideModalOpen} onClose={() => setGuideModalOpen(false)} />
      <SupportModal
        isOpen={supportModalOpen}
        shopSettings={store.shopSettings}
        onClose={() => setSupportModalOpen(false)}
        onNotify={notify}
      />
      <NewsEventsModal
        isOpen={newsModalOpen}
        games={store.games}
        onClose={() => setNewsModalOpen(false)}
        onSelectGame={handleSelectGame}
      />
      <PaymentGuideModal
        account={paymentGuideAccount}
        onClose={() => setPaymentGuideAccount(null)}
      />

      <AdminPanelModal
        isOpen={adminModalOpen}
        isSyncingCloud={store.isSyncingCloud}
        recharges={store.recharges}
        orders={store.orders}
        shopSettings={store.shopSettings}
        games={store.games}
        paymentAccounts={store.paymentAccounts}
        promoSlides={store.promoSlides}
        onClose={() => setAdminModalOpen(false)}
        onRefreshCloud={() => store.refreshCloudData()}
        onVerifyAdminPin={store.verifyAdminPin}
        onApproveRecharge={store.approveRecharge}
        onRejectRecharge={store.rejectRecharge}
        onApproveOrder={store.approveOrder}
        onRejectOrder={store.rejectOrder}
        onUpdateShopSettings={store.updateShopSettings}
        onUpdateAdminPin={store.updateAdminPin}
        onUpdateGame={store.updateGame}
        onAddGameSlot={store.addGameSlot}
        onUpdatePackage={store.updatePackage}
        onAddPackage={store.addPackage}
        onAddBlankPackageSlots={store.addBlankPackageSlots}
        onDeletePackage={store.deletePackage}
        onUpdatePaymentAccount={store.updatePaymentAccount}
        onAddPaymentAccount={store.addPaymentAccount}
        onDeletePaymentAccount={store.deletePaymentAccount}
        onRestoreDefaultPaymentAccounts={store.restoreDefaultPaymentAccounts}
        onAddPromoSlide={store.addPromoSlide}
        onUpdatePromoSlide={store.updatePromoSlide}
        onDeletePromoSlide={store.deletePromoSlide}
        onResetPromoSlides={store.resetPromoSlides}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
