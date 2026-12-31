import { Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BUSINESS_TEMPLATES, BUSINESS_TYPE_LABELS } from '../config/businessTemplates';
import { businessFormSchema } from '../lib/validation';
import type { Business, BusinessType, CustomFieldSchema, FieldType } from '../types/oms';

interface BusinessConfigViewProps {
  businesses: Business[];
  onSaveBusiness: (
    data: Omit<Business, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    businessId?: string,
    oldData?: Business
  ) => Promise<void>;
}

const BUSINESS_TYPES: BusinessType[] = [
  'printing_press',
  'retail_wholesale',
  'pharmacy_medical',
  'food_catering',
  'custom_services',
  'fashion_boutique',
];

export function BusinessConfigView({ businesses, onSaveBusiness }: BusinessConfigViewProps) {
  const [editingId, setEditingId] = useState<string | 'new'>(businesses[0]?.id ?? 'new');
  const existing = editingId === 'new' ? undefined : businesses.find((b) => b.id === editingId);

  const [name, setName] = useState(existing?.name ?? BUSINESS_TEMPLATES.printing_press.name);
  const [businessType, setBusinessType] = useState<BusinessType>(existing?.businessType ?? 'printing_press');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [orderPrefix, setOrderPrefix] = useState(existing?.orderPrefix ?? 'ORD');
  const [currency, setCurrency] = useState(existing?.currency ?? 'BDT');
  const [currencySymbol, setCurrencySymbol] = useState(existing?.currencySymbol ?? '৳');
  const [workflowText, setWorkflowText] = useState(
    (existing?.workflowStages ?? BUSINESS_TEMPLATES.printing_press.workflowStages).join(', ')
  );
  const [customFields, setCustomFields] = useState<CustomFieldSchema[]>(
    existing?.customFields ?? BUSINESS_TEMPLATES.printing_press.customFields
  );
  const [defaultDeliveryFee, setDefaultDeliveryFee] = useState(
    existing?.pricingRules.defaultDeliveryFee ?? 150
  );
  const [showJson, setShowJson] = useState(false);

  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadIntoEditor = (biz: Business) => {
    setEditingId(biz.id);
    setName(biz.name);
    setBusinessType(biz.businessType);
    setDescription(biz.description ?? '');
    setOrderPrefix(biz.orderPrefix);
    setCurrency(biz.currency);
    setCurrencySymbol(biz.currencySymbol);
    setWorkflowText(biz.workflowStages.join(', '));
    setCustomFields([...biz.customFields]);
    setDefaultDeliveryFee(biz.pricingRules.defaultDeliveryFee || 0);
    setMessage(null);
    setError(null);
  };

  const startNewFromTemplate = (type: BusinessType) => {
    const tpl = BUSINESS_TEMPLATES[type];
    setEditingId('new');
    setName(tpl.name);
    setBusinessType(type);
    setDescription(tpl.description ?? '');
    setOrderPrefix(tpl.orderPrefix);
    setCurrency(tpl.currency);
    setCurrencySymbol(tpl.currencySymbol);
    setWorkflowText(tpl.workflowStages.join(', '));
    setCustomFields([...tpl.customFields]);
    setDefaultDeliveryFee(tpl.pricingRules.defaultDeliveryFee);
    setMessage(null);
    setError(null);
  };

  const addCustomField = () => {
    if (!newFieldLabel.trim()) return;
    const key = newFieldLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key) return;
    const field: CustomFieldSchema = {
      key,
      label: newFieldLabel.trim(),
      type: newFieldType,
      required: newFieldRequired,
      options:
        newFieldType === 'select' || newFieldType === 'multiselect'
          ? newFieldOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
    };
    setCustomFields((prev) => [...prev.filter((f) => f.key !== key), field]);
    setNewFieldLabel('');
    setNewFieldOptions('');
    setNewFieldRequired(false);
  };

  const handleSave = async () => {
    setError(null);
    setMessage(null);
    const parsed = businessFormSchema.safeParse({
      name,
      businessType,
      description,
      orderPrefix: orderPrefix.toUpperCase(),
      currency,
      currencySymbol,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check business fields.');
      return;
    }

    const stages = workflowText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (stages.length < 2) {
      setError('Define at least 2 workflow stages separated by commas.');
      return;
    }

    setSaving(true);
    try {
      const tpl = BUSINESS_TEMPLATES[businessType];
      await onSaveBusiness(
        {
          name: parsed.data.name,
          businessType: parsed.data.businessType,
          description: parsed.data.description,
          orderPrefix: parsed.data.orderPrefix,
          currency: parsed.data.currency,
          currencySymbol: parsed.data.currencySymbol,
          workflowStages: stages,
          terminalStages: ['Delivered', 'Cancelled'],
          customFields,
          pricingRules: {
            enableCostBreakdown: true,
            chargeLabels: existing?.pricingRules.chargeLabels ?? tpl.pricingRules.chargeLabels,
            defaultDeliveryFee: Number(defaultDeliveryFee) || 0,
            taxRatePercent: existing?.pricingRules.taxRatePercent ?? 0,
            notes: existing?.pricingRules.notes ?? tpl.pricingRules.notes,
          },
          isActive: true,
        },
        editingId === 'new' ? undefined : editingId,
        existing
      );
      setMessage(editingId === 'new' ? 'Business profile created and logged.' : 'Configuration updated and logged.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Existing Profiles & Templates */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Configured Businesses
            </h3>
            <button
              type="button"
              onClick={() => startNewFromTemplate('printing_press')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
          </div>

          {businesses.map((biz) => (
            <button
              key={biz.id}
              type="button"
              onClick={() => loadIntoEditor(biz)}
              className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                editingId === biz.id
                  ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{biz.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {BUSINESS_TYPE_LABELS[biz.businessType]} · <span className="font-mono">{biz.orderPrefix}</span> · {biz.customFields.length} fields
              </p>
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Create From Business Template
          </h3>
          <div className="grid grid-cols-1 gap-1.5">
            {BUSINESS_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => startNewFromTemplate(type)}
                className="text-left px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-600 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                + {BUSINESS_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Dynamic Schema Editor */}
      <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              {editingId === 'new' ? 'Create Business Profile' : `Configure: ${name}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customize JSON order fields, workflow stages, and pricing rules without touching code.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJson((s) => !s)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {showJson ? 'Hide JSON' : 'Inspect JSON'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : 'Save Configuration'}
            </button>
          </div>
        </div>

        {message && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business Type
            </label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {BUSINESS_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Order Code Prefix
            </label>
            <input
              type="text"
              value={orderPrefix}
              onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Currency</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Symbol</label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Delivery</label>
              <input
                type="number"
                value={defaultDeliveryFee}
                onChange={(e) => setDefaultDeliveryFee(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Workflow Stages (comma-separated in sequence)
            </label>
            <input
              type="text"
              value={workflowText}
              onChange={(e) => setWorkflowText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Dynamic Fields Builder */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Custom Order Fields Schema ({customFields.length})
          </h3>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {customFields.map((field) => (
              <div key={field.key} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{field.label}</span>
                  <span className="text-slate-500 dark:text-slate-400 ml-2 font-mono">
                    {field.key} · {field.type}
                    {field.required ? ' · required' : ''}
                  </span>
                  {field.options && (
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Options: {field.options.join(', ')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCustomFields((prev) => prev.filter((f) => f.key !== field.key))}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  title="Remove field"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Add Field Form */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] text-slate-500 mb-1">New Field Label</label>
              <input
                type="text"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="e.g., Die Number"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] text-slate-500 mb-1">Type</label>
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as FieldType)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="select">Select</option>
                <option value="multiselect">Multi-select</option>
                <option value="date">Date</option>
                <option value="url">URL</option>
                <option value="textarea">Textarea</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] text-slate-500 mb-1">Options (CSV)</label>
              <input
                type="text"
                disabled={newFieldType !== 'select' && newFieldType !== 'multiselect'}
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
                placeholder="Opt A, Opt B"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                />
                Req
              </label>
              <button
                type="button"
                onClick={addCustomField}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {showJson && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <p className="text-xs font-semibold text-slate-500 mb-2">Live JSON Schema Preview</p>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-64">
              {JSON.stringify(
                {
                  orderPrefix,
                  workflowStages: workflowText.split(',').map((s) => s.trim()).filter(Boolean),
                  customFields,
                },
                null,
                2
              )}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
