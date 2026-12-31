import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatMoney,
  PAYMENT_STATUS_LABELS,
} from '../lib/calculations';
import {
  buildReportBuckets,
  computeReportSummary,
  exportReportCsv,
  exportReportPdf,
  getDefaultWeekRange,
  getOrderDate,
  getPeriodBounds,
  toIsoDateInput,
  type ReportPeriod,
} from '../lib/reports';
import { sanitizeLogoUrl } from '../lib/validation';
import { loadOrders } from '../services/omsService';
import type { Business, Order, PaymentStatus } from '../types/oms';

interface ReportsViewProps {
  businesses: Business[];
  activeBusiness: Business | null;
  isDark: boolean;
  canRecordPayment: boolean;
  refreshToken?: number;
  onSelectOrder: (order: Order) => void;
  onOpenPayment: (order: Order) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const PERIOD_TITLES: Record<ReportPeriod, string> = {
  weekly: 'Weekly Financial & Order Report',
  monthly: 'Monthly Financial & Order Report',
  yearly: 'Yearly Financial & Order Report',
};

export function ReportsView({
  businesses,
  activeBusiness,
  isDark,
  canRecordPayment,
  refreshToken = 0,
  onSelectOrder,
  onOpenPayment,
}: ReportsViewProps) {
  const defaultWeek = useMemo(() => getDefaultWeekRange(), []);
  const now = useMemo(() => new Date(), []);

  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [weekStart, setWeekStart] = useState(defaultWeek.start);
  const [weekEnd, setWeekEnd] = useState(defaultWeek.end);
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());

  const [businessFilter, setBusinessFilter] = useState<string>(activeBusiness?.id ?? 'all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [tableMode, setTableMode] = useState<'orders' | 'buckets'>('orders');

  const [rawOrders, setRawOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Sync business filter if activeBusiness changes while currently pointing at a removed business
  useEffect(() => {
    if (businessFilter !== 'all' && !businesses.some((b) => b.id === businessFilter)) {
      setBusinessFilter(activeBusiness?.id ?? 'all');
    }
  }, [businesses, activeBusiness?.id, businessFilter]);

  const fetchReportOrders = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await loadOrders({ businessId: businessFilter });
      setRawOrders(rows);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load orders for report.');
    } finally {
      setLoading(false);
    }
  }, [businessFilter]);

  useEffect(() => {
    fetchReportOrders();
  }, [fetchReportOrders, refreshToken]);

  const reportBusiness = useMemo(() => {
    if (businessFilter !== 'all') {
      return businesses.find((b) => b.id === businessFilter) ?? activeBusiness;
    }
    return activeBusiness ?? businesses[0] ?? null;
  }, [businessFilter, businesses, activeBusiness]);

  const currencySymbol = reportBusiness?.currencySymbol || '৳';
  const brandName = reportBusiness?.name || 'FlexiLedger OMS';
  const safeLogoUrl = sanitizeLogoUrl(reportBusiness?.logoUrl);

  const businessMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of businesses) {
      map[b.id] = b.name;
    }
    return map;
  }, [businesses]);

  const availableStages = useMemo(() => {
    const set = new Set<string>();
    const source =
      businessFilter === 'all'
        ? businesses
        : businesses.filter((b) => b.id === businessFilter);
    for (const b of source) {
      for (const s of b.workflowStages) set.add(s);
    }
    for (const o of rawOrders) {
      if (o.workflowStage) set.add(o.workflowStage);
    }
    return Array.from(set);
  }, [businessFilter, businesses, rawOrders]);

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    const years: number[] = [];
    for (let y = current + 1; y >= current - 4; y--) {
      years.push(y);
    }
    return years;
  }, []);

  const bounds = useMemo(
    () =>
      getPeriodBounds({
        period,
        weekStart,
        weekEnd,
        month,
        year,
      }),
    [period, weekStart, weekEnd, month, year]
  );

  const filteredOrders = useMemo(() => {
    return rawOrders.filter((o) => {
      const orderDate = getOrderDate(o);
      if (orderDate) {
        if (orderDate < bounds.start || orderDate > bounds.end) return false;
      } else {
        // Include only if timestamp is unavailable yet (should not happen after server write)
        return false;
      }
      if (stageFilter !== 'all' && o.workflowStage !== stageFilter) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      return true;
    });
  }, [rawOrders, bounds, stageFilter, paymentFilter]);

  const summary = useMemo(() => computeReportSummary(filteredOrders), [filteredOrders]);

  const buckets = useMemo(
    () => buildReportBuckets(filteredOrders, period, bounds.start, bounds.end),
    [filteredOrders, period, bounds]
  );

  const collectionRate =
    summary.totalOrderValue > 0
      ? Math.round((summary.totalCollected / summary.totalOrderValue) * 100)
      : 0;

  const filterSummary = useMemo(() => {
    const bizLabel =
      businessFilter === 'all'
        ? 'All Businesses'
        : businessMap[businessFilter] ?? 'Selected Business';
    const stageLabel = stageFilter === 'all' ? 'All Stages' : stageFilter;
    const payLabel =
      paymentFilter === 'all' ? 'All Payment Statuses' : PAYMENT_STATUS_LABELS[paymentFilter];
    return `${bizLabel} · ${stageLabel} · ${payLabel}`;
  }, [businessFilter, businessMap, stageFilter, paymentFilter]);

  const handleResetThisWeek = () => {
    const w = getDefaultWeekRange();
    setWeekStart(w.start);
    setWeekEnd(w.end);
  };

  const handleExportCsv = () => {
    setNotice(null);
    try {
      const filename = exportReportCsv({
        brandName,
        periodTitle: PERIOD_TITLES[period],
        periodLabel: bounds.label,
        currencySymbol,
        summary,
        orders: filteredOrders,
        businessMap,
      });
      setNotice(`Exported ${filename}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleExportPdf = async () => {
    setNotice(null);
    setExportingPdf(true);
    try {
      const filename = await exportReportPdf({
        business: reportBusiness,
        periodTitle: PERIOD_TITLES[period],
        periodLabel: bounds.label,
        filterSummary,
        summary,
        orders: filteredOrders,
      });
      setNotice(`Saved ${filename} to your downloads folder.`);
    } catch (err) {
      setNotice(err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Direct synchronous call so browser print dialog is never blocked
  const handlePrint = () => {
    setNotice(null);
    try {
      window.print();
    } catch {
      setNotice('Browser blocked print dialog. Use "Download PDF" to save a report directly.');
    }
  };

  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipBg = isDark ? '#0f172a' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#e2e8f0';

  return (
    <div className="print-sheet space-y-6">
      {/* Print-Only Branded Report Header */}
      <div className="hidden print-only border-b border-slate-300 pb-4 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {safeLogoUrl && (
              <img
                src={safeLogoUrl}
                alt={`${brandName} logo`}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain border border-slate-200 rounded p-0.5"
              />
            )}
            <div>
              <p className="text-[10px] font-mono font-semibold text-blue-700 print-accent uppercase">
                {PERIOD_TITLES[period]}
              </p>
              <h2 className="text-xl font-display font-bold text-slate-900">{brandName}</h2>
              {reportBusiness?.tagline && (
                <p className="text-xs text-slate-600">{reportBusiness.tagline}</p>
              )}
              {(reportBusiness?.address || reportBusiness?.phone || reportBusiness?.email) && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {[reportBusiness.address, reportBusiness.phone, reportBusiness.email]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{bounds.label}</p>
            <p className="text-[11px] mt-0.5">{filterSummary}</p>
            <p className="text-[10px] mt-0.5">Generated {new Date().toLocaleString()}</p>
          </div>
        </div>
      </div>

      {/* Header & Actions */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
            Financial &amp; Order Reports
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {bounds.label} · {filterSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchReportOrders}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            title="Refresh report data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingPdf ? 'Building PDF…' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {notice && (
        <div className="no-print px-4 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-medium hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Period Switcher & Filter Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(['weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  period === p
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {period === 'weekly' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
                aria-label="Week start date"
                className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={weekEnd}
                onChange={(e) => setWeekEnd(e.target.value)}
                aria-label="Week end date"
                className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleResetThisWeek}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                This Week
              </button>
            </div>
          )}

          {period === 'monthly' && (
            <div className="flex items-center gap-2">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {period === 'yearly' && (
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Business Profile
            </label>
            <select
              value={businessFilter}
              onChange={(e) => {
                setBusinessFilter(e.target.value);
                setStageFilter('all');
              }}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Businesses</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Order Stage
            </label>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Stages</option>
              {availableStages.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Payment Status
            </label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentStatus)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial (Advance)</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </div>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="print-keep-together grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Orders</p>
          <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1.5">
            {summary.totalOrders}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.completedJobs} completed / ready
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Gross Order Value</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 truncate">
            {formatMoney(summary.totalOrderValue, currencySymbol)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Total booked sales
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Advance &amp; Collected
          </p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 print-paid mt-1.5 truncate">
            {formatMoney(summary.totalCollected, currencySymbol)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {collectionRate}% collection rate
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Due</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400 print-due mt-1.5 truncate">
            {formatMoney(summary.totalDue, currencySymbol)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Remaining receivables
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Settlement Split</p>
          <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1.5">
            {summary.fullPaidCount} Paid
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.partialCount} partial · {summary.unpaidCount} unpaid
          </p>
        </div>
      </div>

      {/* Revenue vs. Collected vs. Due Chart */}
      <div className="print-keep-together bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center justify-between gap-2 mb-5">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-700 dark:text-blue-400 print-accent" />
              Revenue vs. Collected vs. Due
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {period === 'yearly'
                ? 'Monthly breakdown for selected year'
                : period === 'monthly'
                ? 'Week-by-week breakdown for selected month'
                : 'Daily breakdown for selected week range'}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {currencySymbol}
          </span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={buckets} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: tickColor }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: tickColor }}
                axisLine={false}
                tickLine={false}
                width={60}
              />
              <Tooltip
                formatter={(value) => formatMoney(Number(value) || 0, currencySymbol)}
                contentStyle={{
                  backgroundColor: tooltipBg,
                  borderColor: tooltipBorder,
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  color: isDark ? '#f1f5f9' : '#0f172a',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', color: tickColor }} />
              <Bar dataKey="revenue" name="Gross Value" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="collected" name="Collected" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="due" name="Pending Due" fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Breakdown Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              {tableMode === 'orders'
                ? `Orders Breakdown (${filteredOrders.length})`
                : `Period Summary (${buckets.length})`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tableMode === 'orders'
                ? 'Click any order row to inspect invoice, job ticket, or record installment payments.'
                : 'Aggregated order counts and ledger totals across each time bucket.'}
            </p>
          </div>

          <div className="no-print inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTableMode('orders')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tableMode === 'orders'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              By Order / Customer
            </button>
            <button
              type="button"
              onClick={() => setTableMode('buckets')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tableMode === 'buckets'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              By {period === 'yearly' ? 'Month' : period === 'monthly' ? 'Week' : 'Day'}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading report records…
          </div>
        ) : tableMode === 'orders' ? (
          filteredOrders.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No orders found for {bounds.label} with the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 whitespace-nowrap">Code</th>
                    <th className="py-3 px-4 whitespace-nowrap">Date</th>
                    {businessFilter === 'all' && (
                      <th className="py-3 px-4 whitespace-nowrap">Business</th>
                    )}
                    <th className="py-3 px-4">Order &amp; Customer</th>
                    <th className="py-3 px-4 whitespace-nowrap">Stage</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Paid / Adv</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Due</th>
                    <th className="no-print py-3 px-5 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredOrders.map((order) => {
                    const orderDate = getOrderDate(order);
                    return (
                      <tr
                        key={order.id}
                        onClick={() => onSelectOrder(order)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-5 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {order.orderCode}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {orderDate ? toIsoDateInput(orderDate) : '—'}
                        </td>
                        {businessFilter === 'all' && (
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {businessMap[order.businessId] ?? order.businessType ?? '—'}
                          </td>
                        )}
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {order.jobTitle}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {order.customerName}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {order.workflowStage}
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${
                            order.paymentStatus === 'paid'
                              ? 'text-emerald-700 dark:text-emerald-400 print-paid'
                              : order.paymentStatus === 'partial'
                              ? 'text-amber-700 dark:text-amber-400 print-due'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {order.paymentStatus === 'partial'
                            ? 'Partial · Adv'
                            : PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMoney(order.totalAmount, currencySymbol)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 print-paid whitespace-nowrap">
                          {formatMoney(order.paidAmount, currencySymbol)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 print-due whitespace-nowrap">
                          {formatMoney(order.dueAmount, currencySymbol)}
                        </td>
                        <td
                          className="no-print py-3 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canRecordPayment && order.dueAmount > 0 ? (
                            <button
                              type="button"
                              onClick={() => onOpenPayment(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer whitespace-nowrap"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              Collect Due
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
                  <tr>
                    <td colSpan={businessFilter === 'all' ? 6 : 5} className="py-3 px-5 text-slate-700 dark:text-slate-300">
                      Period Totals ({summary.totalOrders} orders)
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(summary.totalOrderValue, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 print-paid whitespace-nowrap">
                      {formatMoney(summary.totalCollected, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 print-due whitespace-nowrap">
                      {formatMoney(summary.totalDue, currencySymbol)}
                    </td>
                    <td className="no-print" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 whitespace-nowrap">Period Bucket</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Orders</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Gross Order Value</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Collected / Advance</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Pending Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {buckets.map((b) => (
                  <tr key={b.key}>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {b.label}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {b.orders}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(b.revenue, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 print-paid whitespace-nowrap">
                      {formatMoney(b.collected, currencySymbol)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 print-due whitespace-nowrap">
                      {formatMoney(b.due, currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
                <tr>
                  <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Totals</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.totalOrders}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatMoney(summary.totalOrderValue, currencySymbol)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 print-paid whitespace-nowrap">
                    {formatMoney(summary.totalCollected, currencySymbol)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 print-due whitespace-nowrap">
                    {formatMoney(summary.totalDue, currencySymbol)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Print-only Footer */}
      <div className="hidden print-only pt-4 border-t border-slate-300 text-[10px] text-slate-500 flex justify-between">
        <span>{brandName} · {PERIOD_TITLES[period]} ({bounds.label})</span>
        <span>Printed {new Date().toLocaleDateString()}</span>
      </div>
    </div>
  );
}
