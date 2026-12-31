import { Download, ExternalLink, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatMoney,
  formatTimestamp,
  getNextWorkflowStage,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PROOF_STATUS_LABELS,
} from '../lib/calculations';
import { exportOrderPdf } from '../lib/pdfExport';
import { sanitizeExternalUrl, sanitizeLogoUrl } from '../lib/validation';
import { loadOrderPayments } from '../services/omsService';
import type { Business, Order, Payment, ProofStatus, RolePermissionsMap } from '../types/oms';

interface PrintableInvoiceProps {
  order: Order;
  business: Business;
  permissions: RolePermissionsMap;
  onClose: () => void;
  onAdvanceStage: (order: Order, stage: string, proofStatus?: ProofStatus, designFileUrl?: string) => Promise<void>;
  onOpenPayment: (order: Order) => void;
  onRequestDelete: (order: Order) => Promise<void>;
}

export function PrintableInvoice({
  order,
  business,
  permissions,
  onClose,
  onAdvanceStage,
  onOpenPayment,
  onRequestDelete,
}: PrintableInvoiceProps) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [docMode, setDocMode] = useState<'invoice' | 'ticket'>(
    permissions.canViewFinancials ? 'invoice' : 'ticket'
  );
  const [busy, setBusy] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [proofLink, setProofLink] = useState(order.designFileUrl || '');
  const [proofStatus, setProofStatus] = useState<ProofStatus>(order.proofStatus || 'pending');

  const symbol = business.currencySymbol || '৳';
  const nextStage = getNextWorkflowStage(business.workflowStages, order.workflowStage);
  const safeDesignUrl = sanitizeExternalUrl(order.designFileUrl);
  const safeLogoUrl = sanitizeLogoUrl(business.logoUrl);
  const paymentMethodsSummary =
    payments.length > 0
      ? Array.from(new Set(payments.map((p) => PAYMENT_METHOD_LABELS[p.method]))).join(', ')
      : '—';

  useEffect(() => {
    if (!permissions.canViewFinancials) return;
    let active = true;
    loadOrderPayments(order.id)
      .then((rows) => {
        if (active) setPayments(rows);
      })
      .catch(() => {
        // leave empty
      });
    return () => {
      active = false;
    };
  }, [order.id, order.paidAmount, permissions.canViewFinancials]);

  // Direct synchronous user click handler (never wrapped in async) so browsers allow print dialog
  const handlePrintNow = () => {
    setExportNotice(null);
    try {
      window.print();
    } catch {
      setExportNotice('Your browser blocked the print dialog. Use "Download PDF" to save an A4 copy directly.');
    }
  };

  const handleDownloadPdf = async () => {
    setExportNotice(null);
    setExportingPdf(true);
    try {
      const filename = await exportOrderPdf({
        order,
        business,
        payments,
        mode: docMode,
        includeFinancials: permissions.canViewFinancials,
      });
      setExportNotice(`Saved ${filename} to your downloads folder.`);
    } catch (err) {
      setExportNotice(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed. Try Print instead.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleMoveStage = async (target: string) => {
    setBusy(true);
    try {
      await onAdvanceStage(order, target, proofStatus, proofLink);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProof = async () => {
    setBusy(true);
    try {
      await onAdvanceStage(order, order.workflowStage, proofStatus, proofLink);
    } finally {
      setBusy(false);
    }
  };

  const cost = order.costBreakdown;
  const chargeLabels = business.pricingRules.chargeLabels;

  return (
    <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden print-sheet">
        {/* Top Print Preview Toolbar (hidden when printing) */}
        <div className="no-print px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
              {permissions.canViewFinancials && (
                <button
                  type="button"
                  onClick={() => setDocMode('invoice')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    docMode === 'invoice'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Invoice Preview
                </button>
              )}
              <button
                type="button"
                onClick={() => setDocMode('ticket')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  docMode === 'ticket'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Job Ticket
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canRecordPayment && order.dueAmount > 0 && (
              <button
                type="button"
                onClick={() => onOpenPayment(order)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer whitespace-nowrap"
              >
                Record Remaining / Installment Payment
              </button>
            )}
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? 'Building PDF…' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrintNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Now
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportNotice && (
          <div className="no-print px-6 py-2.5 bg-blue-50 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
            <span>{exportNotice}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Scrollable Printable A4 Document Body */}
        <div className="print-scroll-body overflow-y-auto flex-1 p-6 md:p-8 space-y-6">
          {/* Branded Header Block */}
          <div className="print-keep-together flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
            <div className="flex items-start gap-3.5">
              <div className="w-14 h-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
                {safeLogoUrl ? (
                  <img
                    src={safeLogoUrl}
                    alt={`${business.name} logo`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <span className="font-display font-bold text-lg text-blue-700 dark:text-blue-400 print-accent">
                    {(business.name || 'FL').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <p className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400 print-accent mb-0.5">
                  {docMode === 'invoice' ? 'OFFICIAL INVOICE' : 'PRODUCTION JOB TICKET'}
                </p>
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  {business.name}
                </h2>
                {business.tagline && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {business.tagline}
                  </p>
                )}
                {(business.address || business.phone || business.email) && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {[business.address, business.phone, business.email].filter(Boolean).join(' · ')}
                  </p>
                )}
                {business.taxRegNo && (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    Tax / BIN / Reg No: {business.taxRegNo}
                  </p>
                )}
              </div>
            </div>

            <div className="text-right">
              <p className="text-xl font-mono font-semibold text-slate-900 dark:text-slate-100">
                {order.orderCode}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Stage: <strong className="text-slate-800 dark:text-slate-200">{order.workflowStage}</strong>
              </p>
              {order.estimatedDeliveryDate && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Est. Delivery: <span className="font-mono">{order.estimatedDeliveryDate}</span>
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Status:{' '}
                <strong
                  className={
                    order.paymentStatus === 'paid'
                      ? 'text-emerald-700 dark:text-emerald-400 print-paid'
                      : order.paymentStatus === 'partial'
                      ? 'text-amber-700 dark:text-amber-400 print-due'
                      : 'text-red-700 dark:text-red-400'
                  }
                >
                  {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                </strong>
              </p>
            </div>
          </div>

          {/* Compact Payment Summary Strip (visible on both Invoice and Job Ticket for authorized roles) */}
          {permissions.canViewFinancials && (
            <div className="print-keep-together grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Order Total</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatMoney(order.totalAmount, symbol)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Advance Paid</p>
                <p className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 print-paid mt-0.5">
                  {formatMoney(order.paidAmount, symbol)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Remaining Due</p>
                <p className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400 print-due mt-0.5">
                  {formatMoney(order.dueAmount, symbol)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Payment Method</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate" title={paymentMethodsSummary}>
                  {paymentMethodsSummary}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Payment Status</p>
                <p
                  className={`font-semibold mt-0.5 ${
                    order.paymentStatus === 'paid'
                      ? 'text-emerald-700 dark:text-emerald-400 print-paid'
                      : order.paymentStatus === 'partial'
                      ? 'text-amber-700 dark:text-amber-400 print-due'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {order.paymentStatus === 'paid'
                    ? 'Full Paid'
                    : order.paymentStatus === 'partial'
                    ? 'Partial'
                    : PAYMENT_STATUS_LABELS[order.paymentStatus]}
                </p>
              </div>
            </div>
          )}

          {/* Customer & Order Meta */}
          <div className="print-keep-together grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Customer Details</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{order.customerName}</p>
              {order.customerPhone && (
                <p className="text-xs text-slate-600 dark:text-slate-400 font-mono mt-0.5">{order.customerPhone}</p>
              )}
              {order.customerAddress && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{order.customerAddress}</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Job Summary</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{order.jobTitle}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Proof: <strong>{order.proofStatus ? PROOF_STATUS_LABELS[order.proofStatus] : '—'}</strong>
                {order.assignedToName ? ` · Assigned: ${order.assignedToName}` : ''}
              </p>
              {safeDesignUrl && (
                <a
                  href={safeDesignUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-print inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline mt-1"
                >
                  Open Design File <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* Dynamic Custom Specifications Table */}
          <div className="print-keep-together">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {business.businessType === 'printing_press' ? 'Printing Press Specifications' : 'Order Specifications'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {business.customFields.map((field) => {
                const rawVal = order.customFields?.[field.key];
                const display = Array.isArray(rawVal)
                  ? rawVal.join(', ') || 'None'
                  : rawVal !== undefined && rawVal !== ''
                  ? `${String(rawVal)}${field.unit ? ` ${field.unit}` : ''}`
                  : '—';
                return (
                  <div
                    key={field.key}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{field.label}</p>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                      {display}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {order.notes && (
            <div className="print-keep-together p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Production Notes
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300">{order.notes}</p>
            </div>
          )}

          {/* Invoice Financial Section */}
          {docMode === 'invoice' && permissions.canViewFinancials && (
            <div className="print-keep-together grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-slate-200 dark:border-slate-800 pt-6">
              <div className="md:col-span-7">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Payment History
                </p>
                {payments.length === 0 ? (
                  <p className="text-xs text-slate-400">No payments recorded yet.</p>
                ) : (
                  <table className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Txn ID</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                            {formatTimestamp(p.createdAt)}
                          </td>
                          <td className="py-2 px-3 font-medium">{PAYMENT_METHOD_LABELS[p.method]}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{p.transactionId || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                            {formatMoney(p.amount, symbol)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="md:col-span-5 space-y-2 text-xs">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Cost Breakdown
                </p>
                {cost && (
                  <>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{chargeLabels.designCharge}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cost.designCharge, symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{chargeLabels.plateSetupCharge}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cost.plateSetupCharge, symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{chargeLabels.printMaterialCost}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cost.printMaterialCost, symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{chargeLabels.finishingCost}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cost.finishingCost, symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{chargeLabels.deliveryCharge}</span>
                      <span className="font-mono tabular-nums">{formatMoney(cost.deliveryCharge, symbol)}</span>
                    </div>
                    <div className="flex justify-between text-red-600 dark:text-red-400">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">−{formatMoney(cost.discount, symbol)}</span>
                    </div>
                  </>
                )}

                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 mt-2 flex justify-between text-sm font-bold text-slate-900 dark:text-slate-100">
                  <span>Total Amount</span>
                  <span className="font-mono tabular-nums">{formatMoney(order.totalAmount, symbol)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400 print-paid font-medium">
                  <span>Paid / Advance</span>
                  <span className="font-mono tabular-nums">{formatMoney(order.paidAmount, symbol)}</span>
                </div>
                <div className="flex justify-between text-amber-700 dark:text-amber-400 print-due font-semibold">
                  <span>Due Amount ({PAYMENT_STATUS_LABELS[order.paymentStatus]})</span>
                  <span className="font-mono tabular-nums">{formatMoney(order.dueAmount, symbol)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Print-only footer */}
          <div className="hidden print-only pt-6 mt-6 border-t border-slate-300 text-[10px] text-slate-500 flex justify-between">
            <span>{business.name} · {order.orderCode}</span>
            <span>Printed {new Date().toLocaleDateString()}</span>
          </div>

          {/* Interactive Workflow & Proof Controls (Hidden when printing) */}
          {(permissions.canAdvanceWorkflow || permissions.canUpdateProof) && (
            <div className="no-print border-t border-slate-200 dark:border-slate-800 pt-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Update Design Proof Link
                  </label>
                  <input
                    type="url"
                    value={proofLink}
                    onChange={(e) => setProofLink(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Proof Status
                  </label>
                  <select
                    value={proofStatus}
                    onChange={(e) => setProofStatus(e.target.value as ProofStatus)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="pending">Pending Proof</option>
                    <option value="approved">Approved</option>
                    <option value="revision_needed">Revision Needed</option>
                    <option value="not_applicable">N/A</option>
                  </select>
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveProof}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Save Proof
                  </button>
                  {permissions.canAdvanceWorkflow && nextStage && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleMoveStage(nextStage)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer whitespace-nowrap"
                    >
                      Move to {nextStage}
                    </button>
                  )}
                </div>
              </div>

              {permissions.canAdvanceWorkflow && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 mr-1">Set Stage:</span>
                  {business.workflowStages.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      disabled={busy || stage === order.workflowStage}
                      onClick={() => handleMoveStage(stage)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                        stage === order.workflowStage
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-500'
                      }`}
                    >
                      {stage}
                    </button>
                  ))}
                </div>
              )}

              {permissions.canEditCustomer && !order.deleteRequested && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onRequestDelete(order)}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Flag Delete / Cancellation Request (Logged to Audit)
                  </button>
                </div>
              )}
              {order.deleteRequested && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  Cancellation / delete review requested — logged permanently in audit trail.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
