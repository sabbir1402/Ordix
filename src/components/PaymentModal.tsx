import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  calculatePaymentState,
  formatMoney,
  formatTimestamp,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/calculations';
import { paymentFormSchema } from '../lib/validation';
import { loadOrderPayments } from '../services/omsService';
import type { Order, Payment, PaymentMethod } from '../types/oms';

interface PaymentModalProps {
  order: Order;
  currencySymbol: string;
  onClose: () => void;
  onRecordPayment: (payload: {
    amount: number;
    method: PaymentMethod;
    transactionId: string;
    note: string;
  }) => Promise<void>;
}

export function PaymentModal({ order, currencySymbol, onClose, onRecordPayment }: PaymentModalProps) {
  const [amount, setAmount] = useState<string>(order.dueAmount > 0 ? String(order.dueAmount) : '');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadOrderPayments(order.id)
      .then((rows) => {
        if (active) setPayments(rows);
      })
      .catch(() => {
        // leave empty
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [order.id]);

  const numericAmount = Number(amount) || 0;
  const preview = calculatePaymentState(order.totalAmount, order.paidAmount + numericAmount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = paymentFormSchema.safeParse({
      amount: numericAmount,
      method,
      transactionId,
      note,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Enter a valid payment amount.');
      return;
    }

    setBusy(true);
    try {
      await onRecordPayment({
        amount: numericAmount,
        method,
        transactionId: transactionId.trim(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              Record Remaining / Installment Payment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{order.orderCode}</span> · {order.jobTitle} · {order.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-6">
          {/* Current Balance Row */}
          <div className="grid grid-cols-3 gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Amount</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMoney(order.totalAmount, currencySymbol)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Paid / Advance</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatMoney(order.paidAmount, currencySymbol)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Due Balance</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {formatMoney(order.dueAmount, currencySymbol)}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Installment Amount ({currencySymbol}) *
                  </label>
                  {order.dueAmount > 0 && (
                    <div className="flex items-center gap-1">
                      {[
                        { label: '25%', val: Math.round(order.dueAmount * 25) / 100 },
                        { label: '50%', val: Math.round(order.dueAmount * 50) / 100 },
                        { label: 'Full Due', val: order.dueAmount },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setAmount(String(preset.val))}
                          className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer whitespace-nowrap"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Payment Method *
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                >
                  <option value="cash">Cash</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Transaction ID / Reference
                </label>
                <input
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g., BKX904821LA or Slip #"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Note
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Advance, second installment, final..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
            </div>

            {numericAmount > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                After saving: Paid becomes{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatMoney(preview.paidAmount, currencySymbol)}
                </strong>{' '}
                · Remaining Due{' '}
                <strong className="text-amber-700 dark:text-amber-400">
                  {formatMoney(preview.dueAmount, currencySymbol)}
                </strong>{' '}
                · Status{' '}
                <strong>{PAYMENT_STATUS_LABELS[preview.paymentStatus]}</strong>
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white transition-colors cursor-pointer"
              >
                {busy ? 'Recording Payment…' : 'Record Payment'}
              </button>
            </div>
          </form>

          {/* History Table */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              Recorded Installments ({payments.length})
            </h3>
            {loadingHistory ? (
              <p className="text-xs text-slate-400">Loading payment ledger…</p>
            ) : payments.length === 0 ? (
              <p className="text-xs text-slate-400">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Method</th>
                      <th className="py-2 px-3">Txn ID</th>
                      <th className="py-2 px-3">Received By</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatTimestamp(p.createdAt)}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {PAYMENT_METHOD_LABELS[p.method]}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                          {p.transactionId || '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                          {p.receivedByName}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatMoney(p.amount, currencySymbol)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
