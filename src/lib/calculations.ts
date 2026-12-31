import type { CostBreakdown, PaymentMethod, PaymentStatus, ProofStatus } from '../types/oms';

export function calculateCostTotal(cost: CostBreakdown): number {
  const gross =
    (Number(cost.designCharge) || 0) +
    (Number(cost.plateSetupCharge) || 0) +
    (Number(cost.printMaterialCost) || 0) +
    (Number(cost.finishingCost) || 0) +
    (Number(cost.deliveryCharge) || 0);
  const net = gross - (Number(cost.discount) || 0);
  return Math.max(0, Math.round(net * 100) / 100);
}

export function calculatePaymentState(totalAmount: number, paidAmount: number): {
  paidAmount: number;
  dueAmount: number;
  paymentStatus: PaymentStatus;
} {
  const safeTotal = Math.max(0, Math.round((Number(totalAmount) || 0) * 100) / 100);
  const safePaid = Math.max(0, Math.round((Number(paidAmount) || 0) * 100) / 100);
  const dueAmount = Math.max(0, Math.round((safeTotal - safePaid) * 100) / 100);

  let paymentStatus: PaymentStatus = 'unpaid';
  if (safePaid === 0) {
    paymentStatus = 'unpaid';
  } else if (safeTotal > 0 && dueAmount <= 0.005) {
    paymentStatus = 'paid';
  } else {
    paymentStatus = 'partial';
  }

  return { paidAmount: safePaid, dueAmount, paymentStatus };
}

export function calculateAdvanceSummary(
  totalAmount: number,
  rawAdvanceInput: string | number,
  collectEnabled: boolean,
  currencySymbol = '৳'
): {
  totalAmount: number;
  advancePaid: number;
  dueAmount: number;
  paymentStatus: PaymentStatus;
  error: string | null;
} {
  const safeTotal = Math.max(0, Math.round((Number(totalAmount) || 0) * 100) / 100);
  if (!collectEnabled) {
    return {
      totalAmount: safeTotal,
      advancePaid: 0,
      dueAmount: safeTotal,
      paymentStatus: 'unpaid',
      error: null,
    };
  }

  const trimmed = String(rawAdvanceInput ?? '').trim();
  const parsed = trimmed === '' ? 0 : Number(trimmed);
  let error: string | null = null;

  if (Number.isNaN(parsed)) {
    error = 'Enter a valid numeric advance amount.';
  } else if (parsed < 0) {
    error = 'Advance amount cannot be negative.';
  } else if (parsed > safeTotal + 0.005) {
    error = `Advance amount cannot exceed Total Amount (${formatMoney(safeTotal, currencySymbol)}).`;
  }

  const clamped = Number.isNaN(parsed)
    ? 0
    : Math.min(safeTotal, Math.max(0, Math.round(parsed * 100) / 100));
  const state = calculatePaymentState(safeTotal, clamped);

  return {
    totalAmount: safeTotal,
    advancePaid: state.paidAmount,
    dueAmount: state.dueAmount,
    paymentStatus: state.paymentStatus,
    error,
  };
}

export function formatMoney(amount: number, symbol = '৳'): string {
  const value = Number(amount) || 0;
  return `${symbol}${value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatOrderCode(prefix: string, seq: number, year = new Date().getFullYear()): string {
  return `#${prefix.toUpperCase()}-${year}-${seq}`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  }
  if (!date) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bkash: 'bKash',
  nagad: 'Nagad',
  bank_transfer: 'Bank Transfer',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  partial: 'Partial',
  paid: 'Paid',
};

export const PROOF_STATUS_LABELS: Record<ProofStatus, string> = {
  pending: 'Pending Proof',
  approved: 'Approved',
  revision_needed: 'Revision Needed',
  not_applicable: 'N/A',
};

export function getNextWorkflowStage(stages: string[], current: string): string | null {
  const idx = stages.indexOf(current);
  if (idx === -1 || idx >= stages.length - 1) return null;
  const candidate = stages[idx + 1];
  if (candidate.toLowerCase() === 'cancelled') return null;
  return candidate;
}

export function diffObjects(
  oldObj?: Record<string, unknown>,
  newObj?: Record<string, unknown>
): Array<{ key: string; before: unknown; after: unknown }> {
  const oldMap = oldObj ?? {};
  const newMap = newObj ?? {};
  const keys = Array.from(new Set([...Object.keys(oldMap), ...Object.keys(newMap)]));
  return keys
    .filter((key) => JSON.stringify(oldMap[key]) !== JSON.stringify(newMap[key]))
    .map((key) => ({
      key,
      before: oldMap[key],
      after: newMap[key],
    }));
}
