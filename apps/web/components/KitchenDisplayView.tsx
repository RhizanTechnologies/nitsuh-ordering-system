'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAppStore } from '@/lib/store';
import { fetchApi, getSocket } from '@/lib/api';
import { ChefHat, Flame, CheckCircle, Clock, Utensils, AlertTriangle, X, Volume2, Undo2, Check, Loader2, RefreshCw, Calendar, History, Search, Coffee } from 'lucide-react';
import { playKitchenChime, playReadyChime } from '@/lib/audio';
import { calculatePrepTime } from '@/lib/timer-utils';
import { Button, Badge, KdsBoardSkeleton, TopRefreshBar } from '@/components/ui';
import { useTranslation } from '@/lib/i18n';

// Clean helpers for formatting and high-contrast badges across themes
const formatOrderNumber = (num: any) => {
  const str = String(num || '').trim().replace(/^#+/, '');
  return `#${str}`;
};

const getPrepBadge = (prep: any) => {
  if (prep.delayStatus === 'DELAYED') {
    return {
      dot: 'bg-rose-500',
      badge: 'bg-rose-50 text-rose-800 border-rose-200 font-bold',
    };
  }
  if (prep.delayStatus === 'WARNING') {
    return {
      dot: 'bg-amber-400',
      badge: 'bg-amber-50 text-amber-800 border-amber-200 font-bold',
    };
  }
  return {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200 font-bold',
  };
};

const formatTableDisplay = (tableNum?: string | null) => {
  if (!tableNum) return '🍽️ Table Assigned';
  const cleaned = tableNum.trim().replace(/^(table\s*)+/gi, '').replace(/^#+/g, '').trim();
  return `🍽️ Table ${cleaned || tableNum.trim()}`;
};

const isKitchenItem = (item: any) => item?.status !== 'CANCELLED' && item?.menuItem?.prepSection !== 'BAR_COFFEE';

const getKitchenStage = (order: any): 'NEW' | 'PREPARING' | 'READY' => {
  const kitchenItems = (order?.items || []).filter(isKitchenItem);
  if (kitchenItems.length === 0) return 'READY';
  const allReadyOrServed = kitchenItems.every((i: any) => i.status === 'READY' || i.status === 'SERVED');
  if (allReadyOrServed) return 'READY';
  const anyPreparing = kitchenItems.some((i: any) => i.status === 'PREPARING' || i.status === 'READY');
  if (anyPreparing || order.status === 'IN_PREPARATION') return 'PREPARING';
  return 'NEW';
};

export function KitchenDisplayView() {
  const { currentUser } = useAppStore();
  const { t } = useTranslation();
  const [viewMode, setViewMode] = useState<'LIVE' | 'HISTORY'>('LIVE');
  const [orders, setOrders] = useState<any[]>([]);
  const [historyOrders, setHistoryOrders] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState<'today' | 'yesterday' | '3_days' | 'all' | 'specific' | 'range'>('today');
  const [historySpecificDate, setHistorySpecificDate] = useState('');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DONE' | 'CANCELLED'>('ALL');
  const [mobileTab, setMobileTab] = useState<'NEW' | 'PREPARING' | 'READY'>('NEW');
  const [toastError, setToastError] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ orderId: string; prevStatus: string; orderNumber: string } | null>(null);
  const [completedItemIds, setCompletedItemIds] = useState<Record<string, boolean>>({});
  const [loadingOrderIds, setLoadingOrderIds] = useState<Record<string, boolean>>({});
  const [audioPrompt, setAudioPrompt] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [, setTick] = useState(0);

  const toggleItemCompleted = (itemId: string) => {
    setCompletedItemIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const enableAudio = () => {
    try {
      playKitchenChime();
      setAudioPrompt(false);
    } catch (e) {
      // ignore
    }
  };

  const loadActiveOrders = () => {
    setIsRefreshing(true);
    return fetchApi('/orders?statuses=CONFIRMED,IN_PREPARATION,READY')
      .then((data) => {
        if (Array.isArray(data)) {
          const kitchenOnly = data.filter((o: any) => (o.items || []).some(isKitchenItem));
          const unique = Array.from(new Map(kitchenOnly.map((o: any) => [o.id, o])).values());
          setOrders(unique);
        }
        setLastRefreshed(new Date());
      })
      .catch((err) => console.error('Failed to load kitchen orders', err))
      .finally(() => {
        setIsRefreshing(false);
        setInitialLoading(false);
      });
  };

  const loadHistoryOrders = () => {
    setHistoryLoading(true);
    return fetchApi('/orders?statuses=CONFIRMED,IN_PREPARATION,READY,SERVED,COMPLETED,CANCELLED&limit=250')
      .then((data) => {
        if (Array.isArray(data)) {
          const unique = Array.from(new Map(data.map((o: any) => [o.id, o])).values());
          setHistoryOrders(unique);
        }
      })
      .catch((err) => console.error('Failed to load kitchen history orders', err))
      .finally(() => setHistoryLoading(false));
  };

  useEffect(() => {
    loadActiveOrders();

    // Live timer tick every 1 second
    const timerInterval = setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);

    // 3-minute automatic fallback refresh to support continuous kitchen operations
    const autoRefreshInterval = setInterval(() => {
      loadActiveOrders();
    }, 3 * 60 * 1000);

    const socket = getSocket();

    const handleOrderConfirmed = (newOrder: any) => {
      if (!(newOrder?.items || []).some(isKitchenItem)) return;
      playKitchenChime();
      setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    };

    const handleKitchenStatus = (updatedOrder: any) => {
      setOrders((prev) => {
        if (['SERVED', 'COMPLETED', 'CANCELLED'].includes(updatedOrder.status) || !(updatedOrder?.items || []).some(isKitchenItem)) {
          return prev.filter((o) => o.id !== updatedOrder.id);
        }
        const exists = prev.some((o) => o.id === updatedOrder.id);
        return exists ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)) : [updatedOrder, ...prev];
      });
    };

    const handleKitchenReady = (readyOrder: any) => {
      if (!(readyOrder?.items || []).some(isKitchenItem)) return;
      playReadyChime();
      setOrders((prev) =>
        prev.map((o) => (o.id === readyOrder.id ? readyOrder : o))
      );
    };

    socket.on('order:confirmed', handleOrderConfirmed);
    socket.on('kitchen:order_status', handleKitchenStatus);
    socket.on('kitchen:order_ready', handleKitchenReady);
    socket.on('order.confirmed', handleOrderConfirmed);
    socket.on('order.updated', handleKitchenStatus);
    socket.on('order.status_changed', handleKitchenStatus);

    return () => {
      clearInterval(timerInterval);
      clearInterval(autoRefreshInterval);
      socket.off('order:confirmed', handleOrderConfirmed);
      socket.off('kitchen:order_status', handleKitchenStatus);
      socket.off('kitchen:order_ready', handleKitchenReady);
      socket.off('order.confirmed', handleOrderConfirmed);
      socket.off('order.updated', handleKitchenStatus);
      socket.off('order.status_changed', handleKitchenStatus);
    };
  }, []);

  useEffect(() => {
    if (viewMode === 'HISTORY' && historyOrders.length === 0) {
      loadHistoryOrders();
    }
  }, [viewMode]);

  const updateStatus = async (orderId: string, status: string) => {
    if (loadingOrderIds[orderId]) return;
    setLoadingOrderIds((prev) => ({ ...prev, [orderId]: true }));

    try {
      const current = orders.find((o) => o.id === orderId);
      const stationItemStatus =
        status === 'IN_PREPARATION' ? 'PREPARING' : status === 'READY' ? 'READY' : status === 'SERVED' ? 'SERVED' : null;

      const updated =
        stationItemStatus && status !== 'SERVED'
          ? await fetchApi(`/orders/${orderId}/station-status`, {
              method: 'PATCH',
              body: JSON.stringify({
                station: 'KITCHEN',
                status: stationItemStatus,
                actorUserId: currentUser?.id,
              }),
            })
          : await fetchApi(`/orders/${orderId}/status`, {
              method: 'PATCH',
              body: JSON.stringify({
                status,
                actorUserId: currentUser?.id,
              }),
            });

      if (current && ['READY', 'SERVED'].includes(status)) {
        setUndoToast({
          orderId,
          prevStatus: current.status,
          orderNumber: formatOrderNumber(current.orderNumber),
        });
        setTimeout(() => setUndoToast(null), 6000);
      }

      setOrders((prev) => {
        if (['SERVED', 'COMPLETED', 'CANCELLED'].includes(status)) {
          return prev.filter((o) => o.id !== orderId);
        }
        return prev.map((o) => (o.id === orderId ? updated : o));
      });
      setToastError(null);
    } catch (err: any) {
      setToastError(err.message || 'Error updating order status');
      setTimeout(() => setToastError(null), 5000);
    } finally {
      setLoadingOrderIds((prev) => ({ ...prev, [orderId]: false }));
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    try {
      await fetchApi(`/orders/${undoToast.orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: undoToast.prevStatus,
          actorUserId: currentUser?.id,
        }),
      });
      setUndoToast(null);
      loadActiveOrders();
    } catch (err: any) {
      setToastError('Failed to undo order status');
    }
  };

  const newOrders = orders.filter((o) => getKitchenStage(o) === 'NEW');
  const preparingOrders = orders.filter((o) => getKitchenStage(o) === 'PREPARING');
  const readyOrders = orders.filter((o) => getKitchenStage(o) === 'READY');

  const filteredHistoryOrders = useMemo(() => {
    const toYMD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    const todayStr = toYMD(now);
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yesterdayStr = toYMD(yest);
    const threeDaysAgo = new Date(now);
    threeDaysAgo.setDate(now.getDate() - 2);
    const threeDaysStr = toYMD(threeDaysAgo);

    return historyOrders.filter((o) => {
      const orderYmd = toYMD(new Date(o.createdAt));
      if (historyDateFilter === 'today' && orderYmd !== todayStr) return false;
      if (historyDateFilter === 'yesterday' && orderYmd !== yesterdayStr) return false;
      if (historyDateFilter === '3_days' && orderYmd < threeDaysStr) return false;
      if (historyDateFilter === 'specific' && historySpecificDate && orderYmd !== historySpecificDate) return false;
      if (historyDateFilter === 'range') {
        if (historyStartDate && orderYmd < historyStartDate) return false;
        if (historyEndDate && orderYmd > historyEndDate) return false;
      }

      if (historyStatusFilter === 'ACTIVE' && !['CONFIRMED', 'IN_PREPARATION', 'READY'].includes(o.status)) return false;
      if (historyStatusFilter === 'DONE' && !['SERVED', 'COMPLETED'].includes(o.status)) return false;
      if (historyStatusFilter === 'CANCELLED' && o.status !== 'CANCELLED') return false;

      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        const num = String(o.orderNumber || '').toLowerCase();
        const tbl = String(o.table?.tableNumber || '').toLowerCase();
        const hasItem = (o.items || []).some((i: any) => String(i.menuItem?.name || '').toLowerCase().includes(q));
        if (!num.includes(q) && !tbl.includes(q) && !hasItem) return false;
      }
      return true;
    });
  }, [historyOrders, historyDateFilter, historySpecificDate, historyStartDate, historyEndDate, historyStatusFilter, historySearch]);

  // Set initial mobile tab once on load - NEVER interrupt cooks while viewing tickets (BUG-029)
  const initialTabSetRef = useRef(false);
  useEffect(() => {
    if (!initialTabSetRef.current && orders.length > 0) {
      if (newOrders.length > 0) setMobileTab('NEW');
      else if (preparingOrders.length > 0) setMobileTab('PREPARING');
      else if (readyOrders.length > 0) setMobileTab('READY');
      initialTabSetRef.current = true;
    }
  }, [orders.length, newOrders.length, preparingOrders.length, readyOrders.length]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#F8F9FA] text-stone-900 font-sans relative transition-colors">
      {/* Clean Top KDS Bar - Matching Waiter and POS Style */}
      <div className="bg-white border-b border-stone-200/90 px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 flex-shrink-0 z-10 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/90 flex items-center justify-center flex-shrink-0 shadow-2xs">
            <ChefHat className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-700" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black tracking-tight text-stone-900 flex items-center gap-2 truncate">
              <span className="truncate">{t('kds_title', 'Kitchen Display (KDS)')}</span>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-bold flex-shrink-0">
                LIVE
              </span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {/* Live vs Today & History Switcher */}
          <div className="flex items-center bg-stone-100 p-1 rounded-xl border border-stone-200">
            <button
              type="button"
              onClick={() => setViewMode('LIVE')}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'LIVE' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t('kds_live_tab', 'Live')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('HISTORY')}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'HISTORY' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <History className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t('kds_history_tab', 'Today & History')}</span>
            </button>
          </div>

          {/* Live Counters (Desktop 3-column view; mobile & tablet use interactive stage bar below) */}
          {viewMode === 'LIVE' && (
          <div className="hidden lg:flex items-center gap-2 lg:gap-3 text-xs font-bold flex-shrink-0">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/90 shadow-2xs whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>{newOrders.length} {t('kds_new_short', 'New')}</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200/90 shadow-2xs whitespace-nowrap">
              <Flame className="w-3.5 h-3.5 text-orange-600" />
              <span>{preparingOrders.length} {t('kds_cooking_short', 'Cooking')}</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/90 shadow-2xs whitespace-nowrap">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>{readyOrders.length} {t('kds_ready_short', 'Ready')}</span>
            </div>
          </div>
          )}

          {/* Manual Refresh + Auto 3m Indicator */}
          <button
            type="button"
            onClick={() => (viewMode === 'HISTORY' ? loadHistoryOrders() : loadActiveOrders())}
            disabled={isRefreshing || historyLoading}
            title={
              lastRefreshed
                ? `${t('kds_refresh', 'Refresh Orders')} • ${t('kds_auto_3m', 'Auto-refresh every 3m')} (${lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                : `${t('kds_refresh', 'Refresh Orders')} (${t('kds_auto_3m', 'Auto-refresh 3m')})`
            }
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-700 hover:text-stone-950 text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-60 active:scale-95 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${(isRefreshing || historyLoading) ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('kds_refresh', 'Refresh')}</span>
            <span className="text-[10px] font-semibold text-stone-500 hidden md:inline">• 3m</span>
          </button>
        </div>
      </div>

      <TopRefreshBar active={isRefreshing && !initialLoading} />

      {/* Floating In-App Toast Notification */}
      {toastError && (
        <div className="mx-3 mt-2 p-3 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-xs text-rose-800 shadow-md relative z-20 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span className="font-semibold">{toastError}</span>
          </div>
          <button
            onClick={() => setToastError(null)}
            className="p-1 hover:bg-rose-100 rounded-lg text-rose-600 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {viewMode === 'HISTORY' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4">
          {/* Date & Search Assessment Controls (Moved from Cashier) */}
          <div className="bg-white border border-stone-200 rounded-3xl p-3.5 sm:p-4 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {([
                  { id: 'today', label: t('pos_today', 'Today') },
                  { id: 'yesterday', label: t('pos_yesterday', 'Yesterday') },
                  { id: '3_days', label: t('pos_past_3_days', 'Past 3 Days') },
                  { id: 'all', label: t('pos_all_days', 'All Days') },
                  { id: 'specific', label: t('pos_specific_date', 'Specific Date') },
                  { id: 'range', label: t('pos_date_range', 'Date Range') },
                ] as const).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setHistoryDateFilter(preset.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                      historyDateFilter === preset.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder={t('kds_search_orders', 'Search order #, table, item...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {historyDateFilter === 'specific' && (
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <input
                  type="date"
                  value={historySpecificDate}
                  onChange={(e) => setHistorySpecificDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold bg-stone-50"
                />
              </div>
            )}

            {historyDateFilter === 'range' && (
              <div className="flex items-center gap-2 flex-wrap">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <input
                  type="date"
                  value={historyStartDate}
                  onChange={(e) => setHistoryStartDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold bg-stone-50"
                />
                <span className="text-xs text-stone-400">→</span>
                <input
                  type="date"
                  value={historyEndDate}
                  onChange={(e) => setHistoryEndDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold bg-stone-50"
                />
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-stone-100">
              {([
                { id: 'ALL', label: `${t('common_all', 'All')} (${filteredHistoryOrders.length})` },
                { id: 'ACTIVE', label: t('kds_status_active', 'In Kitchen') },
                { id: 'DONE', label: t('kds_status_done', 'Served / Completed') },
                { id: 'CANCELLED', label: t('kds_status_cancelled', 'Cancelled') },
              ] as const).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setHistoryStatusFilter(st.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    historyStatusFilter === st.id
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {historyLoading ? (
            <KdsBoardSkeleton />
          ) : filteredHistoryOrders.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-3xl p-12 text-center text-xs text-stone-500">
              {t('kds_no_history_orders', 'No orders found for the selected period.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredHistoryOrders.map((order) => (
                <div key={order.id} className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-black text-stone-900">{formatOrderNumber(order.orderNumber)}</span>
                      <span className="text-xs font-bold text-stone-600 truncate">
                        {order.orderType === 'TAKEAWAY' ? t('pos_takeaway', 'Takeaway') : formatTableDisplay(order.table?.tableNumber)}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                        order.status === 'COMPLETED' || order.status === 'SERVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : order.status === 'CANCELLED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500 flex items-center justify-between">
                    <span>{new Date(order.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    {order.waiter?.name && <span>{order.waiter.name}</span>}
                  </div>
                  <div className="border-t border-stone-100 pt-2 space-y-1">
                    {(order.items || []).map((itm: any) => (
                      <div key={itm.id} className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-800 truncate">
                          <span className="font-black text-stone-900 mr-1">{itm.quantity}×</span>
                          {itm.menuItem?.name || 'Item'}
                        </span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${itm.menuItem?.prepSection === 'BAR_COFFEE' ? 'bg-amber-50 text-amber-800' : 'bg-stone-100 text-stone-600'}`}>
                          {itm.menuItem?.prepSection === 'BAR_COFFEE' ? '☕' : '🍳'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : initialLoading && orders.length === 0 ? (
        <KdsBoardSkeleton />
      ) : (
        <>
          {/* Mobile & Tablet Stage Switcher (<lg): Clean Equal Grid Tabs */}
      <div className="lg:hidden grid grid-cols-3 p-1 bg-white border border-stone-200/90 rounded-2xl mx-3 sm:mx-5 mt-2.5 mb-1 gap-1 sm:gap-1.5 flex-shrink-0 shadow-2xs">
        <button
          onClick={() => setMobileTab('NEW')}
          className={`py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer min-w-0 ${
            mobileTab === 'NEW'
              ? 'bg-amber-500 text-white shadow-xs font-black'
              : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
          }`}
        >
          <span className="flex items-center gap-1 min-w-0 max-w-full">
            <span className="flex-shrink-0">🟡</span>
            <span className="truncate">{t('kds_new_orders', 'New')}</span>
          </span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black flex-shrink-0 ${
            mobileTab === 'NEW' ? 'bg-black/20 text-white' : 'bg-stone-100 text-stone-600'
          }`}>
            {newOrders.length}
          </span>
        </button>

        <button
          onClick={() => setMobileTab('PREPARING')}
          className={`py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer min-w-0 ${
            mobileTab === 'PREPARING'
              ? 'bg-orange-500 text-white shadow-xs font-black'
              : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
          }`}
        >
          <span className="flex items-center gap-1 min-w-0 max-w-full">
            <span className="flex-shrink-0">🔥</span>
            <span className="truncate">{t('kds_cooking', 'Cooking')}</span>
          </span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black flex-shrink-0 ${
            mobileTab === 'PREPARING' ? 'bg-black/20 text-white' : 'bg-stone-100 text-stone-600'
          }`}>
            {preparingOrders.length}
          </span>
        </button>

        <button
          onClick={() => setMobileTab('READY')}
          className={`py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer min-w-0 ${
            mobileTab === 'READY'
              ? 'bg-emerald-600 text-white shadow-xs font-black'
              : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
          }`}
        >
          <span className="flex items-center gap-1 min-w-0 max-w-full">
            <span className="flex-shrink-0">✅</span>
            <span className="truncate">{t('kds_ready', 'Ready')}</span>
          </span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black flex-shrink-0 ${
            mobileTab === 'READY' ? 'bg-black/20 text-white' : 'bg-stone-100 text-stone-600'
          }`}>
            {readyOrders.length}
          </span>
        </button>
      </div>

      {/* Kanban Board: 3 Columns on Desktop (lg+), Active Stage Grid (1 col mobile, 2 cols tablet) on <lg */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 p-3 sm:p-5 overflow-y-auto relative no-scrollbar">
        {/* Column 1: New Confirmed Orders */}
        <div className={`${mobileTab === 'NEW' ? 'flex' : 'hidden lg:flex'} flex-col bg-stone-100/70 border border-stone-200/90 rounded-3xl p-3.5 sm:p-4 shadow-xs min-h-[300px]`}>
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-stone-200/80 flex-shrink-0">
            <span className="text-xs font-black uppercase tracking-wider text-amber-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>1. {t('kds_new_orders', 'New Tickets')} ({newOrders.length})</span>
            </span>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 content-start overflow-y-auto no-scrollbar">
            {newOrders.length === 0 ? (
              <div className="col-span-full h-32 flex flex-col items-center justify-center text-xs text-stone-400">
                <Clock className="w-6 h-6 mb-1 text-stone-400 stroke-1" />
                <span>{t('kds_awaiting_orders', 'No new tickets waiting')}</span>
              </div>
            ) : (
              newOrders.map((order) => {
                const prep = calculatePrepTime(order.createdAt);
                const prepStyle = getPrepBadge(prep);
                const isLoading = Boolean(loadingOrderIds[order.id]);
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200/90 hover:border-amber-400 rounded-2xl p-4 shadow-xs transition flex flex-col justify-between"
                  >
                    <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                      <span className="text-base font-black text-stone-900 flex-shrink-0">
                        {formatOrderNumber(order.orderNumber)}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end min-w-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border whitespace-nowrap ${prepStyle.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prepStyle.dot}`} />
                          {prep.formattedTime}
                        </span>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap max-w-full truncate ${
                          order.orderType === 'TAKEAWAY'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-stone-100 text-stone-800 border-stone-200'
                        }`}>
                          {order.orderType === 'TAKEAWAY' ? '🛍️ TAKEAWAY' : formatTableDisplay(order.table?.tableNumber)}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-stone-500 mb-2 flex items-center justify-between">
                      <div>
                        {order.orderType === 'TAKEAWAY' && order.customerName && (
                          <span>{t('kds_guest', 'Guest:')} <strong className="text-stone-900 font-bold">{order.customerName}</strong> • </span>
                        )}
                        <span>{t('kds_server', 'Server:')} <strong className="text-stone-800 font-bold">{order.waiter?.name || 'Counter'}</strong></span>
                      </div>
                    </div>

                    {/* Order Note Callout if any */}
                    {order.notes && (
                      <div className="mb-2.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-start gap-1.5">
                        <span className="font-bold text-amber-800 flex-shrink-0">{t('kds_note', 'Note:')}</span>
                        <span className="break-words">{order.notes}</span>
                      </div>
                    )}

                    {/* Items list */}
                    <div className="space-y-1.5 mb-3 border-t border-b border-stone-100 py-2.5">
                      {order.items.filter(isKitchenItem).map((item: any) => (
                        <div
                          key={item.id}
                          onClick={() => toggleItemCompleted(item.id)}
                          className={`p-1.5 rounded-xl cursor-pointer transition select-none ${
                            completedItemIds[item.id]
                              ? 'opacity-40 line-through bg-stone-100'
                              : 'hover:bg-stone-50'
                          }`}
                          title="Click to check off prepared item"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-stone-900 bg-stone-100 px-1.5 py-0.5 rounded-md">{item.quantity}x</span>
                              <span className="text-stone-800 font-bold">{item.menuItem?.name || item.name || 'Dish'}</span>
                            </div>
                            {completedItemIds[item.id] && (
                              <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                            )}
                          </div>
                          {item.specialInstructions && (
                            <div className="text-[10px] text-amber-800 italic pl-7 mt-0.5">
                              &ldquo;{item.specialInstructions}&rdquo;
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    </div>

                    <button
                      disabled={isLoading}
                      onClick={() => updateStatus(order.id, 'IN_PREPARATION')}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Starting Prep...</span>
                        </>
                      ) : (
                        <>
                          <Flame className="w-4 h-4" />
                          <span>{t('kds_start_cooking', 'Accept & Start Prep')}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: In Preparation */}
        <div className={`${mobileTab === 'PREPARING' ? 'flex' : 'hidden lg:flex'} flex-col bg-stone-100/70 border border-stone-200/90 rounded-3xl p-3.5 sm:p-4 shadow-xs min-h-[300px]`}>
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-stone-200/80 flex-shrink-0">
            <span className="text-xs font-black uppercase tracking-wider text-orange-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
              <span>2. {t('kds_cooking', 'Cooking / Brewing')} ({preparingOrders.length})</span>
            </span>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 content-start overflow-y-auto no-scrollbar">
            {preparingOrders.length === 0 ? (
              <div className="col-span-full h-32 flex flex-col items-center justify-center text-xs text-stone-400">
                <Flame className="w-6 h-6 mb-1 text-stone-400 stroke-1" />
                <span>{t('kds_all_clear', 'Kitchen is all clear')}</span>
              </div>
            ) : (
              preparingOrders.map((order) => {
                const prep = calculatePrepTime(order.createdAt);
                const prepStyle = getPrepBadge(prep);
                const isLoading = Boolean(loadingOrderIds[order.id]);
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200/90 hover:border-orange-400 rounded-2xl p-4 shadow-xs transition flex flex-col justify-between"
                  >
                    <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                      <span className="text-base font-black text-stone-900 flex-shrink-0">
                        {formatOrderNumber(order.orderNumber)}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end min-w-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border whitespace-nowrap ${prepStyle.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prepStyle.dot}`} />
                          {prep.formattedTime}
                        </span>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap max-w-full truncate ${
                          order.orderType === 'TAKEAWAY'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-stone-100 text-stone-800 border-stone-200'
                        }`}>
                          {order.orderType === 'TAKEAWAY' ? '🛍️ TAKEAWAY' : formatTableDisplay(order.table?.tableNumber)}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-stone-500 mb-2 flex items-center justify-between">
                      <div>
                        {order.orderType === 'TAKEAWAY' && order.customerName && (
                          <span>{t('kds_guest', 'Guest:')} <strong className="text-stone-900 font-bold">{order.customerName}</strong> • </span>
                        )}
                        <span>{t('kds_server', 'Server:')} <strong className="text-stone-800 font-bold">{order.waiter?.name || 'Counter'}</strong></span>
                      </div>
                    </div>

                    {/* Order Note Callout if any */}
                    {order.notes && (
                      <div className="mb-2.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-start gap-1.5">
                        <span className="font-bold text-amber-800 flex-shrink-0">{t('kds_note', 'Note:')}</span>
                        <span className="break-words">{order.notes}</span>
                      </div>
                    )}

                    {/* Items list */}
                    <div className="space-y-1.5 mb-3 border-t border-b border-stone-100 py-2.5">
                      {order.items.filter(isKitchenItem).map((item: any) => (
                        <div
                          key={item.id}
                          onClick={() => toggleItemCompleted(item.id)}
                          className={`p-1.5 rounded-xl cursor-pointer transition select-none ${
                            completedItemIds[item.id]
                              ? 'opacity-40 line-through bg-stone-100'
                              : 'hover:bg-stone-50'
                          }`}
                          title="Click to check off prepared item"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-md">{item.quantity}x</span>
                              <span className="text-stone-800 font-bold">{item.menuItem?.name || item.name || 'Dish'}</span>
                            </div>
                            {completedItemIds[item.id] && (
                              <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                            )}
                          </div>
                          {item.specialInstructions && (
                            <div className="text-[10px] text-amber-800 italic pl-7 mt-0.5">
                              &ldquo;{item.specialInstructions}&rdquo;
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    </div>

                    <button
                      disabled={isLoading}
                      onClick={() => updateStatus(order.id, 'READY')}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Marking Ready...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          <span>{t('kds_mark_ready', 'Mark Order Ready!')}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 3: Ready for Serving */}
        <div className={`${mobileTab === 'READY' ? 'flex' : 'hidden lg:flex'} flex-col bg-stone-100/70 border border-stone-200/90 rounded-3xl p-3.5 sm:p-4 shadow-xs min-h-[300px]`}>
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-stone-200/80 flex-shrink-0">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>3. {t('kds_ready', 'Ready for Service')} ({readyOrders.length})</span>
            </span>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 content-start overflow-y-auto no-scrollbar">
            {readyOrders.length === 0 ? (
              <div className="col-span-full h-32 flex flex-col items-center justify-center text-xs text-stone-400">
                <CheckCircle className="w-6 h-6 mb-1 text-stone-400 stroke-1" />
                <span>{t('kds_awaiting_orders', 'No orders waiting for pickup')}</span>
              </div>
            ) : (
              readyOrders.map((order) => {
                const prep = calculatePrepTime(order.createdAt);
                const prepStyle = getPrepBadge(prep);
                const isLoading = Boolean(loadingOrderIds[order.id]);
                return (
                  <div
                    key={order.id}
                    className="bg-emerald-50/50 border border-emerald-200/90 hover:border-emerald-300 rounded-2xl p-4 shadow-xs transition animate-fade-in flex flex-col justify-between"
                  >
                    <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                      <span className="text-base font-black text-emerald-800 flex-shrink-0">
                        {formatOrderNumber(order.orderNumber)}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end min-w-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border whitespace-nowrap ${prepStyle.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prepStyle.dot}`} />
                          {prep.formattedTime}
                        </span>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap max-w-full truncate ${
                          order.orderType === 'TAKEAWAY'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-emerald-100 text-emerald-900 border-emerald-200'
                        }`}>
                          {order.orderType === 'TAKEAWAY' ? '🛍️ TAKEAWAY' : formatTableDisplay(order.table?.tableNumber)}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-stone-500 mb-2 flex items-center justify-between">
                      <div>
                        {order.customerName && <span>{t('kds_guest', 'Guest:')} <strong className="text-stone-900 font-bold">{order.customerName}</strong> • </span>}
                        <span>{t('kds_server', 'Server:')} <strong className="text-stone-800 font-bold">{order.waiter?.name || 'Counter'}</strong></span>
                      </div>
                    </div>

                    {/* Order Note Callout if any */}
                    {order.notes && (
                      <div className="mb-2.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-start gap-1.5">
                        <span className="font-bold text-amber-800 flex-shrink-0">{t('kds_note', 'Note:')}</span>
                        <span className="break-words">{order.notes}</span>
                      </div>
                    )}

                    {/* Items list */}
                    <div className="space-y-1 mb-3 text-xs border-t border-b border-emerald-100/80 py-2.5">
                      {order.items.filter(isKitchenItem).map((item: any) => (
                        <div key={item.id} className="flex items-center gap-2">
                          <span className="font-bold text-emerald-700 bg-emerald-100/60 px-1.5 py-0.5 rounded-md">{item.quantity}x</span>
                          <span className="font-bold text-stone-800">{item.menuItem?.name || item.name || 'Dish'}</span>
                        </div>
                      ))}
                    </div>
                    </div>

                    <button
                      disabled={isLoading}
                      onClick={() => updateStatus(order.id, 'SERVED')}
                      className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Delivering...</span>
                        </>
                      ) : (
                        <>
                          <Utensils className="w-4 h-4" />
                          <span>{t('kds_bump', 'Delivered & Served')}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
        </>
      )}

      {/* Quick 6-Second Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white border border-stone-700/80 px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200">
          <span className="text-xs font-bold">
            Order <strong className="text-amber-400">{undoToast.orderNumber}</strong> status updated.
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleUndo}
            className="h-7 px-2.5 text-xs font-black bg-amber-500 text-stone-950 hover:bg-amber-400 border-none flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Undo</span>
          </Button>
        </div>
      )}
    </div>
  );
}
