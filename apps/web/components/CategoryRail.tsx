'use client';

import React from 'react';
import { Cake, Coffee, CupSoda, Drumstick, Layers, Leaf, Pizza, Sandwich, Sparkles, Utensils } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { tr } from '@/lib/tr';

export function getCategoryIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes('burger')) return Sandwich;
  if (n.includes('chicken') || n.includes('meat') || n.includes('beef')) return Drumstick;
  if (n.includes('pizza')) return Pizza;
  if (n.includes('fries') || n.includes('snack') || n.includes('side')) return Sparkles;
  if (n.includes('drink') || n.includes('beverage') || n.includes('soda') || n.includes('juice') || n.includes('water')) return CupSoda;
  if (n.includes('coffee') || n.includes('tea') || n.includes('latte')) return Coffee;
  if (n.includes('dessert') || n.includes('cake') || n.includes('bakery')) return Cake;
  if (n.includes('fasting') || n.includes('salad') || n.includes('vegan')) return Leaf;
  if (n.includes('addon') || n.includes('add-on') || n.includes('extra') || n.includes('modifier')) return Layers;
  return Utensils;
}

export interface RailCategory {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Number in the green bubble, e.g. items in the order */
  badge?: number;
  /** Number of products, shown under the name */
  count?: number;
}

/** Vertical category buttons on the left of a product list. */
export function CategoryRail({
  categories,
  activeId,
  onSelect,
  className = '',
}: {
  categories: RailCategory[];
  activeId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const { lang } = useTranslation();
  // There is no room for both languages of a name such as "Breakfast / ቁርስ"
  const nameOf = (label: string) => (lang === 'am' ? tr(label) : label.split(' / ')[0]);

  return (
    <aside
      className={`flex w-20 sm:w-24 py-2 sm:py-3 px-0.5 sm:px-1.5 space-y-1 sm:space-y-1.5 overflow-y-auto no-scrollbar flex-shrink-0 flex-col pb-6 ${className}`}
    >
      {categories.map(({ id, label, icon: Icon, badge = 0, count }) => {
        const isActive = activeId === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            title={nameOf(label)}
            onClick={() => onSelect(id)}
            className={`w-full flex flex-col items-center justify-center py-2 sm:py-2.5 px-0.5 sm:px-1 rounded-2xl transition text-center gap-1 group cursor-pointer relative ${
              isActive
                ? 'bg-white shadow-xs border border-emerald-500/40 text-emerald-800 font-black'
                : 'text-stone-700 hover:text-stone-900 hover:bg-stone-200/50'
            }`}
          >
            <div className="relative">
              <div
                className={`w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-xl flex items-center justify-center transition ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 shadow-2xs border border-stone-200/70 group-hover:border-stone-300'
                }`}
              >
                <Icon className="w-4 h-4 md:w-5 md:h-5" />
              </div>
              {badge > 0 && (
                <span className="absolute -top-1 -right-1.5 bg-emerald-600 text-white text-[9px] font-black min-w-4 h-4 px-0.5 rounded-full flex items-center justify-center ring-2 ring-white shadow-xs">
                  {badge}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-bold leading-tight break-words max-w-full">
              {nameOf(label)}
            </span>
            {count !== undefined && <span className="text-[11px] font-semibold text-stone-600 tabular-nums leading-none">{count}</span>}
          </button>
        );
      })}
    </aside>
  );
}
