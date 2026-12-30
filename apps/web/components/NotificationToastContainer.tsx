'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import {
  NotificationItem,
  markNotificationRead,
} from '@/lib/notifications';
import {
  Bell,
  CheckCircle2,
  ChefHat,
  AlertTriangle,
  Boxes,
  ArrowRight,
  X,
  FileText,
  VolumeX,
} from 'lucide-react';
import { tr } from '@/lib/tr';
import { SOUND_STATE_EVENT, isSoundBlocked, unlockSoundOnTouch } from '@/lib/audio';

export function NotificationToastContainer() {
  const router = useRouter();
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<NotificationItem[]>([]);
  const [soundBlocked, setSoundBlocked] = useState(false);

  useEffect(() => {
    const update = () => setSoundBlocked(isSoundBlocked());
    // A moment's wait, because the browser may still allow sound by itself
    const timer = setTimeout(update, 1500);
    window.addEventListener(SOUND_STATE_EVENT, update);
    const stopUnlocking = unlockSoundOnTouch();
    return () => {
      clearTimeout(timer);
      window.removeEventListener(SOUND_STATE_EVENT, update);
      stopUnlocking();
    };
  }, []);

  useEffect(() => {
    const handleNotification = (e: any) => {
      const item: NotificationItem = e.detail;
      if (!item) return;

      setToasts((prev) => [item, ...prev.filter((t) => t.id !== item.id)].slice(0, 4));

      // Auto dismiss after 6 seconds
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== item.id));
      }, 6000);
    };

    window.addEventListener('nitsuh_inapp_notification', handleNotification);
    return () => {
      window.removeEventListener('nitsuh_inapp_notification', handleNotification);
    };
  }, []);

  const dismiss = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    markNotificationRead(id);
  };

  const handleAction = (item: NotificationItem) => {
    dismiss(item.id);
    if (item.url) {
      router.push(item.url);
    }
  };

  if (toasts.length === 0 && !soundBlocked) return null;

  const getStyle = (type: NotificationItem['type']) => {
    switch (type) {
      case 'ORDER_READY':
        return {
          border: 'border-emerald-500/60',
          bg: 'bg-emerald-950 text-white',
          badge: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
          icon: CheckCircle2,
          iconColor: 'text-emerald-400',
        };
      case 'WAITER_NOTE':
        return {
          border: 'border-amber-500/60',
          bg: 'bg-amber-950 text-white',
          badge: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
          icon: FileText,
          iconColor: 'text-amber-400',
        };
      case 'ORDER_CREATED':
        return {
          border: 'border-blue-500/60',
          bg: 'bg-slate-950 text-white',
          badge: 'bg-blue-500/20 text-blue-300 border border-blue-500/30',
          icon: ChefHat,
          iconColor: 'text-blue-400',
        };
      case 'STOCK_ALERT':
        return {
          border: 'border-rose-500/60',
          bg: 'bg-rose-950 text-white',
          badge: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
          icon: AlertTriangle,
          iconColor: 'text-rose-400',
        };
      case 'TRANSFER_ALERT':
        return {
          border: 'border-purple-500/60',
          bg: 'bg-purple-950 text-white',
          badge: 'bg-purple-500/20 text-purple-300 border border-purple-500/30',
          icon: Boxes,
          iconColor: 'text-purple-400',
        };
      default:
        return {
          border: 'border-stone-700',
          bg: 'bg-stone-900 text-white',
          badge: 'bg-stone-800 text-stone-300 border border-stone-700',
          icon: Bell,
          iconColor: 'text-stone-300',
        };
    }
  };

  return (
    <div className="fixed top-3 left-3 right-3 sm:left-auto sm:top-4 sm:right-6 z-[95] flex flex-col gap-2.5 sm:w-full sm:max-w-md pointer-events-none">
      {soundBlocked && (
        <div role="status" className="self-center sm:self-end flex items-center gap-2 rounded-full bg-stone-900 text-white text-xs font-bold px-4 py-2 shadow-lg">
          <VolumeX className="w-4 h-4" />
          {tr("Tap the screen once to turn on alert sounds")}
        </div>
      )}
      {toasts.map((toast) => {
        const style = getStyle(toast.type);
        const Icon = style.icon;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl p-3.5 shadow-2xl border ${style.border} ${style.bg} backdrop-blur-md animate-in slide-in-from-top-3 fade-in duration-200 transition-all`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-white/10">
                <Icon className={`w-4 h-4 ${style.iconColor}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  <span className="font-heading font-black text-xs sm:text-sm leading-tight text-white">
                    {tr(toast.title)}
                  </span>
                  {toast.tableNumber && (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md ${style.badge}`}>
                      {tr(toast.tableNumber)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-200 leading-snug line-clamp-2">
                  {tr(toast.message)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition shrink-0 cursor-pointer"
                title={tr("Dismiss")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {toast.url && (
              <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => handleAction(toast)}
                  className="px-3 py-1 bg-white/15 hover:bg-white/25 active:scale-95 text-white rounded-xl text-[11px] font-black transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                >
                  <span>{t('notif_view_details', 'View Details')}</span>
                  <ArrowRight className="w-3 h-3 text-white" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
