'use client';

import React, { useEffect } from 'react';
import { getSocket } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import {
  dispatchNotification,
  requestNotificationPermission,
  getNotificationPermission,
} from '@/lib/notifications';
import { NotificationToastContainer } from '@/components/NotificationToastContainer';

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAppStore();

  useEffect(() => {
    if (!currentUser) return;
    const socket = getSocket();
    const role = currentUser.role;
    const isKitchen = role === 'KITCHEN_STAFF' || role === 'HEAD_CHEF';
    const isBarista = role === 'BARISTA';
    const isStorekeeper = role === 'MAIN_STOREKEEPER' || role === 'KITCHEN_STOREKEEPER';
    const isWaiter = role === 'WAITER';
    const isCashier = role === 'CASHIER';
    const isOwnerOrManager = role === 'OWNER' || role === 'MANAGER';

    // Helper: inspect order item prep sections (fallback true if items not populated)
    const hasBaristaItems = (order: any) =>
      !Array.isArray(order?.items) ||
      order.items.length === 0 ||
      order.items.some((itm: any) => itm.status !== 'CANCELLED' && itm.menuItem?.prepSection === 'BAR_COFFEE');

    const hasKitchenItems = (order: any) =>
      !Array.isArray(order?.items) ||
      order.items.length === 0 ||
      order.items.some((itm: any) => itm.status !== 'CANCELLED' && itm.menuItem?.prepSection !== 'BAR_COFFEE');

    // A. KITCHEN / BARISTA ORDER READY (Alert Waiter, Cashier, Manager & Owner)
    const handleOrderReady = (order: any) => {
      if (!(isWaiter || isCashier || isOwnerOrManager)) return;
      const orderNum = order?.orderNumber ? `#${String(order.orderNumber).replace(/^#+/, '')}` : 'Order';
      const tbl = order?.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway';

      dispatchNotification({
        type: 'ORDER_READY',
        title: `Order Ready for Pickup!`,
        message: `${orderNum} for ${tbl} is marked READY.`,
        url: isWaiter ? '/waiter' : '/pos',
        orderNumber: orderNum,
        tableNumber: tbl,
      });
    };

    // B. NEW WAITER ORDER NOTE (Alert Cashier, Manager & Owner)
    const handleNewOrderNote = (orderNote: any) => {
      if (!(isCashier || isOwnerOrManager)) return;
      const orderNum = orderNote?.orderNumber ? `#${String(orderNote.orderNumber).replace(/^#+/, '')}` : 'Draft Note';
      const tbl = orderNote?.tableNumber ? `Table ${orderNote.tableNumber}` : 'Dining';

      dispatchNotification({
        type: 'WAITER_NOTE',
        title: `New Waiter Slip Submitted`,
        message: `${orderNum} (${tbl}) received from Waiter. Ready for cashier review.`,
        url: '/pos',
        orderNumber: orderNum,
        tableNumber: tbl,
      });
    };

    // C. ORDER CONFIRMED (Alert matching Kitchen/Barista station, Waiter, Manager & Owner)
    const handleOrderConfirmed = (order: any) => {
      const shouldNotifyKitchen = isKitchen && hasKitchenItems(order);
      const shouldNotifyBarista = isBarista && hasBaristaItems(order);
      if (!(shouldNotifyKitchen || shouldNotifyBarista || isWaiter || isOwnerOrManager)) return;

      const orderNum = order?.orderNumber ? `#${String(order.orderNumber).replace(/^#+/, '')}` : 'Order';
      const tbl = order?.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway';

      dispatchNotification({
        type: 'ORDER_CREATED',
        title: `Order Confirmed & Sent to Kitchen`,
        message: `${orderNum} (${tbl}) is now queued for preparation.`,
        url: isBarista ? '/barista' : isKitchen ? '/kds' : isWaiter ? '/waiter' : '/pos',
        orderNumber: orderNum,
        tableNumber: tbl,
      });
    };

    // D. ORDER STATUS CHANGED (In Preparation, Served, Cancelled)
    const handleStatusChanged = (order: any) => {
      if (!order?.status) return;
      const orderNum = order?.orderNumber ? `#${String(order.orderNumber).replace(/^#+/, '')}` : 'Order';
      const tbl = order?.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway';

      if (order.status === 'IN_PREPARATION') {
        if (isWaiter) {
          dispatchNotification({
            type: 'STATUS_UPDATE',
            title: `Order Now Preparing`,
            message: `${orderNum} (${tbl}) is now being prepared.`,
            url: '/waiter',
            orderNumber: orderNum,
            tableNumber: tbl,
          });
        }
      } else if (order.status === 'SERVED') {
        if (isCashier || isOwnerOrManager) {
          dispatchNotification({
            type: 'STATUS_UPDATE',
            title: `Order Served`,
            message: `${orderNum} (${tbl}) has been served to the customer.`,
            url: '/pos',
            orderNumber: orderNum,
            tableNumber: tbl,
          });
        }
      } else if (order.status === 'CANCELLED') {
        const shouldNotifyKitchen = isKitchen && hasKitchenItems(order);
        const shouldNotifyBarista = isBarista && hasBaristaItems(order);
        if (shouldNotifyKitchen || shouldNotifyBarista || isWaiter || isCashier || isOwnerOrManager) {
          dispatchNotification({
            type: 'STATUS_UPDATE',
            title: `Order Cancelled`,
            message: `${orderNum} (${tbl}) was cancelled.`,
            url: isBarista ? '/barista' : isKitchen ? '/kds' : isWaiter ? '/waiter' : '/pos',
            orderNumber: orderNum,
            tableNumber: tbl,
          });
        }
      }
    };

    // E. STOCK LOW ALERT (Alert Owner, Manager, Storekeepers & Kitchen)
    const handleStockLowAlert = (alert: any) => {
      if (!(isOwnerOrManager || isStorekeeper || isKitchen)) return;
      const itemName = alert?.itemName || alert?.name || 'Stock item';
      const currentQty = alert?.currentStock ?? alert?.quantity ?? 'Low';
      const unit = alert?.unit || '';
      const loc = alert?.locationName ? ` (${alert.locationName})` : '';

      dispatchNotification({
        type: 'STOCK_ALERT',
        title: `Low Stock Warning!`,
        message: `${itemName}${loc} has reached low threshold (${currentQty} ${unit} remaining).`,
        url: '/inventory',
      });
    };

    // F. STOCK TRANSFER DISPATCHED OR RECEIVED (Alert Owner, Manager, Storekeepers & Kitchen)
    const handleTransferUpdated = (transfer: any) => {
      if (!(isOwnerOrManager || isStorekeeper || isKitchen)) return;
      const status = String(transfer?.status || 'UPDATED').toUpperCase();
      const statusLabel =
        status === 'PENDING'
          ? 'Requested'
          : status === 'DISPATCHED'
            ? 'Dispatched'
            : status === 'RECEIVED'
              ? 'Received'
              : status;
      dispatchNotification({
        type: 'TRANSFER_ALERT',
        title: `Inventory Transfer ${statusLabel}`,
        message: `Stock transfer #${transfer?.id?.slice(0, 6) || ''} is now marked ${status}.`,
        url: '/inventory',
      });
    };

    socket.on('kitchen:order_ready', handleOrderReady);
    socket.on('waiter:new_order_note', handleNewOrderNote);
    socket.on('order:confirmed', handleOrderConfirmed);
    socket.on('order:status_changed', handleStatusChanged);
    socket.on('stock:low_alert', handleStockLowAlert);
    socket.on('stock:transfer_updated', handleTransferUpdated);

    return () => {
      socket.off('kitchen:order_ready', handleOrderReady);
      socket.off('waiter:new_order_note', handleNewOrderNote);
      socket.off('order:confirmed', handleOrderConfirmed);
      socket.off('order:status_changed', handleStatusChanged);
      socket.off('stock:low_alert', handleStockLowAlert);
      socket.off('stock:transfer_updated', handleTransferUpdated);
    };
  }, [currentUser]);

  return (
    <>
      <NotificationToastContainer />
      {children}
    </>
  );
}
