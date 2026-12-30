'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Edit3, Loader2, Plus, ShoppingBag, Truck, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { tr } from '@/lib/tr';
import { useModalBackHandler } from '@/lib/useModalBackHandler';

interface ResellItemsTabProps {
  products: any[];
  stockItems: any[];
  isOwner: boolean;
  onChanged: () => void;
  onMessage: (message: string, type?: 'success' | 'error') => void;
}

type Store = 'MAIN_STORE' | 'KITCHEN_STORE';

const inputClass =
  'w-full bg-white border border-stone-300 rounded-xl px-3 py-2.5 text-sm font-semibold text-stone-900 tabular-nums focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500';
const labelClass = 'block text-xs font-bold text-stone-700 mb-1';

const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const inStore = (stock: any, store: Store) =>
  Number(stock?.balances?.find((b: any) => b.location?.type === store)?.quantity || 0);

/** Items bought ready-made and sold as they are: what is in the house, what they cost and what they sell for. */
export function ResellItemsTab({ products, stockItems, isOwner, onChanged, onMessage }: ResellItemsTabProps) {
  const [setupTarget, setSetupTarget] = useState<any | 'NEW' | null>(null);
  const [deliveryTarget, setDeliveryTarget] = useState<any | null>(null);
  useModalBackHandler(!!setupTarget, () => setSetupTarget(null));
  useModalBackHandler(!!deliveryTarget, () => setDeliveryTarget(null));

  const rows = products
    .filter((p) => p.isDirectSale)
    .map((product) => ({ product, stock: stockItems.find((s) => s.id === product.directIngredientId) }))
    .sort((a, b) => Number(!!a.stock) - Number(!!b.stock) || a.product.name.localeCompare(b.product.name));
  // Two products can share one stock item, so count each stock item once
  const shared = Array.from(new Set(rows.map((r) => r.stock).filter(Boolean)));
  const stockValue = shared.reduce(
    (sum, s) => sum + (inStore(s, 'MAIN_STORE') + inStore(s, 'KITCHEN_STORE')) * Number(s.currentCostPerBaseUnit),
    0,
  );
  const notReady = rows.filter((r) => !r.stock).length;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-black text-stone-900">{tr("Resell items")}</h3>
          <p className="text-xs text-stone-600 mt-0.5">
            {tr("Bought ready-made and sold as they are, such as water and soft drinks. Each sale takes one from the kitchen store.")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[11px] font-semibold text-stone-500">{tr("Worth in the house")}</div>
            <div className="text-sm font-black text-stone-900 tabular-nums">{money(stockValue)} {tr("ETB")}</div>
          </div>
          <button
            onClick={() => setSetupTarget('NEW')}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("Add resell item")}</span>
          </button>
        </div>
      </div>

      {notReady > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-xs font-semibold text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
          <span>
            {tr("{0} items are not set up yet. Until then their stock does not go down and their profit is not correct.", notReady)}
          </span>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="bg-white border border-dashed border-stone-300 rounded-2xl p-8 text-center text-xs text-stone-600">
          <ShoppingBag className="w-7 h-7 mx-auto mb-2 text-stone-400" />
          {tr("No resell items yet.")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {rows.map(({ product, stock }) => {
            const buying = Number(stock?.currentCostPerBaseUnit || 0);
            const selling = Number(product.price);
            const profit = selling - buying;
            const main = inStore(stock, 'MAIN_STORE');
            const kitchen = inStore(stock, 'KITCHEN_STORE');
            const unit = tr(stock?.baseUnit?.symbol);
            return (
              <div
                key={product.id}
                className={`bg-white border rounded-2xl p-4 flex flex-col gap-3 ${stock ? 'border-stone-200' : 'border-amber-300'}`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-black text-stone-900 break-words">{product.name}</div>
                  {stock && stock.name !== product.name && (
                    <div className="text-[11px] text-stone-500 truncate">{tr("Stock:")} {stock.name}</div>
                  )}
                </div>

                {stock ? (
                  <>
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-xl font-black text-stone-900 tabular-nums">{money(main + kitchen)}</span>{' '}
                        <span className="text-xs font-bold text-stone-600">{unit} {tr("in the house")}</span>
                      </div>
                      <div className={`text-[11px] font-semibold tabular-nums text-right ${kitchen <= 0 ? 'text-rose-700' : 'text-stone-600'}`}>
                        {tr("Main:")} {money(main)} · {tr("Kitchen:")} {money(kitchen)}
                      </div>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 border-t border-stone-200 pt-3 tabular-nums">
                      <div>
                        <dt className="text-[11px] text-stone-500">{tr("Buying price")}</dt>
                        <dd className="text-sm font-bold text-stone-900">{money(buying)}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-stone-500">{tr("Selling price")}</dt>
                        <dd className="text-sm font-bold text-stone-900">{money(selling)}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-stone-500">{tr("Profit each")}</dt>
                        <dd className={`text-sm font-bold ${profit > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{money(profit)}</dd>
                      </div>
                    </dl>
                    <div className="flex gap-2 mt-auto">
                      <button
                        onClick={() => setDeliveryTarget({ product, stock })}
                        className="flex-1 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{tr("New delivery")}</span>
                      </button>
                      <button
                        onClick={() => setSetupTarget(product)}
                        className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{tr("Edit")}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs text-stone-600">
                      {tr("Selling price")}: <b className="text-stone-900 tabular-nums">{money(selling)} {tr("ETB")}</b>
                    </div>
                    <button
                      onClick={() => setSetupTarget(product)}
                      className="mt-auto px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {tr("Enter amount and prices")}
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {setupTarget && (
        <SetupModal
          target={setupTarget}
          products={products}
          stockItems={stockItems}
          isOwner={isOwner}
          onClose={() => setSetupTarget(null)}
          onSaved={() => {
            onMessage(tr("Resell item saved"));
            onChanged();
          }}
        />
      )}
      {deliveryTarget && (
        <DeliveryModal
          {...deliveryTarget}
          onClose={() => setDeliveryTarget(null)}
          onSaved={() => {
            onMessage(tr("Delivery added to stock"));
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function Modal({ title, error, saving, onClose, onSubmit, children }: any) {
  return (
    <div className="fixed inset-0 bg-stone-900/50 z-50 flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white text-stone-900 rounded-3xl max-w-md w-full p-5 shadow-2xl border border-stone-200 max-h-[92vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-black break-words min-w-0">{title}</h3>
          <button type="button" onClick={onClose} aria-label={tr("Close")} className="p-2 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
        {error && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-semibold">{tr(error)}</div>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-bold rounded-xl cursor-pointer">
            {tr("Cancel")}
          </button>
          <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {tr("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}

function NumberField({ label, value, onChange, required = true, min = 0 }: any) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step="any"
        min={min}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </label>
  );
}

function SetupModal({ target, products, stockItems, isOwner, onClose, onSaved }: any) {
  const isNew = target === 'NEW';
  const [productId, setProductId] = useState<string>(isNew ? '' : target.id);
  const product = products.find((p: any) => p.id === productId);
  const [stockId, setStockId] = useState<string>('');
  const [buying, setBuying] = useState('');
  const [selling, setSelling] = useState('');
  const [main, setMain] = useState('0');
  const [kitchen, setKitchen] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const showStock = (id: string) => {
    const stock = stockItems.find((s: any) => s.id === id);
    setStockId(stock ? id : '');
    setBuying(stock ? String(Number(stock.currentCostPerBaseUnit)) : '');
    setMain(String(inStore(stock, 'MAIN_STORE')));
    setKitchen(String(inStore(stock, 'KITCHEN_STORE')));
  };

  // Only when another product is picked: a refresh in the background must not undo what was typed
  useEffect(() => {
    setSelling(product ? String(Number(product.price)) : '');
    showStock(product?.directIngredientId || '');
  }, [productId]);

  const stock = stockItems.find((s: any) => s.id === stockId);
  const profit = Number(selling) - Number(buying);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await fetchApi(`/inventory/resell/${productId}`, {
        method: 'POST',
        body: JSON.stringify({
          ingredientId: stockId || undefined,
          buyingPrice: Number(buying),
          sellingPrice: Number(selling),
          // Unchanged counts are left out, so sales made while this was open are kept
          mainQty: Number(main) !== inStore(stock, 'MAIN_STORE') ? Number(main) : undefined,
          kitchenQty: Number(kitchen) !== inStore(stock, 'KITCHEN_STORE') ? Number(kitchen) : undefined,
        }),
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Modal title={isNew ? tr("Add resell item") : product?.name} error={error} saving={saving} onClose={onClose} onSubmit={save}>
      {isNew && (
        <label className="block">
          <span className={labelClass}>{tr("Product on the menu")}</span>
          <select required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputClass}>
            <option value="">{tr("Choose a product")}</option>
            {products
              .filter((p: any) => !p.isDirectSale)
              .map((p: any) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
          </select>
          <span className="block text-[11px] text-stone-500 mt-1">
            {tr("Not on the menu yet? Add it on the Menu page first. A resell item uses this stock and not its recipe.")}
          </span>
        </label>
      )}
      <label className="block">
        <span className={labelClass}>{tr("Stock item")}</span>
        <select value={stockId} onChange={(e) => showStock(e.target.value)} className={inputClass}>
          <option value="">{tr("Create a new stock item with this name")}</option>
          {stockItems.map((s: any) => (
            <option key={s.id} value={s.id}>{s.name} ({tr(s.baseUnit?.symbol)})</option>
          ))}
        </select>
        <span className="block text-[11px] text-stone-500 mt-1">
          {tr("If it is already in your stock, choose it here so it is not counted twice.")}
        </span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={tr("Buying price (one)")} value={buying} onChange={setBuying} />
        <NumberField label={tr("Selling price (one)")} value={selling} onChange={setSelling} min={0.01} />
      </div>
      {buying !== '' && selling !== '' && (
        <p className={`text-xs font-bold tabular-nums ${profit > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
          {tr("Profit each")}: {money(profit)} {tr("ETB")}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={tr("In the main store now")} value={main} onChange={setMain} />
        <NumberField label={tr("In the kitchen now")} value={kitchen} onChange={setKitchen} />
      </div>
      {!isOwner && <p className="text-[11px] text-stone-500">{tr("Only the Owner can lower a stock amount.")}</p>}
    </Modal>
  );
}

function DeliveryModal({ product, stock, onClose, onSaved }: any) {
  const [store, setStore] = useState<Store>('KITCHEN_STORE');
  const [quantity, setQuantity] = useState('');
  const [buying, setBuying] = useState(String(Number(stock.currentCostPerBaseUnit)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await fetchApi(`/inventory/resell/${product.id}/delivery`, {
        method: 'POST',
        body: JSON.stringify({ store, quantity: Number(quantity), buyingPrice: Number(buying) }),
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Modal title={`${tr("New delivery")}: ${product.name}`} error={error} saving={saving} onClose={onClose} onSubmit={save}>
      <label className="block">
        <span className={labelClass}>{tr("Put it in")}</span>
        <select value={store} onChange={(e) => setStore(e.target.value as Store)} className={inputClass}>
          <option value="KITCHEN_STORE">{tr("Kitchen store")}</option>
          <option value="MAIN_STORE">{tr("Main store")}</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={`${tr("How many arrived")} (${tr(stock.baseUnit?.symbol)})`} value={quantity} onChange={setQuantity} />
        <NumberField label={tr("Buying price (one)")} value={buying} onChange={setBuying} />
      </div>
      <p className="text-xs text-stone-600 tabular-nums">
        {tr("Total paid")}: <b className="text-stone-900">{money(Number(quantity) * Number(buying))} {tr("ETB")}</b>
      </p>
      <p className="text-[11px] text-stone-500">{tr("A new buying price is used for sales from now on. Earlier sales keep their old price.")}</p>
    </Modal>
  );
}
