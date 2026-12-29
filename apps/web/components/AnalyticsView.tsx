'use client';

import React, { useState, useEffect } from 'react';
import { fetchApi } from '@/lib/api';
import {
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  DollarSign,
  PieChart as PieIcon,
  Download,
  AlertCircle,
  BarChart3,
  Calendar,
  Sparkles,
  Users,
  Utensils
} from 'lucide-react';
import {
  LineChart as RechartsLineChart,
  Line as RechartsLine,
  XAxis as RechartsXAxis,
  YAxis as RechartsYAxis,
  CartesianGrid as RechartsCartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer as RechartsResponsiveContainer,
  Legend as RechartsLegend,
} from 'recharts';

const LineChart = RechartsLineChart as any;
const Line = RechartsLine as any;
const XAxis = RechartsXAxis as any;
const YAxis = RechartsYAxis as any;
const CartesianGrid = RechartsCartesianGrid as any;
const Tooltip = RechartsTooltip as any;
const ResponsiveContainer = RechartsResponsiveContainer as any;
const Legend = RechartsLegend as any;
import { useAppStore } from '@/lib/store';
import { useTranslation } from '@/lib/i18n';
import { AnalyticsSkeleton, TopRefreshBar } from '@/components/ui/skeleton';
import { dateLocale, tr } from '@/lib/tr';

const formatOrderNumber = (num?: string | number | null) => {
  if (!num) return '';
  const cleaned = String(num).replace(/^#+/, '').trim();
  return `#${cleaned}`;
};

export function AnalyticsView() {
  const { currentUser } = useAppStore();
  const { t } = useTranslation();
  const [data, setData] = useState<any | null>(null);
  const [beuOrders, setBeuOrders] = useState<any[]>([]);
  const [beuPage, setBeuPage] = useState(1);
  const [beuExpandedId, setBeuExpandedId] = useState<string | null>(null);
  const [beuDiscountPercent, setBeuDiscountPercent] = useState<number>(14);
  const [editingBeuDiscount, setEditingBeuDiscount] = useState(false);
  const [beuDiscountInput, setBeuDiscountInput] = useState('14');
  const [savingBeuDiscount, setSavingBeuDiscount] = useState(false);
  const [beuDiscountError, setBeuDiscountError] = useState('');
  const BEU_PAGE_SIZE = 6;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month' | 'year'>('day');

  const chartGridStroke = '#E5DFD5';
  const chartAxisStroke = '#3C3029';
  const chartTooltipBg = '#FFFFFF';
  const chartTooltipText = '#1C1512';
  const chartTooltipBorder = '#D6CCC0';

  const loadData = () => {
    setLoading(true);
    setError(null);
    const roleParam = currentUser?.role ? `&role=${currentUser.role}` : '';
    fetchApi(`/analytics/dashboard?timeframe=${timeframe}${roleParam}`)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load analytics dashboard:', err);
        setError(err.message || tr("Failed to load executive analytics"));
        setLoading(false);
      });
    fetchApi(`/orders/beu?timeframe=${timeframe}`).then((b) => {
      setBeuOrders(Array.isArray(b) ? b : []);
      setBeuPage(1);
    }).catch(() => {});
    fetchApi('/orders/beu-settings')
      .then((s) => {
        if (s && typeof s.discountPercent === 'number') {
          setBeuDiscountPercent(s.discountPercent);
          setBeuDiscountInput(String(s.discountPercent));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [timeframe, currentUser?.role]);

  const handleExportCSV = () => {
    if (!data?.recentTransactions) return;
    const headers = ['OrderNumber', 'Customer', 'Table', 'Waiter', 'Tender', 'Total'].map((h) => tr(h));
    const rows = data.recentTransactions.map((tx: any) => [
      tx.orderNumber,
      `"${tr(tx.customerName)}"`,
      `"${tr(tx.tableNumber)}"`,
      `"${tx.waiterName}"`,
      tr(tx.paymentMethod),
      tx.totalAmount,
    ]);
    const csvContent = [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    // \uFEFF makes Excel read the Amharic correctly; encodeURIComponent keeps the "#" in order numbers
    const encodedUri = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nitsuh_transactions_${timeframe}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && !data) {
    return <AnalyticsSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="flex-1 min-h-[400px] flex flex-col items-center justify-center bg-[#F8F9FA] text-stone-900 font-sans p-6">
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-3xl max-w-md w-full text-center space-y-3">
          <div className="w-10 h-10 bg-rose-100 text-rose-700 rounded-2xl flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="text-sm font-black text-rose-900">{tr("Failed to load financial data")}</div>
          <p className="text-xs text-rose-700 font-medium">{error}</p>
          <button
            onClick={loadData}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer inline-flex items-center gap-1.5"
          >
            <span>{tr("Retry Connection")}</span>
          </button>
        </div>
      </div>
    );
  }

  const {
    kpis = {} as any,
    stockValuation = {} as any,
    topDishes = [],
    topWaiters = [],
    foodTiming = { avgPreFireSeconds: 0, avgPrepSeconds: 0, perItemTiming: [] },
    weeklyTrend = [],
    recentTransactions = [],
    chartMeta = {} as any,
    qualityMetrics = {} as any,
    settings = {} as any,
  } = data || {};

  return (
    <div className="flex-1 flex flex-col min-w-0 w-full overflow-x-hidden bg-[#F8F9FA] text-stone-900 font-sans">
      <TopRefreshBar active={loading && Boolean(data)} />
      <div className="flex-1 p-3 sm:p-6 lg:p-8 min-w-0">
      <div className="max-w-7xl mx-auto space-y-5 pb-16">
        {/* Top Header Filter Bar */}
        <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0 shadow-2xs">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h1 className="text-lg sm:text-2xl font-black text-stone-900 tracking-tight leading-tight truncate">
                {t('profit_title')}
              </h1>
            </div>

            {/* Timeframe Filters & CSV Export */}
            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto lg:justify-end min-w-0">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                  <div className="grid grid-cols-4 sm:flex items-center gap-1 bg-stone-100 border border-stone-200 p-1 rounded-2xl w-full sm:w-auto min-w-0">
                    {(['day', 'week', 'month', 'year'] as const).map((tKey) => (
                      <button
                        key={tKey}
                        onClick={() => setTimeframe(tKey)}
                        className={`px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition uppercase cursor-pointer text-center whitespace-nowrap ${
                          timeframe === tKey
                            ? 'bg-emerald-600 text-white font-black shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {tKey === 'day' ? t('profit_day') : tKey === 'week' ? t('profit_week') : tKey === 'month' ? t('profit_month') : t('profit_year')}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={handleExportCSV}
                    className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-2xl text-xs font-bold text-stone-700 shadow-xs transition cursor-pointer shrink-0"
                    title={tr("Export financial report to CSV")}
                  >
                    <Download className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                    <span className="whitespace-nowrap">{t('profit_export_csv')}</span>
                  </button>
                </div>
            </div>
          </div>
        </div>

        {/* FINANCIAL ANALYTICS */}
        <>
            {/* Top 5 KPI Cards (responsive across mobile, tablet, laptop, desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
              {/* Total Revenue */}
              <div className="min-w-0 bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-600 font-bold mb-2">
                  <span className="truncate">{t('profit_total_revenue')}</span>
                  <span className="text-emerald-800 font-bold text-[10px] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                    {tr("Live")}
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-stone-900 tabular-nums break-words">
                  {(kpis.totalRevenue ?? 0).toFixed(2)} <span className="text-xs text-stone-500 font-bold">{tr("ETB")}</span>
                </div>
              </div>

              {/* Real-time Net Profit */}
              <div className="min-w-0 bg-emerald-50/70 border border-emerald-200 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs font-bold mb-2 text-emerald-900">
                  <span className="truncate">{t('profit_net_profit')}</span>
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-800 tabular-nums break-words">
                  {(kpis.netProfit ?? 0).toFixed(2)}{' '}
                  <span className="text-xs font-bold text-emerald-700">{tr("ETB")}</span>
                </div>
                <div className="text-xs font-bold text-emerald-700 mt-1">
                  {tr("Margin:")} {Number(kpis.netMarginPercent ?? 0).toFixed(1)}%
                </div>
              </div>

              {/* Production COGS */}
              <div className="min-w-0 bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div className="text-xs text-stone-600 font-bold mb-2 truncate">
                  {t('profit_cogs')}
                </div>
                <div className="text-xl sm:text-2xl font-black text-stone-900 tabular-nums break-words">
                  {(kpis.cogs ?? 0).toFixed(2)} <span className="text-xs text-stone-500 font-bold">{tr("ETB")}</span>
                </div>
              </div>

              {/* Total Orders */}
              <div className="min-w-0 bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-600 font-bold mb-2">
                  <span className="truncate">{t('profit_total_orders')}</span>
                  <ShoppingBag className="w-4 h-4 text-stone-400 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-stone-900 tabular-nums">
                  {kpis.totalOrdersToday ?? 0}
                </div>
              </div>

              {/* Table Occupancy */}
              <div className="min-w-0 sm:col-span-2 md:col-span-2 xl:col-span-1 bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-600 font-bold mb-2">
                  <span className="truncate">{t('profit_available_tables')}</span>
                  <Users className="w-4 h-4 text-stone-400 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-stone-900 tabular-nums">
                  {kpis.availableTables || '0/0'}
                </div>
              </div>
            </div>

            {/* Middle Section: Sales Statistic Chart & Score Widget */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Sales Trend Line Chart */}
              <div className="lg:col-span-2 bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">{t('profit_title', 'Revenue & Profit Breakdown')}</h3>
                    <p className="text-[11px] text-stone-500 font-semibold mt-0.5">{tr("Real-time revenue, gross/net profit & ingredient COGS")}</p>
                  </div>
                  <div className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl">
                    {tr(chartMeta?.peakBadge) || tr("No peak recorded")}
                  </div>
                </div>

                <div className="h-64 w-full min-h-[256px] relative">
                  <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={240}>
                    <LineChart data={weeklyTrend || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                      <XAxis dataKey="day" tickFormatter={(day: string) => tr(day)} stroke={chartAxisStroke} fontSize={12} fontWeight={600} tickLine={false} />
                      <YAxis stroke={chartAxisStroke} fontSize={12} fontWeight={600} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: chartTooltipBg,
                          borderRadius: '16px',
                          color: chartTooltipText,
                          border: `1px solid ${chartTooltipBorder}`,
                          fontSize: '12px',
                          fontWeight: 600,
                          boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                        }}
                        formatter={(val: any, name: string) => [`${Number(val || 0).toFixed(2)} ${tr("ETB")}`, name]}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        name={tr("Total Revenue")}
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="profit"
                        name={tr("Net Profit")}
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="cogs"
                        name={tr("Production COGS")}
                        stroke="#E11D48"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quality Score & Service Status Box */}
              <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase text-stone-600 flex items-center gap-1.5">
                      ★ {t('profit_service_quality', 'Service Quality')}
                    </span>
                    <span className="text-xs text-stone-500 font-bold">
                      {qualityMetrics?.cancelledOrdersCount ?? 0} {tr("cancelled /")} {qualityMetrics?.completedOrdersCount ?? 0} {tr("served")}
                    </span>
                  </div>

                  <div className="my-4 text-center">
                    <div className="inline-flex items-center justify-center w-28 h-28 rounded-full border-4 border-dashed border-emerald-500 bg-emerald-50 text-3xl font-black text-emerald-700 shadow-xs">
                      {qualityMetrics?.satisfactionScore ?? 100}%
                    </div>
                    <p className="text-xs font-black text-stone-900 mt-2">
                      {(qualityMetrics?.satisfactionScore ?? 100) >= 90
                        ? tr("Excellent Rating")
                        : (qualityMetrics?.satisfactionScore ?? 100) >= 75
                        ? tr("Good Rating")
                        : tr("Needs Attention")}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-stone-200 pt-3">
                  {qualityMetrics?.recentCancellations?.length > 0 ? (
                    qualityMetrics.recentCancellations.map((c: any, i: number) => (
                      <div key={i} className="p-2.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 truncate">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span className="text-rose-900 font-bold truncate">{formatOrderNumber(c.orderNumber)}: {tr(c.reason)}</span>
                        </div>
                        <span className="text-[10px] font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded-full shrink-0">
                          {tr("Cancelled")}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2 text-xs text-emerald-800 font-bold">
                      <span className="text-emerald-600 font-black">✓</span>
                      <span>{tr("100% smooth fulfillment (no recent cancellations)")}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Insightful Profit & Cost Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">{tr("Gross Profit")}</div>
                  <div className="text-lg font-black text-stone-900 mt-0.5 tabular-nums">
                    {((kpis.totalRevenue ?? 0) - (kpis.cogs ?? 0)).toFixed(2)} <span className="text-xs font-bold text-stone-500">{tr("ETB")}</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {tr("Rev - COGS")}
                </span>
              </div>

              <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">{tr("Wastage & Expenses")}</div>
                  <div className="text-lg font-black text-rose-600 mt-0.5 tabular-nums">
                    {Math.max(0, ((kpis.totalRevenue ?? 0) - (kpis.cogs ?? 0)) - (kpis.netProfit ?? 0)).toFixed(2)}{' '}
                    <span className="text-xs font-bold text-stone-500">{tr("ETB")}</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                  {tr("Deductions")}
                </span>
              </div>

              <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">{tr("Avg. Order Value")}</div>
                  <div className="text-lg font-black text-stone-900 mt-0.5 tabular-nums">
                    {(kpis.totalOrdersToday > 0 ? (kpis.totalRevenue ?? 0) / kpis.totalOrdersToday : 0).toFixed(2)}{' '}
                    <span className="text-xs font-bold text-stone-500">{tr("ETB")}</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                  {tr("Per Ticket")}
                </span>
              </div>
            </div>

            {/* Bottom Section: Top Dishes & Dual-Store Valuation */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Top Dishes */}
              <div className="lg:col-span-2 bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-stone-900">{t('profit_top_dishes', 'Top Best-Selling Dishes')}</h3>
                </div>

                <div className="divide-y divide-stone-100">
                  {topDishes.length === 0 ? (
                    <div className="text-xs text-stone-500 py-6 text-center">{tr("No sales recorded yet")}</div>
                  ) : (
                    topDishes.map((dish: any, idx: number) => (
                      <div key={dish.name} className="py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold text-stone-400 w-4">#{idx + 1}</span>
                          <img
                            src={dish.imageUrl}
                            alt={dish.name}
                            className="w-10 h-10 rounded-xl object-cover bg-stone-100 border border-stone-200"
                          />
                          <div>
                            <div className="text-xs font-bold text-stone-900">{tr(dish.name)}</div>
                            <div className="text-[11px] text-stone-500 font-semibold">
                              {dish.revenue.toFixed(2)} {tr("ETB total sales")}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-black text-emerald-700">{dish.count} {tr("orders")}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Dual-Store Valuation */}
              <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 mb-3">{t('inv_total_value', 'Store Stock Valuation')}</h3>

                  <div className="space-y-3">
                    <div className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-2xl flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-stone-800">{t('inv_main_store', 'Main Store Balance')}</div>
                      </div>
                      <div className="text-sm font-black text-stone-900 font-mono">
                        {stockValuation.mainStoreValuation.toLocaleString()} {tr("ETB")}
                      </div>
                    </div>

                    <div className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-2xl flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-stone-800">{t('inv_kitchen_store', 'Kitchen Store Balance')}</div>
                      </div>
                      <div className="text-sm font-black text-stone-900 font-mono">
                        {stockValuation.kitchenStoreValuation.toLocaleString()} {tr("ETB")}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-600">{t('inv_total_value', 'Total Stock Value')}</span>
                  <span className="text-base font-black text-emerald-700 font-mono">
                    {stockValuation.totalCombined.toLocaleString()} {tr("ETB")}
                  </span>
                </div>
              </div>
            </div>

            {/* Top Waiters & Two-Way Food Timing */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-6 shadow-xs space-y-3 min-w-0">
                <h3 className="text-sm font-bold text-stone-900">{t('dash_top_waiters', 'Top Waiters (Orders & Sales)')}</h3>
                {topWaiters.length === 0 ? (
                  <div className="text-xs text-stone-500 py-4 text-center">{t('dash_no_waiter_orders', 'No waiter orders recorded yet')}</div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {topWaiters.map((w: any, idx: number) => (
                      <div key={w.name} className="py-2.5 flex items-center justify-between gap-2 text-xs min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-stone-400 w-4 shrink-0">#{idx + 1}</span>
                          <span className="font-bold text-stone-900 truncate">{w.name}</span>
                        </div>
                        <div className="flex items-center gap-2 sm:gap-3 tabular-nums shrink-0">
                          <span className="font-black text-emerald-700">{w.orderCount} {t('dash_orders_unit', 'orders')}</span>
                          <span className="font-semibold text-stone-600">{Number(w.totalRevenue || 0).toFixed(2)} {tr("ETB")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-6 shadow-xs space-y-3 min-w-0">
                <h3 className="text-sm font-bold text-stone-900">{t('dash_food_timing', 'Food Preparation Timing (Two-Way)')}</h3>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl min-w-0">
                    <div className="text-[10px] font-bold text-stone-500 uppercase">{t('dash_before_firing', 'Before Firing (Avg)')}</div>
                    <div className="text-base font-black text-stone-900 mt-0.5 tabular-nums">
                      {Math.floor((foodTiming?.avgPreFireSeconds || 0) / 60)}m {(foodTiming?.avgPreFireSeconds || 0) % 60}s
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl min-w-0">
                    <div className="text-[10px] font-bold text-emerald-800 uppercase">{t('dash_after_firing', 'After Firing (Avg)')}</div>
                    <div className="text-base font-black text-emerald-800 mt-0.5 tabular-nums">
                      {Math.floor((foodTiming?.avgPrepSeconds || 0) / 60)}m {(foodTiming?.avgPrepSeconds || 0) % 60}s
                    </div>
                  </div>
                </div>
                {foodTiming?.perItemTiming?.length > 0 && (
                  <div className="divide-y divide-stone-100 pt-1">
                    {foodTiming.perItemTiming.map((item: any) => (
                      <div key={item.name} className="py-2 flex items-center justify-between gap-2 text-xs min-w-0">
                        <span className="font-semibold text-stone-800 truncate">{tr(item.name)}</span>
                        <span className="font-bold text-emerald-700 tabular-nums shrink-0">
                          {Math.floor(item.avgPrepSeconds / 60)}m {item.avgPrepSeconds % 60}s ({item.orders}x)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* beU Delivery Orders (Owner Visibility & Configurable Discount) */}
            {(beuOrders.length > 0 || currentUser?.role === 'OWNER') && (() => {
              const totalBeuPages = Math.max(1, Math.ceil(beuOrders.length / BEU_PAGE_SIZE));
              const safeBeuPage = Math.min(beuPage, totalBeuPages);
              const pagedBeuOrders = beuOrders.slice(
                (safeBeuPage - 1) * BEU_PAGE_SIZE,
                safeBeuPage * BEU_PAGE_SIZE,
              );
              const beuTotalAmount = beuOrders.reduce((sum, bo) => sum + Number(bo.totalAmount || 0), 0);

              return (
                <div className="bg-white border border-stone-200/90 rounded-3xl p-4 sm:p-6 shadow-xs space-y-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-stone-900">{t('dash_beu_orders', 'beU Delivery Orders')}</h3>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        -{beuDiscountPercent}% {t('dash_beu_fee', 'beU Discount')}
                      </span>
                      {currentUser?.role === 'OWNER' && !editingBeuDiscount && (
                        <button
                          type="button"
                          onClick={() => {
                            setBeuDiscountInput(String(beuDiscountPercent));
                            setEditingBeuDiscount(true);
                          }}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer transition"
                        >
                          {t('common_edit', 'Edit')} %
                        </button>
                      )}
                      {currentUser?.role === 'OWNER' && editingBeuDiscount && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={beuDiscountInput}
                            onChange={(e) => setBeuDiscountInput(e.target.value)}
                            className="w-16 bg-stone-50 border border-stone-300 rounded-lg px-2 py-0.5 text-xs font-bold text-stone-900"
                          />
                          <button
                            type="button"
                            disabled={savingBeuDiscount}
                            onClick={async () => {
                              const val = Number(beuDiscountInput);
                              if (!beuDiscountInput.trim() || !Number.isFinite(val) || val < 0 || val > 100) {
                                setBeuDiscountError(tr("Discount percent must be between 0 and 100"));
                                return;
                              }
                              setBeuDiscountError('');
                              setSavingBeuDiscount(true);
                              try {
                                const res = await fetchApi('/orders/beu-settings', {
                                  method: 'PATCH',
                                  body: JSON.stringify({ discountPercent: val, userId: currentUser?.id }),
                                });
                                setBeuDiscountPercent(res.discountPercent);
                                setEditingBeuDiscount(false);
                              } catch (err: any) {
                                setBeuDiscountError(err?.message || tr("Could not save the beU discount. Please try again."));
                              }
                              setSavingBeuDiscount(false);
                            }}
                            className="px-2.5 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {savingBeuDiscount ? t('common_loading', 'Saving...') : t('common_save', 'Save')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBeuDiscountError('');
                              setEditingBeuDiscount(false);
                            }}
                            className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-600 text-[11px] font-bold cursor-pointer"
                          >
                            {t('common_cancel', 'Cancel')}
                          </button>
                          {beuDiscountError && (
                            <span role="alert" className="text-[11px] font-bold text-rose-700">{beuDiscountError}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-emerald-700 tabular-nums">
                        {beuTotalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tr("ETB")}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {beuOrders.length} {t('dash_orders_unit', 'orders')}
                      </span>
                    </div>
                  </div>

                  {beuOrders.length === 0 ? (
                    <div className="text-xs text-stone-500 py-4 text-center">
                      {t('dash_beu_empty', 'No beU delivery orders for this timeframe.')}
                    </div>
                  ) : (
                    <>
                  {/* Mobile: Compact Expandable Rows */}
                  <div className="sm:hidden divide-y divide-stone-100 border border-stone-200 rounded-2xl overflow-hidden bg-stone-50/50">
                    {pagedBeuOrders.map((bo: any) => {
                      const isExpanded = beuExpandedId === bo.id;
                      return (
                        <div key={bo.id} className="bg-white">
                          <button
                            type="button"
                            onClick={() => setBeuExpandedId(isExpanded ? null : bo.id)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-black text-stone-900">{bo.orderNumber}</span>
                                <span className="text-[10px] font-semibold text-stone-500">
                                  {new Date(bo.createdAt).toLocaleString(dateLocale(), { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <div className="text-[11px] text-stone-600 truncate mt-0.5">
                                {tr(bo.customerName) || tr("beU Delivery")} • {(bo.items || []).length} {t('waiter_items', 'item(s)')}
                              </div>
                            </div>
                            <span className="font-black text-emerald-700 tabular-nums shrink-0">
                              {Number(bo.totalAmount || 0).toFixed(2)} {tr("ETB")}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="px-3.5 pb-3 pt-1 border-t border-stone-100 bg-stone-50 space-y-1 text-[11px] text-stone-600">
                              {(bo.items || []).map((i: any, idx: number) => (
                                <div key={i.id || idx} className="flex items-center justify-between gap-2">
                                  <span className="truncate">{i.quantity}x {tr(i.menuItem?.name) || tr("Item")}</span>
                                  <span className="font-mono text-stone-500 shrink-0">
                                    {Number(i.subtotal || Number(i.unitPrice || 0) * i.quantity).toFixed(2)} {tr("ETB")}
                                  </span>
                                </div>
                              ))}
                              {Number(bo.discount || 0) > 0 && (
                                <div className="pt-1 border-t border-stone-200 flex items-center justify-between text-rose-600 font-bold">
                                  <span>{t('dash_beu_fee', 'beU Discount')}</span>
                                  <span>-{Number(bo.discount).toFixed(2)} {tr("ETB")}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Tablet/Desktop: Grid Cards (6 per page) */}
                  <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {pagedBeuOrders.map((bo: any) => (
                      <div key={bo.id} className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-stone-900">{bo.orderNumber}</span>
                          <span className="text-[10px] font-bold text-stone-500">
                            {new Date(bo.createdAt).toLocaleString(dateLocale(), { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <div className="text-stone-700 font-semibold truncate">{tr(bo.customerName) || tr("beU Delivery")}</div>
                        <div className="text-[11px] text-stone-500 truncate">
                          {(bo.items || []).map((i: any) => `${i.quantity}x ${tr(i.menuItem?.name) || tr("Item")}`).join(', ')}
                        </div>
                        {Number(bo.discount || 0) > 0 && (
                          <div className="flex items-center justify-between text-[11px] text-rose-600 font-semibold tabular-nums">
                            <span>{t('waiter_subtotal', 'Subtotal')}: {Number(bo.subtotal || 0).toFixed(2)}</span>
                            <span>-{Number(bo.discount).toFixed(2)} {tr("ETB")}</span>
                          </div>
                        )}
                        <div className="pt-1.5 border-t border-stone-200 flex items-center justify-between font-black text-emerald-700 tabular-nums">
                          <span>{t('dash_beu_settled', 'beU Settled')}</span>
                          <span>{Number(bo.totalAmount || 0).toFixed(2)} {tr("ETB")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                    </>
                  )}

                  {totalBeuPages > 1 && (
                    <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
                      <span className="text-stone-500 font-semibold">
                        {t('inv_showing', 'Showing')} {(safeBeuPage - 1) * BEU_PAGE_SIZE + 1}–{Math.min(safeBeuPage * BEU_PAGE_SIZE, beuOrders.length)} {t('inv_of', 'of')} {beuOrders.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeBeuPage <= 1}
                          onClick={() => setBeuPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          {t('inv_prev', 'Prev')}
                        </button>
                        <span className="font-black text-stone-900 tabular-nums">
                          {safeBeuPage} / {totalBeuPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeBeuPage >= totalBeuPages}
                          onClick={() => setBeuPage((p) => Math.min(totalBeuPages, p + 1))}
                          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          {t('inv_next', 'Next')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
      </div>
      </div>
    </div>
  );
}
