'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check } from 'lucide-react';
import { playKitchenAlarm } from '@/lib/audio';
import { tr } from '@/lib/tr';

const RING_EVERY_MS = 8000;
const STOP_RINGING_AFTER_MS = 2 * 60 * 1000;

const tableLabel = (order: any) => {
  const table = String(order.table?.tableNumber || '').trim().replace(/^(table\s*)+/i, '').replace(/^#+/, '').trim();
  if (table) return table;
  return order.orderType === 'DELIVERY' ? 'beU' : tr('T/A');
};

/**
 * Rings loudly and shows a large flashing bar when an order arrives, until the kitchen presses "Seen" or starts it.
 * Orders already on the screen when it opens do not ring.
 */
export function KitchenOrderAlert({ orders, waiting, loaded }: { orders: any[]; waiting: any[]; loaded: boolean }) {
  const knownIds = useRef<Set<string> | null>(null);
  const [unseenIds, setUnseenIds] = useState<string[]>([]);

  useEffect(() => {
    if (!loaded) return;
    const known = knownIds.current;
    knownIds.current = new Set([...Array.from(known || []), ...orders.map((o) => o.id)]);
    if (!known) return;
    const arrived = waiting.filter((o) => !known.has(o.id)).map((o) => o.id);
    if (arrived.length > 0) setUnseenIds((prev) => [...prev, ...arrived]);
  }, [orders, loaded]);

  const unseen = waiting.filter((o) => unseenIds.includes(o.id));
  const unseenKey = unseen.map((o) => o.id).join(',');

  useEffect(() => {
    if (!unseenKey) return;
    playKitchenAlarm();
    const ring = setInterval(playKitchenAlarm, RING_EVERY_MS);
    const quiet = setTimeout(() => clearInterval(ring), STOP_RINGING_AFTER_MS);
    return () => {
      clearInterval(ring);
      clearTimeout(quiet);
    };
  }, [unseenKey]);

  if (unseen.length === 0) return null;

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-[70] pointer-events-none border-[10px] border-rose-600 motion-safe:animate-pulse" />
      <div role="alert" className="flex-shrink-0 bg-rose-600 text-white px-4 sm:px-6 py-4 flex flex-wrap items-center gap-3 sm:gap-5">
        <BellRing className="w-10 h-10 sm:w-14 sm:h-14 flex-shrink-0 motion-safe:animate-bounce" />
        <div className="min-w-0 flex-1">
          <div className="text-2xl sm:text-4xl font-black leading-tight">{tr('New Kitchen Order!')}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {unseen.map((o) => (
              <span key={o.id} className="px-3 py-1 rounded-xl bg-white text-rose-700 text-lg sm:text-2xl font-black">
                {tableLabel(o)} · #{String(o.orderNumber || '').replace(/^#+/, '')}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setUnseenIds([])}
          className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white hover:bg-rose-50 text-rose-700 text-xl font-black flex items-center justify-center gap-2 cursor-pointer"
        >
          <Check className="w-6 h-6" />
          {tr('Seen')}
        </button>
      </div>
    </>
  );
}
