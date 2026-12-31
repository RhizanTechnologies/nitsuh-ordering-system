'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { useTranslation } from '@/lib/i18n';
import { tr } from '@/lib/tr';
import { useCenterActiveTab } from '@/lib/useCenterActiveTab';
import { useModalBackHandler } from '@/lib/useModalBackHandler';
import { MenuItemCard } from '@/components/MenuItemCard';
import { CardGridSkeleton } from '@/components/ui';

const MAX_QUANTITY = 999;
const gridClass = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4';
const inputClass =
  'w-full bg-white border border-stone-300 rounded-xl px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600';

/** Full-page beU order entry. The order goes straight to the kitchen and skips the cashier. */
export function BeuOrderView() {
  const { t } = useTranslation();
  const router = useRouter();
  const [menu, setMenu] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [discountPercent, setDiscountPercent] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState('ALL');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customer, setCustomer] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const tabsRef = useCenterActiveTab(categoryId);
  useModalBackHandler(reviewOpen, () => setReviewOpen(false));

  const loadMenu = () => {
    setLoading(true);
    setLoadFailed(false);
    fetchApi('/menu/items')
      .then((items) => setMenu(Array.isArray(items) ? items : []))
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMenu();
    fetchApi('/orders/beu-settings')
      .then((s) => setDiscountPercent(Number(s.discountPercent)))
      .catch(() => {});
  }, []);

  const categories = useMemo(() => {
    const byId = new Map<string, any>();
    menu.forEach((m) => m.category && byId.set(m.category.id, m.category));
    return Array.from(byId.values()).sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [menu]);

  // A search looks through the whole menu, whichever category is open
  const query = search.trim().toLowerCase();
  const visible = menu.filter((m) =>
    query
      ? `${m.name} ${m.category?.name || ''}`.toLowerCase().includes(query)
      : categoryId === 'ALL' || m.category?.id === categoryId,
  );

  const lines = menu.filter((m) => cart[m.id] > 0).map((item) => ({ item, quantity: cart[item.id] }));
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const subtotal = lines.reduce((sum, l) => sum + Number(l.item.price) * l.quantity, 0);
  const discount = Number(((subtotal * (discountPercent || 0)) / 100).toFixed(2));

  const change = (id: string, delta: number) =>
    setCart((prev) => ({ ...prev, [id]: Math.min(MAX_QUANTITY, Math.max(0, (prev[id] || 0) + delta)) }));

  const send = async () => {
    if (sending || lines.length === 0) return;
    setSending(true);
    setError('');
    try {
      await fetchApi('/orders/beu', {
        method: 'POST',
        body: JSON.stringify({
          customerName: customer.trim() || 'beU Delivery',
          externalRef: reference.trim() || undefined,
          notes: notes.trim() || undefined,
          items: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })),
        }),
      });
      // The new ticket on the kitchen screen is the confirmation
      router.replace('/kds');
    } catch (err: any) {
      setError(err?.message || 'Failed to record beU order');
      setSending(false);
    }
  };

  const orderPanel = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {lines.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-600">
            <ShoppingBag className="w-7 h-7 mx-auto mb-2 text-stone-400" />
            {tr("Tap a product to add it.")}
          </div>
        ) : (
          <ul className="divide-y divide-stone-200">
            {lines.map(({ item, quantity }) => (
              <li key={item.id} className="py-2.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-stone-900 break-words">{tr(item.name)}</div>
                  <div className="text-xs text-stone-600 tabular-nums">
                    {(Number(item.price) * quantity).toFixed(2)} {tr("ETB")}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => change(item.id, -1)}
                    aria-label={tr("Decrease quantity")}
                    className="w-9 h-9 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-black tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => change(item.id, 1)}
                    aria-label={tr("Increase quantity")}
                    className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2">
          {[
            { value: reference, set: setReference, label: t('kds_beu_ref_ph', 'beU Order Ref # (optional)') },
            { value: customer, set: setCustomer, label: t('kds_beu_customer_ph', 'Customer / Rider name (optional)') },
            { value: notes, set: setNotes, label: tr("Kitchen notes (optional)...") },
          ].map((field) => (
            <input
              key={field.label}
              type="text"
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
              placeholder={field.label}
              aria-label={field.label}
              className={inputClass}
            />
          ))}
        </div>
      </div>

      <div className="border-t border-stone-200 p-4 space-y-3 flex-shrink-0">
        <dl className="text-sm tabular-nums space-y-1">
          {discount > 0 && (
            <>
              <div className="flex justify-between text-stone-600">
                <dt>{tr("Subtotal")}</dt>
                <dd>{subtotal.toFixed(2)} {tr("ETB")}</dd>
              </div>
              <div className="flex justify-between text-stone-600">
                <dt>{t('dash_beu_fee', 'beU Discount')} ({discountPercent}%)</dt>
                <dd>-{discount.toFixed(2)} {tr("ETB")}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between text-base font-black text-stone-900">
            <dt>{tr("Total")}</dt>
            <dd>{(subtotal - discount).toFixed(2)} {tr("ETB")}</dd>
          </div>
        </dl>
        {error && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs font-semibold text-rose-800">{tr(error)}</div>
        )}
        <button
          type="button"
          onClick={send}
          disabled={sending || lines.length === 0}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-500 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
        >
          {sending && <Loader2 className="w-4 h-4 animate-spin" />}
          {sending ? t('waiter_sending', 'Sending...') : t('kds_beu_send', 'Send beU Order to Kitchen')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      <section className="flex-1 min-w-0 flex flex-col min-h-0">
        <div className="bg-white border-b border-stone-200 px-4 pt-3 space-y-3 flex-shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/kds')}
              aria-label={tr("Back to kitchen")}
              title={tr("Back to kitchen")}
              className="w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center cursor-pointer flex-shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-black text-stone-900">{t('kds_beu_title', 'Record beU Delivery Order')}</h1>
              <p className="text-xs text-stone-600">{t('kds_beu_desc', 'Goes directly to Kitchen & Owner report (skips Cashier)')}</p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('kds_search_menu_ph', 'Search menu items...')}
                aria-label={t('kds_search_menu_ph', 'Search menu items...')}
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
          <div ref={tabsRef} className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
            {[{ id: 'ALL', name: '' }, ...categories].map((c) => {
              const active = !query && categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  data-active={active}
                  aria-pressed={active}
                  onClick={() => {
                    setSearch('');
                    setCategoryId(c.id);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex-shrink-0 cursor-pointer ${
                    active ? 'bg-emerald-600 text-white' : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                  }`}
                >
                  {c.id === 'ALL' ? t('common_all', 'All Menu') : tr(c.name)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {loading ? (
            <CardGridSkeleton variant="menu" count={8} gridClassName={gridClass} />
          ) : loadFailed ? (
            <div className="py-16 text-center text-sm text-stone-700 space-y-3">
              <p>{tr("The menu could not be loaded.")}</p>
              <button type="button" onClick={loadMenu} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                {tr("Try again")}
              </button>
            </div>
          ) : visible.length === 0 ? (
            <p className="py-16 text-center text-sm text-stone-600">{t('kds_no_menu_items', 'No menu items found.')}</p>
          ) : (
            <div className={gridClass}>
              {visible.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  fullName
                  quantity={cart[item.id] || 0}
                  onAdd={(it) => change(it.id, 1)}
                  onUpdateQuantity={(it, delta) => change(it.id, delta)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Phones and tablets: the order opens from this bar */}
        <div className="lg:hidden bg-white border-t border-stone-200 p-3 flex-shrink-0">
          <button
            type="button"
            onClick={() => setReviewOpen(true)}
            disabled={count === 0}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-600 text-white text-sm font-black flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="tabular-nums">{count} {t('waiter_items', 'items')}</span>
            <span className="tabular-nums">{tr("Review order")} · {(subtotal - discount).toFixed(2)} {tr("ETB")}</span>
          </button>
        </div>
      </section>

      <aside className="hidden lg:flex flex-col w-80 xl:w-96 bg-white border-l border-stone-200 flex-shrink-0 min-h-0">
        <h2 className="px-4 py-3 border-b border-stone-200 text-sm font-black text-stone-900 flex-shrink-0">
          {tr("This order")} <span className="text-stone-600 tabular-nums">({count})</span>
        </h2>
        <div className="flex-1 min-h-0">{orderPanel}</div>
      </aside>

      {reviewOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-stone-900/50 flex items-end" onClick={() => setReviewOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("This order")}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl w-full h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 flex-shrink-0">
              <h2 className="text-base font-black text-stone-900">{tr("This order")} ({count})</h2>
              <button type="button" onClick={() => setReviewOpen(false)} aria-label={tr("Close")} className="w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{orderPanel}</div>
          </div>
        </div>
      )}
    </div>
  );
}
