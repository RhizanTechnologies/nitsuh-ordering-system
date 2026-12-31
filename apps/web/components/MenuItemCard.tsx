'use client';

import React from 'react';
import { MenuImage } from '@/components/MenuImage';
import { Plus, Minus } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { tr } from '@/lib/tr';

export interface MenuItemCardProps {
  item: {
    id: string;
    name: string;
    price: number | string;
    imageUrl?: string;
    category?: { name?: string };
    prepSection?: string;
    applicableAddons?: any[];
    isDirectSale?: boolean;
    [key: string]: any;
  };
  quantity?: number;
  onAdd: (item: any) => void;
  onUpdateQuantity?: (item: any, delta: number) => void;
  className?: string;
  /** Show the whole name and larger small print instead of cutting them */
  fullName?: boolean;
}

export function MenuItemCard({
  item,
  quantity = 0,
  onAdd,
  onUpdateQuantity,
  className,
  fullName = false,
}: MenuItemCardProps) {
  const { t, lang } = useTranslation();
  const isSelected = quantity > 0;

  const handleClick = () => {
    onAdd(item);
  };

  return (
    <div
      onClick={handleClick}
      className={`group relative bg-white rounded-xl sm:rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden hover:shadow-md ${
        isSelected
          ? 'border-emerald-500 ring-2 ring-emerald-500/25 shadow-sm'
          : 'border-stone-200/90 hover:border-emerald-500/50'
      } ${className || ''}`}
    >
      {/* Full Culinary Image Header (Edge-to-Edge Shadcn Style, No Awkward Cropping) */}
      <div className="relative w-full aspect-[4/3] bg-stone-100 overflow-hidden flex-shrink-0">
        <MenuImage
          src={item.imageUrl}
          alt={item.name}
          categoryName={item.category?.name}
          prepSection={item.prepSection}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Selected Count Badge Overlay */}
        {isSelected && (
          <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 z-10 bg-emerald-600 text-white font-black text-[11px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-full shadow-md flex items-center gap-0.5 sm:gap-1">
            <span>x{quantity}</span>
          </div>
        )}

        {/* Station Tag */}
        {item.prepSection && !fullName && (
          <div className="absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 z-10 bg-black/60 backdrop-blur-xs text-white text-[8px] sm:text-[9px] font-extrabold px-1.5 py-0.5 rounded-md uppercase tracking-wider">
            {tr(item.prepSection)}
          </div>
        )}
      </div>

      {/* Card Content: Category Tag, Dish Title */}
      <div className="p-2 sm:p-3.5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <span
              className={`font-bold uppercase tracking-wider ${
                fullName ? 'hidden sm:block text-[11px] text-stone-600' : 'text-[9px] sm:text-[10px] text-stone-400 block truncate'
              }`}
            >
              {tr(item.category?.name) || t('menu_products', 'Dish')}
            </span>
          </div>
          <h3
            className={`font-heading font-black text-stone-900 leading-snug group-hover:text-emerald-700 transition ${
              fullName ? 'text-sm sm:text-base break-words' : 'text-xs sm:text-base line-clamp-1'
            }`}
            title={item.name}
          >
            {tr(item.name)}
          </h3>
        </div>

        {/* Card Footer: Price & Add / Stepper */}
        <div className="flex items-center justify-between gap-1 sm:gap-2 mt-2 sm:mt-3 pt-2 sm:pt-2.5 border-t border-stone-100">
          <div>
            <div className="text-xs sm:text-base font-black text-stone-900 tracking-tight whitespace-nowrap">
              {Number(item.price).toFixed(2)}{' '}
              <span className={`font-bold ${fullName ? 'text-[11px] text-stone-600' : 'text-[9px] sm:text-[10px] text-stone-500'}`}>{lang === 'am' ? 'ብር' : 'ETB'}</span>
            </div>
          </div>

          {/* Stepper or Quick Add Button */}
          {quantity > 0 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-0.5 sm:gap-1 bg-emerald-600 text-white p-0.5 sm:p-1 rounded-lg sm:rounded-xl shadow-xs"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateQuantity?.(item, -1);
                }}
                className={`${fullName ? 'w-8 h-8' : 'w-5 h-5 sm:w-6 sm:h-6'} rounded-md sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 flex items-center justify-center cursor-pointer transition active:scale-90`}
                title={tr("Decrease quantity")}
              >
                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
              </button>
              <span className="text-[11px] sm:text-xs font-black px-1 sm:px-1.5 min-w-[14px] sm:min-w-[18px] text-center select-none font-mono">
                {quantity}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateQuantity?.(item, 1);
                }}
                className={`${fullName ? 'w-8 h-8' : 'w-5 h-5 sm:w-6 sm:h-6'} rounded-md sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 flex items-center justify-center cursor-pointer transition active:scale-90`}
                title={tr("Increase quantity")}
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd(item);
                }}
                className="h-7 sm:h-8 px-2 sm:px-3 rounded-lg sm:rounded-xl bg-stone-100 hover:bg-emerald-600 text-stone-700 hover:text-white font-bold text-[11px] sm:text-xs flex items-center gap-0.5 sm:gap-1 transition shadow-2xs cursor-pointer group-hover:bg-emerald-600 group-hover:text-white active:scale-95 whitespace-nowrap"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[2.5]" />
                <span>{t('common_add', 'Add')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Active Bottom Green Accent Bar (ClaPos style when in order) */}
      {isSelected && <div className="h-1 w-full bg-emerald-500" />}
    </div>
  );
}
