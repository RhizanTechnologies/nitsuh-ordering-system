'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, LayoutGrid, Loader2, Search, ShoppingBag, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { useTranslation } from '@/lib/i18n';
import { createRequestIds } from '@/lib/request-id';
import { dateLocale, tr } from '@/lib/tr';
import { useModalBackHandler } from '@/lib/useModalBackHandler';
import { CategoryRail, getCategoryIcon } from '@/components/CategoryRail';
import { MenuImage } from '@/components/MenuImage';
import { CardGridSkeleton } from '@/components/ui';

const MAX_DIGITS = 3; // the server takes up to 999 of one product
const gridClass = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4';
const inputClass =
  'w-full bg-white border border-stone-300 rounded-xl px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600';
const choiceClass = (active: boolean) =>
  `w-full px-3 py-2.5 rounded-xl border text-left text-sm font-bold cursor-pointer transition ${
    active ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600' : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
  }`;

/** Date in Addis Ababa, as YYYY-MM-DD */
const addisDay = (daysAgo = 0) => new Date(Date.now() + 3 * 3600_000 - daysAgo * 24 * 3600_000).toISOString().slice(0, 10);
const showDay = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const usesStock = (item: any) => (item.isDirectSale ? !!item.directIngredientId : (item.recipe?.ingredients?.length || 0) > 0);

function AmountInput({
  label,
  value,
  onChange,
  autoFocus,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoFocus={autoFocus}
      value={value}
      placeholder="0"
      aria-label={label}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS))}
      className={`h-11 bg-white border border-stone-300 rounded-full text-center text-base font-black text-stone-900 tabular-nums placeholder:text-stone-400 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 ${className}`}
    />
  );
}

/** Tap to select, then type the amount on the card itself. */
function BatchProductCard({
  item,
  amount,
  autoFocus,
  onToggle,
  onAmount,
}: {
  item: any;
  /** undefined while the product is not selected */
  amount: string | undefined;
  autoFocus: boolean;
  onToggle: () => void;
  onAmount: (value: string) => void;
}) {
  const selected = amount !== undefined;
  return (
    <div
      className={`rounded-2xl border overflow-hidden flex flex-col transition-colors ${
        selected ? 'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50' : 'border-stone-200 bg-white hover:border-stone-300'
      }`}
    >
      <button type="button" aria-pressed={selected} onClick={onToggle} className="text-left cursor-pointer flex-1 flex flex-col">
        <div className="relative w-full aspect-[2/1] sm:aspect-[4/3] bg-stone-100 overflow-hidden">
          <MenuImage
            src={item.imageUrl}
            alt={item.name}
            categoryName={item.category?.name}
            prepSection={item.prepSection}
            className="w-full h-full object-cover"
          />
          {selected && (
            <span className="absolute top-2 right-2 bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
              {tr('Selected')}
            </span>
          )}
        </div>
        <div className="p-3 flex items-start gap-2.5">
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
              selected ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-stone-50 border-stone-300'
            }`}
          >
            {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
          <span className="min-w-0">
            <span className="block text-base sm:text-sm font-black text-stone-900 leading-snug break-words line-clamp-2">{tr(item.name)}</span>
            <span className="block text-sm sm:text-xs text-stone-600 mt-0.5 tabular-nums">
              {Number(item.price).toFixed(2)} {tr('ETB')}
            </span>
          </span>
        </div>
      </button>
      {selected && (
        <label className="mx-3 mb-3 pt-3 border-t border-emerald-200 flex items-center justify-between gap-2 text-sm font-bold text-stone-900">
          {tr('Quantity')}
          <AmountInput
            label={`${tr('Quantity')}: ${tr(item.name)}`}
            value={amount}
            onChange={onAmount}
            autoFocus={autoFocus}
            className="w-24 min-w-0"
          />
        </label>
      )}
    </div>
  );
}

/** Owner only: records many products in one go, without the cashier and kitchen steps. */
export function BatchOrderView() {
  const { t } = useTranslation();
  const router = useRouter();
  const [menu, setMenu] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [categoryId, setCategoryId] = useState('ALL');
  const [search, setSearch] = useState('');
  // Selected products with the amount as typed; empty until the Owner types one
  const [cart, setCart] = useState<Record<string, string>>({});
  // The product just tapped, so its amount box is ready for typing
  const [focusId, setFocusId] = useState('');
  const [day, setDay] = useState('');
  const [countRevenue, setCountRevenue] = useState<boolean | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const requestIdsRef = useRef(createRequestIds());

  const closeTop = () => {
    if (saving) return;
    if (confirmOpen) setConfirmOpen(false);
    else setReviewOpen(false);
  };
  useModalBackHandler(confirmOpen || reviewOpen, closeTop);

  const loadMenu = () => {
    setLoading(true);
    setLoadFailed(false);
    fetchApi('/menu/items')
      .then((items) => setMenu(Array.isArray(items) ? items : []))
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  };
  useEffect(loadMenu, []);

  const categories = useMemo(() => {
    const byId = new Map<string, any>();
    menu.forEach((m) => m.category && byId.set(m.category.id, m.category));
    const picked = (id: string) =>
      menu.filter((m) => (id === 'ALL' || m.category?.id === id) && cart[m.id] !== undefined).length;
    return [
      { id: 'ALL', label: 'All Menu', icon: LayoutGrid, badge: picked('ALL') },
      ...Array.from(byId.values())
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
        .map((c) => ({ id: c.id, label: c.name, icon: getCategoryIcon(c.name), badge: picked(c.id) })),
    ];
  }, [menu, cart]);

  // A search looks through the whole menu, whichever category is open
  const query = search.trim().toLowerCase();
  const visible = menu.filter((m) =>
    query
      ? `${m.name} ${m.category?.name || ''}`.toLowerCase().includes(query)
      : categoryId === 'ALL' || m.category?.id === categoryId,
  );

  const lines = menu.filter((m) => cart[m.id] !== undefined).map((item) => ({ item, quantity: Number(cart[item.id]) || 0 }));
  const withoutAmount = lines.find((l) => l.quantity === 0);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const menuTotal = lines.reduce((sum, l) => sum + Number(l.item.price) * l.quantity, 0);
  const withoutStock = lines.filter((l) => !usesStock(l.item));
  const ready = lines.length > 0 && !withoutAmount && !!day && countRevenue !== null;

  const setAmount = (id: string, amount: string) => setCart((prev) => ({ ...prev, [id]: amount }));

  const toggle = (id: string) => {
    setSaved('');
    setFocusId(id);
    setCart((prev) => {
      const { [id]: current, ...rest } = prev;
      return current === undefined ? { ...prev, [id]: '' } : rest;
    });
  };

  const save = async () => {
    if (saving || !ready) return;
    setSaving(true);
    setError('');
    const order = { day, countRevenue, items: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })) };
    try {
      const result = await fetchApi('/orders/batch', {
        method: 'POST',
        // The same ID is sent if a failed save is tried again, so it can never be saved twice
        body: JSON.stringify({ ...order, clientRequestId: requestIdsRef.current.idFor(order) }),
      });
      requestIdsRef.current.done();
      setSaved(tr('{0} saved. Stock is updated.', result.orderNumber));
      setCart({});
      setDay('');
      setCountRevenue(null);
      setReviewOpen(false);
    } catch (err: any) {
      setError(err?.message || 'The batch order could not be saved. Please try again.');
    } finally {
      setConfirmOpen(false);
      setSaving(false);
    }
  };

  const orderPanel = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {lines.length === 0 ? (
          <div className="py-8 text-center text-sm text-stone-600">
            <ShoppingBag className="w-7 h-7 mx-auto mb-2 text-stone-400" />
            {tr('Tap a product to select it, then type the amount.')}
          </div>
        ) : (
          <ul className="divide-y divide-stone-200">
            {lines.map(({ item, quantity }) => (
              <li key={item.id} className="py-2.5 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-stone-900 break-words">{tr(item.name)}</div>
                  <div className="text-xs text-stone-600 tabular-nums">
                    {(Number(item.price) * quantity).toFixed(2)} {tr('ETB')}
                  </div>
                </div>
                <AmountInput
                  label={`${tr('Quantity')}: ${tr(item.name)}`}
                  value={cart[item.id]}
                  onChange={(value) => setAmount(item.id, value)}
                  className={`w-20 ${quantity === 0 ? 'border-amber-500' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => toggle(item.id)}
                  aria-label={`${tr('Remove')}: ${tr(item.name)}`}
                  className="w-10 h-10 rounded-xl text-stone-500 hover:text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-black text-stone-900 mb-2">{tr('Which day is it for?')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Today', value: addisDay() },
              { label: 'Yesterday', value: addisDay(1) },
            ].map((option) => (
              <button key={option.label} type="button" aria-pressed={day === option.value} onClick={() => setDay(option.value)} className={choiceClass(day === option.value)}>
                {tr(option.label)}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={day}
            max={addisDay()}
            onChange={(e) => setDay(e.target.value > addisDay() ? '' : e.target.value)}
            aria-label={tr('Choose another day')}
            className={inputClass}
          />
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-black text-stone-900 mb-2">{tr('Does it count as sales?')}</legend>
          <button type="button" aria-pressed={countRevenue === true} onClick={() => setCountRevenue(true)} className={choiceClass(countRevenue === true)}>
            {tr('Yes, add to revenue')}
            <span className="block text-xs font-medium text-stone-600">{tr('Forgotten or collected orders that were paid')}</span>
          </button>
          <button type="button" aria-pressed={countRevenue === false} onClick={() => setCountRevenue(false)} className={choiceClass(countRevenue === false)}>
            {tr('No, not paid')}
            <span className="block text-xs font-medium text-stone-600">{tr('Your own food. Only stock goes down')}</span>
          </button>
        </fieldset>

        {withoutStock.length > 0 && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900">
            <div className="font-bold flex items-start gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {tr('These have no recipe, so their stock will not go down:')}
            </div>
            <div className="mt-1">{withoutStock.map((l) => tr(l.item.name)).join(', ')}</div>
          </div>
        )}
      </div>

      <div className="border-t border-stone-200 p-4 space-y-3 flex-shrink-0">
        <div className="flex justify-between text-base font-black text-stone-900 tabular-nums">
          <span>{tr('Added to revenue')}</span>
          <span>{countRevenue === null ? '–' : `${(countRevenue ? menuTotal : 0).toFixed(2)} ${tr('ETB')}`}</span>
        </div>
        {error && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs font-semibold text-rose-800">{tr(error)}</div>
        )}
        <button
          type="button"
          onClick={() => {
            setError('');
            setConfirmOpen(true);
          }}
          disabled={!ready}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-600 text-white text-sm font-black cursor-pointer disabled:cursor-not-allowed"
        >
          {withoutAmount
            ? tr('Enter the amount for {0}', withoutAmount.item.name)
            : lines.length > 0 && !day
            ? tr('Choose the day')
            : lines.length > 0 && countRevenue === null
            ? tr('Choose if it counts as sales')
            : tr('Save batch order')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="bg-white border-b border-stone-200 px-4 py-3 flex flex-wrap items-center gap-3 flex-shrink-0">
        <button
          type="button"
          onClick={() => router.push('/pos')}
          aria-label={tr('Back to POS')}
          title={tr('Back to POS')}
          className="w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center cursor-pointer flex-shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-black text-stone-900">{tr('Batch Order')}</h1>
          <p className="text-xs text-stone-600">{tr('Saved at once, without the cashier and kitchen')}</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setFocusId('');
              setSearch(e.target.value);
            }}
            placeholder={t('kds_search_menu_ph', 'Search menu items...')}
            aria-label={t('kds_search_menu_ph', 'Search menu items...')}
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      {saved && (
        <div role="status" className="px-4 py-3 bg-emerald-600 text-white text-sm font-bold flex items-center gap-2 flex-shrink-0">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">{saved}</span>
          <button type="button" onClick={() => setSaved('')} aria-label={tr('Close')} className="p-1 rounded-lg hover:bg-white/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <CategoryRail
          categories={categories}
          activeId={query ? null : categoryId}
          onSelect={(id) => {
            setSearch('');
            setFocusId('');
            setCategoryId(id);
          }}
          className="bg-[#F8F9FA] border-r border-stone-200/70"
        />

        <section className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
            {loading ? (
              <CardGridSkeleton variant="menu" count={8} gridClassName={gridClass} />
            ) : loadFailed ? (
              <div className="py-16 text-center text-sm text-stone-700 space-y-3">
                <p>{tr('The menu could not be loaded.')}</p>
                <button type="button" onClick={loadMenu} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                  {tr('Try again')}
                </button>
              </div>
            ) : visible.length === 0 ? (
              <p className="py-16 text-center text-sm text-stone-600">{t('kds_no_menu_items', 'No menu items found.')}</p>
            ) : (
              <div className={gridClass}>
                {visible.map((item) => (
                  <BatchProductCard
                    key={item.id}
                    item={item}
                    amount={cart[item.id]}
                    autoFocus={focusId === item.id}
                    onToggle={() => toggle(item.id)}
                    onAmount={(value) => setAmount(item.id, value)}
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
              disabled={lines.length === 0}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-600 text-white text-sm font-black flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="tabular-nums">{count} {t('waiter_items', 'items')}</span>
              <span>{tr('Review order')}</span>
            </button>
          </div>
        </section>

        <aside className="hidden lg:flex flex-col w-80 xl:w-96 bg-white border-l border-stone-200 flex-shrink-0 min-h-0">
          <h2 className="px-4 py-3 border-b border-stone-200 text-sm font-black text-stone-900 flex-shrink-0">
            {tr('This order')} <span className="text-stone-600 tabular-nums">({count})</span>
          </h2>
          <div className="flex-1 min-h-0">{orderPanel}</div>
        </aside>
      </div>

      {reviewOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-stone-900/50 flex items-end" onClick={closeTop}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr('This order')}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl w-full h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 flex-shrink-0">
              <h2 className="text-base font-black text-stone-900">{tr('This order')} ({count})</h2>
              <button type="button" onClick={closeTop} aria-label={tr('Close')} className="w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{orderPanel}</div>
          </div>
        </div>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-[60] bg-stone-900/50 flex items-center justify-center p-4" onClick={closeTop}>
          <div role="alertdialog" aria-modal="true" aria-label={tr('Save this batch order?')} onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4">
            <h2 className="text-base font-black text-stone-900">{tr('Save this batch order?')}</h2>
            <dl className="text-sm space-y-2 tabular-nums">
              {[
                [tr('Day'), day ? showDay(day) : ''],
                [tr('Products'), String(count)],
                [tr('Added to revenue'), `${(countRevenue ? menuTotal : 0).toFixed(2)} ${tr('ETB')}`],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-stone-600">{label}</dt>
                  <dd className="font-bold text-stone-900 text-right">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-stone-700">{tr('Kitchen stock goes down now. This cannot be undone, so check the amounts first.')}</p>
            <div className="flex gap-2">
              <button type="button" onClick={closeTop} disabled={saving} className="flex-1 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-bold cursor-pointer disabled:opacity-60">
                {tr('Go back')}
              </button>
              <button type="button" onClick={save} disabled={saving} className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {tr('Save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
