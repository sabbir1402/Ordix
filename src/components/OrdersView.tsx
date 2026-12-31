import { Plus, Printer, Search, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatMoney,
  PAYMENT_STATUS_LABELS,
  PROOF_STATUS_LABELS,
} from '../lib/calculations';
import type { Business, Order, PaymentStatus, RolePermissionsMap } from '../types/oms';

interface OrdersViewProps {
  business: Business | null;
  orders: Order[];
  permissions: RolePermissionsMap;
  onOpenNewOrder: () => void;
  onSelectOrder: (order: Order) => void;
  onOpenPayment: (order: Order) => void;
}

export function OrdersView({
  business,
  orders,
  permissions,
  onOpenNewOrder,
  onSelectOrder,
  onOpenPayment,
}: OrdersViewProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const symbol = business?.currencySymbol ?? '৳';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (stageFilter !== 'all' && o.workflowStage !== stageFilter) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.jobTitle.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        String(o.customFields?.printCategory ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, stageFilter, paymentFilter]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, job title, customer, category..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Stages</option>
            {(business?.workflowStages ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {permissions.canViewFinancials && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['all', 'paid', 'partial', 'unpaid'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPaymentFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    paymentFilter === status
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {status === 'all' ? 'All' : PAYMENT_STATUS_LABELS[status]}
                </button>
              ))}
            </div>
          )}
        </div>

        {permissions.canCreateOrder && business && (
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Order
          </button>
        )}
      </div>

      {/* Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No orders match your current filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 whitespace-nowrap">Order Code</th>
                  <th className="py-3 px-4">Job &amp; Specs</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Stage</th>
                  <th className="py-3 px-4 whitespace-nowrap">Proof</th>
                  {permissions.canViewFinancials && (
                    <>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Paid / Adv</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Due</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    </>
                  )}
                  <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((order) => {
                  const specBits = [
                    order.customFields?.printCategory,
                    order.customFields?.paperType,
                    order.customFields?.gsm ? `${order.customFields.gsm} GSM` : null,
                    order.customFields?.quantity ? `${order.customFields.quantity} pcs` : null,
                  ].filter(Boolean);

                  return (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {order.orderCode}
                        {order.deleteRequested && (
                          <span className="block text-[10px] text-red-600 dark:text-red-400 font-sans">
                            Delete flagged
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{order.jobTitle}</p>
                        {specBits.length > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {specBits.join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800 dark:text-slate-200">{order.customerName}</p>
                        {order.estimatedDeliveryDate && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            Due {order.estimatedDeliveryDate}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {order.workflowStage}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {order.proofStatus ? PROOF_STATUS_LABELS[order.proofStatus] : '—'}
                      </td>
                      {permissions.canViewFinancials && (
                        <>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatMoney(order.totalAmount, symbol)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatMoney(order.paidAmount, symbol)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap">
                            {formatMoney(order.dueAmount, symbol)}
                          </td>
                          <td
                            className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${
                              order.paymentStatus === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : order.paymentStatus === 'partial'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {order.paymentStatus === 'partial'
                              ? 'Partial · Adv'
                              : PAYMENT_STATUS_LABELS[order.paymentStatus]}
                          </td>
                        </>
                      )}
                      <td
                        className="py-3 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {permissions.canRecordPayment && order.dueAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenPayment(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer whitespace-nowrap"
                              title="Record Remaining / Installment Payment"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              Collect Due
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectOrder(order)}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Open Print / PDF Preview (Invoice & Job Ticket)"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
