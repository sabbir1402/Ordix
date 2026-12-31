import { jsPDF } from 'jspdf';
import { PAYMENT_STATUS_LABELS } from './calculations';
import { sanitizeLogoUrl } from './validation';
import type { Business, Order } from '../types/oms';

export type ReportPeriod = 'weekly' | 'monthly' | 'yearly';

export interface ReportSummary {
  totalOrders: number;
  completedJobs: number;
  totalOrderValue: number;
  totalCollected: number;
  totalDue: number;
  fullPaidCount: number;
  partialCount: number;
  unpaidCount: number;
}

export interface ReportBucket {
  label: string;
  key: string;
  orders: number;
  revenue: number;
  collected: number;
  due: number;
}

export function getOrderDate(order: Order): Date | null {
  const raw = order.createdAt;
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate();
  }
  return null;
}

export function toIsoDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultWeekRange(base = new Date()): { start: string; end: string } {
  const copy = new Date(base);
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(copy);
  start.setDate(copy.getDate() + diffToMon);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toIsoDateInput(start), end: toIsoDateInput(end) };
}

export function getPeriodBounds(params: {
  period: ReportPeriod;
  weekStart: string;
  weekEnd: string;
  month: number; // 0-11
  year: number;
}): { start: Date; end: Date; label: string } {
  if (params.period === 'weekly') {
    const s = new Date(`${params.weekStart}T00:00:00`);
    const e = new Date(`${params.weekEnd}T23:59:59.999`);
    const label = `${params.weekStart} to ${params.weekEnd}`;
    return { start: s, end: e, label };
  }
  if (params.period === 'monthly') {
    const start = new Date(params.year, params.month, 1, 0, 0, 0, 0);
    const end = new Date(params.year, params.month + 1, 0, 23, 59, 59, 999);
    const monthName = start.toLocaleString('en-US', { month: 'long' });
    return { start, end, label: `${monthName} ${params.year}` };
  }
  const start = new Date(params.year, 0, 1, 0, 0, 0, 0);
  const end = new Date(params.year, 11, 31, 23, 59, 59, 999);
  return { start, end, label: `Year ${params.year}` };
}

export function computeReportSummary(orders: Order[]): ReportSummary {
  let completedJobs = 0;
  let totalOrderValue = 0;
  let totalCollected = 0;
  let totalDue = 0;
  let fullPaidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;

  for (const o of orders) {
    if (['delivered', 'ready', 'completed'].includes(o.workflowStage.toLowerCase())) {
      completedJobs += 1;
    }
    totalOrderValue += Number(o.totalAmount) || 0;
    totalCollected += Number(o.paidAmount) || 0;
    totalDue += Number(o.dueAmount) || 0;
    if (o.paymentStatus === 'paid') fullPaidCount += 1;
    else if (o.paymentStatus === 'partial') partialCount += 1;
    else unpaidCount += 1;
  }

  return {
    totalOrders: orders.length,
    completedJobs,
    totalOrderValue,
    totalCollected,
    totalDue,
    fullPaidCount,
    partialCount,
    unpaidCount,
  };
}

export function buildReportBuckets(
  orders: Order[],
  period: ReportPeriod,
  start: Date,
  end: Date
): ReportBucket[] {
  const map = new Map<string, ReportBucket>();

  if (period === 'yearly') {
    const year = start.getFullYear();
    for (let m = 0; m < 12; m++) {
      const d = new Date(year, m, 1);
      const key = `${year}-${String(m + 1).padStart(2, '0')}`;
      map.set(key, {
        key,
        label: d.toLocaleString('en-US', { month: 'short' }),
        orders: 0,
        revenue: 0,
        collected: 0,
        due: 0,
      });
    }
    for (const o of orders) {
      const d = getOrderDate(o);
      if (!d) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (!bucket) continue;
      bucket.orders += 1;
      bucket.revenue += Number(o.totalAmount) || 0;
      bucket.collected += Number(o.paidAmount) || 0;
      bucket.due += Number(o.dueAmount) || 0;
    }
    return Array.from(map.values());
  }

  if (period === 'monthly') {
    // Group cleanly into Week 1..5 of selected month
    const totalDays = end.getDate();
    const weeks = Math.ceil(totalDays / 7);
    for (let w = 1; w <= weeks; w++) {
      const dStart = (w - 1) * 7 + 1;
      const dEnd = Math.min(w * 7, totalDays);
      const key = `W${w}`;
      map.set(key, {
        key,
        label: `W${w} (${dStart}–${dEnd})`,
        orders: 0,
        revenue: 0,
        collected: 0,
        due: 0,
      });
    }
    for (const o of orders) {
      const d = getOrderDate(o);
      if (!d) continue;
      const w = Math.floor((d.getDate() - 1) / 7) + 1;
      const bucket = map.get(`W${w}`);
      if (!bucket) continue;
      bucket.orders += 1;
      bucket.revenue += Number(o.totalAmount) || 0;
      bucket.collected += Number(o.paidAmount) || 0;
      bucket.due += Number(o.dueAmount) || 0;
    }
    return Array.from(map.values());
  }

  // Weekly: daily buckets across range (capped at 31 days for clean chart)
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 31) {
    const key = toIsoDateInput(cursor);
    map.set(key, {
      key,
      label: cursor.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }),
      orders: 0,
      revenue: 0,
      collected: 0,
      due: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
    safety += 1;
  }
  for (const o of orders) {
    const d = getOrderDate(o);
    if (!d) continue;
    const key = toIsoDateInput(d);
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenue += Number(o.totalAmount) || 0;
    bucket.collected += Number(o.paidAmount) || 0;
    bucket.due += Number(o.dueAmount) || 0;
  }
  return Array.from(map.values());
}

// Protect spreadsheet exports from CSV formula injection
function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function exportReportCsv(params: {
  brandName: string;
  periodTitle: string;
  periodLabel: string;
  currencySymbol: string;
  summary: ReportSummary;
  orders: Order[];
  businessMap: Record<string, string>;
}): string {
  const lines: string[] = [
    [escapeCsvCell(params.brandName), escapeCsvCell(params.periodTitle)].join(','),
    [escapeCsvCell('Period'), escapeCsvCell(params.periodLabel), escapeCsvCell('Generated'), escapeCsvCell(new Date().toISOString())].join(','),
    '',
    ['Metric', 'Value'].map(escapeCsvCell).join(','),
    ['Total Orders', params.summary.totalOrders].map(escapeCsvCell).join(','),
    ['Completed / Ready Jobs', params.summary.completedJobs].map(escapeCsvCell).join(','),
    [`Total Order Value (${params.currencySymbol})`, params.summary.totalOrderValue].map(escapeCsvCell).join(','),
    [`Total Collected (${params.currencySymbol})`, params.summary.totalCollected].map(escapeCsvCell).join(','),
    [`Total Pending Due (${params.currencySymbol})`, params.summary.totalDue].map(escapeCsvCell).join(','),
    ['Full Paid Orders', params.summary.fullPaidCount].map(escapeCsvCell).join(','),
    ['Partial Orders', params.summary.partialCount].map(escapeCsvCell).join(','),
    ['Unpaid Orders', params.summary.unpaidCount].map(escapeCsvCell).join(','),
    '',
    [
      'Order Code',
      'Date',
      'Business',
      'Job Title',
      'Customer',
      'Stage',
      'Payment Status',
      'Total',
      'Paid / Advance',
      'Due',
    ]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const o of params.orders) {
    const d = getOrderDate(o);
    lines.push(
      [
        o.orderCode,
        d ? toIsoDateInput(d) : '',
        params.businessMap[o.businessId] ?? o.businessType ?? '',
        o.jobTitle,
        o.customerName,
        o.workflowStage,
        PAYMENT_STATUS_LABELS[o.paymentStatus],
        o.totalAmount,
        o.paidAmount,
        o.dueAmount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = params.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `${params.brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'flexiledger'}-report-${slug}.csv`;
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

function pdfNum(amount: number, symbol: string, currencyCode: string): string {
  const num = (Number(amount) || 0).toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const prefix = /^[\x20-\x7E]+$/.test(symbol) ? symbol : `${currencyCode || 'BDT'} `;
  return `${prefix}${num}`;
}

export async function exportReportPdf(params: {
  business: Business | null;
  periodTitle: string;
  periodLabel: string;
  filterSummary: string;
  summary: ReportSummary;
  orders: Order[];
}): Promise<string> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentW = pageW - margin * 2;
  const brandName = params.business?.name || 'FlexiLedger OMS';
  const symbol = params.business?.currencySymbol || '৳';
  const currency = params.business?.currency || 'BDT';

  let y = margin;
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageW, 5, 'F');

  let textX = margin;
  const safeLogo = sanitizeLogoUrl(params.business?.logoUrl);
  if (safeLogo && safeLogo.startsWith('data:image/')) {
    try {
      const fmt = safeLogo.includes('image/jpeg') ? 'JPEG' : safeLogo.includes('image/webp') ? 'WEBP' : 'PNG';
      doc.addImage(safeLogo, fmt, margin, y, 34, 34, undefined, 'FAST');
      textX = margin + 44;
    } catch {
      textX = margin;
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(brandName, textX, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${params.periodTitle}  ·  ${params.periodLabel}`, textX, y + 28);

  doc.setFontSize(8.5);
  doc.text(params.filterSummary, pageW - margin, y + 14, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageW - margin, y + 28, { align: 'right' });

  y += 46;

  // KPI strip
  const kpis = [
    { label: 'Total Orders', value: `${params.summary.totalOrders} (${params.summary.completedJobs} Done)` },
    { label: 'Gross Order Value', value: pdfNum(params.summary.totalOrderValue, symbol, currency) },
    { label: 'Total Collected', value: pdfNum(params.summary.totalCollected, symbol, currency) },
    { label: 'Pending Due', value: pdfNum(params.summary.totalDue, symbol, currency) },
    {
      label: 'Settlement Split',
      value: `${params.summary.fullPaidCount} Paid · ${params.summary.partialCount} Part · ${params.summary.unpaidCount} Unpd`,
    },
  ];
  const cardW = (contentW - 32) / kpis.length;
  kpis.forEach((k, idx) => {
    const x = margin + idx * (cardW + 8);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(x, y, cardW, 42, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 8, y + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(k.value, cardW - 16)[0] || k.value, x + 8, y + 30);
  });

  y += 58;

  // Table header
  const cols = [
    { label: 'Code', w: 96, align: 'left' as const },
    { label: 'Date', w: 68, align: 'left' as const },
    { label: 'Job Title', w: 184, align: 'left' as const },
    { label: 'Customer', w: 126, align: 'left' as const },
    { label: 'Stage', w: 80, align: 'left' as const },
    { label: 'Status', w: 54, align: 'left' as const },
    { label: 'Total', w: 56, align: 'right' as const },
    { label: 'Paid', w: 54, align: 'right' as const },
    { label: 'Due', w: 52, align: 'right' as const },
  ];

  const drawHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    let cx = margin + 4;
    cols.forEach((c) => {
      doc.text(c.label, c.align === 'right' ? cx + c.w - 4 : cx, y + 13, { align: c.align });
      cx += c.w;
    });
    y += 20;
  };

  drawHeader();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  for (const o of params.orders) {
    if (y + 18 > pageH - margin) {
      doc.addPage();
      y = margin;
      drawHeader();
    }
    const d = getOrderDate(o);
    const cells = [
      o.orderCode,
      d ? toIsoDateInput(d) : '—',
      o.jobTitle.slice(0, 34),
      o.customerName.slice(0, 22),
      o.workflowStage.slice(0, 14),
      PAYMENT_STATUS_LABELS[o.paymentStatus],
      pdfNum(o.totalAmount, symbol, currency),
      pdfNum(o.paidAmount, symbol, currency),
      pdfNum(o.dueAmount, symbol, currency),
    ];

    let cx = margin + 4;
    doc.setTextColor(15, 23, 42);
    cols.forEach((c, idx) => {
      doc.text(cells[idx], c.align === 'right' ? cx + c.w - 4 : cx, y + 12, { align: c.align });
      cx += c.w;
    });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 17, pageW - margin, y + 17);
    y += 18;
  }

  const slug = params.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'flexiledger'}-report-${slug}.pdf`;
  doc.save(filename);
  return filename;
}
