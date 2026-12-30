'use client';

import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { tr } from '@/lib/tr';

interface IngredientPickerProps {
  ingredients: any[];
  addedIds: string[];
  onPick: (ingredient: any) => void;
  onCreateNew?: () => void;
  inputRef: React.RefObject<HTMLInputElement>;
}

/** Search box with a tappable list under it. The list opens in the page itself, so it never covers the recipe. */
export function IngredientPicker({ ingredients, addedIds, onPick, onCreateNew, inputRef }: IngredientPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [highlighted, setHighlighted] = useState(0);

  const categories = useMemo(
    () => Array.from(new Set(ingredients.map((i) => i.category).filter(Boolean))).sort() as string[],
    [ingredients],
  );

  // A search looks through every category
  const query = search.trim().toLowerCase();
  const matches = ingredients.filter((i) =>
    query ? `${i.name} ${i.category || ''} ${tr(i.category) || ''}`.toLowerCase().includes(query) : !category || i.category === category,
  );
  const selectable = matches.filter((i) => !addedIds.includes(i.id));
  const current = selectable[Math.min(highlighted, selectable.length - 1)];

  const close = () => {
    setOpen(false);
    setSearch('');
    setHighlighted(0);
  };

  const pick = (ingredient: any) => {
    close();
    onPick(ingredient);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setHighlighted((h) => Math.max(0, Math.min(selectable.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && current) pick(current);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className={`rounded-2xl border bg-white transition ${open ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-stone-300'}`}>
      <div className="relative flex items-center">
        <Search className="w-5 h-5 absolute left-4 text-stone-500 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={search}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setHighlighted(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={tr('Search and add an ingredient...')}
          aria-label={tr('Search and add an ingredient...')}
          autoComplete="off"
          className="w-full bg-transparent rounded-2xl pl-12 pr-14 py-3.5 text-sm font-semibold text-stone-900 placeholder:text-stone-500 focus:outline-none"
        />
        {open && (
          <button
            type="button"
            onClick={close}
            aria-label={tr('Close')}
            className="absolute right-2 w-10 h-10 rounded-xl text-stone-600 hover:bg-stone-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="border-t border-stone-200">
          {!query && categories.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar px-3 pt-3">
              {['', ...categories].map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => {
                    setCategory(c);
                    setHighlighted(0);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex-shrink-0 cursor-pointer ${
                    category === c ? 'bg-emerald-600 text-white' : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                  }`}
                >
                  {c ? tr(c) : tr('All')}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-72 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {matches.map((ing) => {
              const added = addedIds.includes(ing.id);
              const price = Number(ing.currentCostPerBaseUnit) || 0;
              return (
                <button
                  key={ing.id}
                  type="button"
                  disabled={added}
                  onClick={() => pick(ing)}
                  className={`text-left rounded-xl border px-3 py-2.5 flex items-center gap-3 ${
                    added
                      ? 'bg-stone-50 border-stone-200 text-stone-500'
                      : `cursor-pointer hover:bg-emerald-50 hover:border-emerald-500 ${
                          query && ing.id === current?.id ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-stone-200'
                        }`
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold break-words">{ing.name}</span>
                    <span className="block text-xs text-stone-600 tabular-nums">
                      {price > 0 ? `${Number(price.toFixed(4))} ${tr('ETB')} / ${tr(ing.baseUnit?.symbol)}` : tr('No price yet')}
                    </span>
                  </span>
                  {added ? (
                    <span className="flex items-center gap-1 text-xs font-bold flex-shrink-0">
                      <Check className="w-4 h-4" /> {tr('Added')}
                    </span>
                  ) : (
                    <Plus className="w-5 h-5 text-emerald-700 flex-shrink-0" />
                  )}
                </button>
              );
            })}
            {matches.length === 0 && (
              <div className="sm:col-span-2 py-6 text-center text-sm text-stone-600 space-y-3">
                <p>{tr('No ingredient found.')}</p>
                {onCreateNew && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onCreateNew();
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                  >
                    {tr('Create a new ingredient')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
