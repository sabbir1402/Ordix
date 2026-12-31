import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculateAdvanceSummary, calculateCostTotal, formatMoney } from '../lib/calculations';
import { orderFormSchema } from '../lib/validation';
import type {
  Business,
  CostBreakdown,
  CustomFieldSchema,
  PaymentMethod,
  ProofStatus,
  UserProfile,
} from '../types/oms';

interface OrderFormModalProps {
  business: Business;
  users: UserProfile[];
  currentUser: UserProfile;
  onClose: () => void;
  onSubmit: (payload: {
    jobTitle: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    customFields: Record<string, unknown>;
    costBreakdown: CostBreakdown;
    proofStatus: ProofStatus;
    designFileUrl: string;
    estimatedDeliveryDate: string;
    assignedToUid: string;
    assignedToName: string;
    notes: string;
    advancePayment?: {
      amount: number;
      method: PaymentMethod;
      transactionId: string;
      note: string;
    };
  }) => Promise<void>;
  canRecordPayment?: boolean;
}

export function OrderFormModal({
  business,
  users,
  currentUser,
  onClose,
  onSubmit,
  canRecordPayment = true,
}: OrderFormModalProps) {
  const [jobTitle, setJobTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [designFileUrl, setDesignFileUrl] = useState('');
  const [proofStatus, setProofStatus] = useState<ProofStatus>('pending');
  const [estimatedDeliveryDate, setEstimatedDeliveryDate] = useState('');
  const [assignedToUid, setAssignedToUid] = useState(currentUser.uid);
  const [notes, setNotes] = useState('');

  // Dynamic field values initialized from business JSON schema
  const [dynamicValues, setDynamicValues] = useState<Record<string, unknown>>(() => {
    const init: Record<string, unknown> = {};
    for (const field of business.customFields) {
      if (field.type === 'multiselect') {
        init[field.key] = [];
      } else if (field.type === 'select' && field.options?.length) {
        init[field.key] = field.options[0];
      } else if (field.type === 'number') {
        init[field.key] = '';
      } else {
        init[field.key] = '';
      }
    }
    return init;
  });

  // Printing Press / Configurable Cost Breakdown
  const [costs, setCosts] = useState<CostBreakdown>({
    designCharge: 0,
    plateSetupCharge: 0,
    printMaterialCost: 0,
    finishingCost: 0,
    deliveryCharge: business.pricingRules.defaultDeliveryFee || 0,
    discount: 0,
  });

  // Optional Advance Payment at order creation
  const [receiveAdvance, setReceiveAdvance] = useState(false);
  const [advanceInput, setAdvanceInput] = useState<string>('0');
  const [advanceMethod, setAdvanceMethod] = useState<PaymentMethod>('cash');
  const [advanceTxnRef, setAdvanceTxnRef] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totalAmount = useMemo(() => calculateCostTotal(costs), [costs]);
  const symbol = business.currencySymbol || '৳';
  const chargeLabels = business.pricingRules.chargeLabels;

  const advanceSummary = useMemo(
    () => calculateAdvanceSummary(totalAmount, advanceInput, canRecordPayment && receiveAdvance, symbol),
    [totalAmount, advanceInput, canRecordPayment, receiveAdvance, symbol]
  );

  const rawAdvanceNum = useMemo(() => {
    if (!canRecordPayment || !receiveAdvance || advanceInput.trim() === '') return 0;
    return Number(advanceInput);
  }, [canRecordPayment, receiveAdvance, advanceInput]);

  const advanceValidationError = advanceSummary.error;
  const effectiveAdvance = advanceSummary.advancePaid;
  const paymentPreview = {
    paidAmount: advanceSummary.advancePaid,
    dueAmount: advanceSummary.dueAmount,
    paymentStatus: advanceSummary.paymentStatus,
  };

  const statusBadgeLabel =
    paymentPreview.paymentStatus === 'paid'
      ? 'Paid'
      : paymentPreview.paymentStatus === 'partial'
      ? 'Partial'
      : 'Unpaid';

  const setFieldValue = (key: string, val: unknown) => {
    setDynamicValues((prev) => ({ ...prev, [key]: val }));
  };

  const toggleMultiOption = (key: string, opt: string) => {
    const current = Array.isArray(dynamicValues[key]) ? (dynamicValues[key] as string[]) : [];
    const next = current.includes(opt) ? current.filter((x) => x !== opt) : [...current, opt];
    setFieldValue(key, next);
  };

  const updateCost = (key: keyof CostBreakdown, raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    setCosts((prev) => ({ ...prev, [key]: num }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = orderFormSchema.safeParse({
      jobTitle,
      customerName,
      customerPhone,
      customerAddress,
      designFileUrl,
      proofStatus,
      estimatedDeliveryDate,
      notes,
      ...costs,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check the form inputs.');
      return;
    }

    for (const field of business.customFields) {
      if (field.required) {
        const val = dynamicValues[field.key];
        if (val === '' || val === undefined || val === null || (Array.isArray(val) && val.length === 0)) {
          setError(`${field.label} is required for ${business.name}.`);
          return;
        }
      }
    }

    if (advanceValidationError) {
      setError(advanceValidationError);
      return;
    }

    const assignee = users.find((u) => u.uid === assignedToUid);
    const cleanedCustom: Record<string, unknown> = {};
    for (const f of business.customFields) {
      const val = dynamicValues[f.key];
      cleanedCustom[f.key] = f.type === 'number' ? Number(val) || 0 : val;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        jobTitle: jobTitle.trim(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customFields: cleanedCustom,
        costBreakdown: costs,
        proofStatus,
        designFileUrl: designFileUrl.trim(),
        estimatedDeliveryDate,
        assignedToUid: assignee?.uid || currentUser.uid,
        assignedToName: assignee?.displayName || currentUser.displayName,
        notes: notes.trim(),
        advancePayment:
          canRecordPayment && receiveAdvance && effectiveAdvance > 0
            ? {
                amount: effectiveAdvance,
                method: advanceMethod,
                transactionId: advanceTxnRef.trim(),
                note:
                  effectiveAdvance >= totalAmount - 0.005
                    ? 'Full payment received on order creation'
                    : 'Advance payment received on order creation',
              }
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create order.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderDynamicField = (field: CustomFieldSchema) => {
    const val = dynamicValues[field.key];
    const inputClass =
      'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600';

    if (field.type === 'select') {
      return (
        <select
          value={String(val ?? '')}
          onChange={(e) => setFieldValue(field.key, e.target.value)}
          className={inputClass}
        >
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === 'multiselect') {
      const selected = Array.isArray(val) ? (val as string[]) : [];
      return (
        <div className="flex flex-wrap gap-2">
          {(field.options ?? []).map((opt) => {
            const active = selected.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => toggleMultiOption(field.key, opt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    if (field.type === 'textarea') {
      return (
        <textarea
          rows={2}
          value={String(val ?? '')}
          onChange={(e) => setFieldValue(field.key, e.target.value)}
          placeholder={field.placeholder}
          className={inputClass}
        />
      );
    }

    return (
      <div className="relative">
        <input
          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : field.type === 'url' ? 'url' : 'text'}
          value={String(val ?? '')}
          onChange={(e) => setFieldValue(field.key, e.target.value)}
          placeholder={field.placeholder}
          min={field.type === 'number' ? 0 : undefined}
          className={inputClass}
        />
        {field.unit && field.type === 'number' && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-mono">
            {field.unit}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              {business.businessType === 'printing_press' ? 'New Printing Press Job Ticket' : `New ${business.name} Order`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Config-driven form · Code prefix <span className="font-mono">{business.orderPrefix}</span> · Initial stage: {business.workflowStages[0]}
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

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Core Job & Customer Section */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              01. Order &amp; Customer Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Job Title *
                </label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Executive Matte Visiting Cards with Spot UV"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Company or client name"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+880 1XXX-XXXXXX"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Delivery Address
                </label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Street, area, city"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Dynamic Schema Section */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              02. {business.businessType === 'printing_press' ? 'Printing Press Specifications (Dynamic Schema)' : 'Custom Business Fields (Dynamic Schema)'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {business.customFields.map((field) => (
                <div
                  key={field.key}
                  className={field.type === 'multiselect' || field.type === 'textarea' ? 'md:col-span-2' : ''}
                >
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {field.label} {field.required ? '*' : ''}
                  </label>
                  {renderDynamicField(field)}
                </div>
              ))}
            </div>
          </div>

          {/* Proof, File, Assignment & Delivery */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              03. Design Proof, Delivery &amp; Assignment
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Design File Link (HTTPS)
                </label>
                <input
                  type="url"
                  value={designFileUrl}
                  onChange={(e) => setDesignFileUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Proof Status
                </label>
                <select
                  value={proofStatus}
                  onChange={(e) => setProofStatus(e.target.value as ProofStatus)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                >
                  <option value="pending">Pending Proof</option>
                  <option value="approved">Approved</option>
                  <option value="revision_needed">Revision Needed</option>
                  <option value="not_applicable">Not Applicable</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estimated Delivery Date
                </label>
                <input
                  type="date"
                  value={estimatedDeliveryDate}
                  onChange={(e) => setEstimatedDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assign To Employee
                </label>
                <select
                  value={assignedToUid}
                  onChange={(e) => setAssignedToUid(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                >
                  {(users.length ? users : [currentUser]).map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.roleKey.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Production / Handling Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Special color calibration, Pantone code, or packing instructions"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Cost Breakdown Section */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              04. Cost Breakdown Calculator
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {(
                [
                  ['designCharge', chargeLabels.designCharge],
                  ['plateSetupCharge', chargeLabels.plateSetupCharge],
                  ['printMaterialCost', chargeLabels.printMaterialCost],
                  ['finishingCost', chargeLabels.finishingCost],
                  ['deliveryCharge', chargeLabels.deliveryCharge],
                  ['discount', 'Discount (−)'],
                ] as Array<[keyof CostBreakdown, string]>
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {label} ({symbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={costs[key]}
                    onChange={(e) => updateCost(key, e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Design + Plate/Setup + Print/Material + Finishing + Delivery − Discount
              </p>
              <div className="text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Net Total Amount</p>
                <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatMoney(totalAmount, symbol)}
                </p>
              </div>
            </div>
          </div>

          {/* Advance Payment Section */}
          {canRecordPayment && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  05. Advance Payment
                </h3>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={receiveAdvance}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setReceiveAdvance(checked);
                      if (!checked) setAdvanceInput('0');
                    }}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                  />
                  Collect Advance Payment
                </label>
              </div>

              {receiveAdvance && (
                <div className="space-y-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Quick-fill:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: '25%', amount: Math.round(totalAmount * 0.25 * 100) / 100 },
                        { label: '50%', amount: Math.round(totalAmount * 0.5 * 100) / 100 },
                        { label: '100% (Full Paid)', amount: totalAmount },
                      ].map((preset) => {
                        const isSelected =
                          totalAmount > 0 && Math.abs(rawAdvanceNum - preset.amount) <= 0.005;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={totalAmount <= 0}
                            onClick={() => setAdvanceInput(String(preset.amount))}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                              isSelected
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setAdvanceInput('0')}
                        className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-400 cursor-pointer whitespace-nowrap"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Advance Amount ({symbol})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={advanceInput}
                        onChange={(e) => setAdvanceInput(e.target.value)}
                        placeholder="0"
                        className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${
                          advanceValidationError
                            ? 'border-red-500 focus:ring-red-500/30 text-red-700 dark:text-red-300'
                            : 'border-slate-200 dark:border-slate-700 focus:ring-blue-600/30 focus:border-blue-600 text-slate-900 dark:text-slate-100'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={advanceMethod}
                        onChange={(e) => setAdvanceMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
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
                        value={advanceTxnRef}
                        onChange={(e) => setAdvanceTxnRef(e.target.value)}
                        placeholder="Optional Txn ID / ref"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Received By
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={currentUser.displayName}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  {advanceValidationError && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {advanceValidationError}
                    </p>
                  )}
                </div>
              )}

              {/* Real-Time Payment Summary Box */}
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Amount</p>
                  <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatMoney(totalAmount, symbol)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Advance Paid</p>
                  <p className="text-sm font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatMoney(effectiveAdvance, symbol)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Remaining Due</p>
                  <p className="text-sm font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                    {formatMoney(paymentPreview.dueAmount, symbol)}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">Payment Status</p>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded border whitespace-nowrap ${
                      statusBadgeLabel === 'Paid'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        : statusBadgeLabel === 'Partial'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                        : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'
                    }`}
                  >
                    {statusBadgeLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(advanceValidationError)}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Order…' : 'Create Order & Job Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
