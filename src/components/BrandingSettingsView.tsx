import { Image as ImageIcon, Save, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { brandingFormSchema, sanitizeLogoUrl } from '../lib/validation';
import type { Business, BusinessBranding } from '../types/oms';

interface BrandingSettingsViewProps {
  business: Business;
  onSaveBranding: (branding: BusinessBranding) => Promise<void>;
  isModal?: boolean;
  onClose?: () => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image file.');
  }

  const bitmapUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the uploaded image.'));
    el.src = bitmapUrl;
  });

  // Resize logo cleanly to max 240px while preserving aspect ratio
  const maxDim = 240;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processor unavailable.');
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/png');
  if (dataUrl.length > 100000) {
    dataUrl = canvas.toDataURL('image/webp', 0.86);
  }
  if (dataUrl.length > 100000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  }
  if (dataUrl.length > 118000) {
    throw new Error('Image is still too large after resizing. Please choose a simpler logo.');
  }
  return dataUrl;
}

export function BrandingSettingsView({
  business,
  onSaveBranding,
  isModal = false,
  onClose,
}: BrandingSettingsViewProps) {
  const [name, setName] = useState(business.name || '');
  const [tagline, setTagline] = useState(business.tagline || '');
  const [logoUrl, setLogoUrl] = useState(business.logoUrl || '');
  const [address, setAddress] = useState(business.address || '');
  const [phone, setPhone] = useState(business.phone || '');
  const [email, setEmail] = useState(business.email || '');
  const [taxRegNo, setTaxRegNo] = useState(business.taxRegNo || '');
  const [currencySymbol, setCurrencySymbol] = useState(business.currencySymbol || '৳');
  const [currency, setCurrency] = useState(business.currency || 'BDT');

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const safePreviewLogo = sanitizeLogoUrl(logoUrl);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setLogoUrl(compressed);
      setMessage('Logo loaded and optimized. Click Save Branding to apply everywhere.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const parsed = brandingFormSchema.safeParse({
      name,
      tagline,
      logoUrl,
      address,
      phone,
      email,
      taxRegNo,
      currencySymbol,
      currency,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please review branding fields.');
      return;
    }

    setSaving(true);
    try {
      await onSaveBranding({
        name: parsed.data.name,
        tagline: parsed.data.tagline || '',
        logoUrl: sanitizeLogoUrl(parsed.data.logoUrl),
        address: parsed.data.address || '',
        phone: parsed.data.phone || '',
        email: parsed.data.email || '',
        taxRegNo: parsed.data.taxRegNo || '',
        currencySymbol: parsed.data.currencySymbol,
        currency: parsed.data.currency || business.currency || 'BDT',
      });
      setMessage('Branding saved and synced across navbar, page title, dashboard, and invoices.');
      if (isModal && onClose) {
        setTimeout(onClose, 500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save branding.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600';

  const content = (
    <div className={isModal ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 p-6' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'}>
      {/* Left: Branding Form */}
      <form
        onSubmit={handleSubmit}
        className={`${isModal ? 'lg:col-span-7' : 'lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6'} space-y-5`}
      >
        {!isModal && (
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              Branding &amp; Business Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customize your business identity across the dashboard, sidebar, page title, invoices, job tickets, and exported PDFs. Every change is logged in the audit trail.
            </p>
          </div>
        )}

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
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business / Brand Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Horizon Offset & Packaging"
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tagline / Subtitle
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g., Precision Commercial Printing & Custom Packaging"
              className={inputClass}
            />
          </div>

          {/* Logo Upload / URL */}
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Brand Logo (Upload PNG/JPG/WebP or paste Image URL)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
                {safePreviewLogo ? (
                  <img
                    src={safePreviewLogo}
                    alt="Brand logo preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-slate-400" />
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Optimizing…' : 'Upload Logo'}
              </button>

              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>

            <input
              type="text"
              value={logoUrl.startsWith('data:image/') ? '' : logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder={
                logoUrl.startsWith('data:image/')
                  ? 'Uploaded logo embedded (paste URL here to replace)'
                  : 'https://example.com/your-logo.png'
              }
              className={`${inputClass} text-xs font-mono`}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Suite, Street, Area, City"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1XXX-XXXXXX"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="billing@yourpress.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tax / BIN / Reg No.
            </label>
            <input
              type="text"
              value={taxRegNo}
              onChange={(e) => setTaxRegNo(e.target.value)}
              placeholder="e.g., BIN 00234189-0102"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Currency Symbol *
              </label>
              <input
                type="text"
                required
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                placeholder="৳"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Currency Code
              </label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                placeholder="BDT"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Branding…' : 'Save Branding'}
          </button>
        </div>
      </form>

      {/* Right: Live Identity Preview */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Live Invoice Header Preview
          </p>

          <div className="bg-white border border-slate-200 rounded-lg p-5 text-slate-900 space-y-4">
            <div className="h-1 bg-blue-700 -mx-5 -mt-5 rounded-t-lg" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  {safePreviewLogo ? (
                    <img
                      src={safePreviewLogo}
                      alt="Logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <span className="font-display font-bold text-sm text-blue-700">
                      {(name || 'FL').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-base text-slate-900 truncate">
                    {name || 'Your Business Name'}
                  </p>
                  {tagline && (
                    <p className="text-[11px] text-slate-600">{tagline}</p>
                  )}
                  <p className="text-[10px] text-slate-500 mt-1">
                    {[address, phone, email].filter(Boolean).join(' · ') || 'Address · Phone · Email'}
                  </p>
                  {taxRegNo && (
                    <p className="text-[10px] font-mono text-slate-500">BIN / Tax: {taxRegNo}</p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] font-bold text-blue-700 tracking-wide">INVOICE</p>
                <p className="text-xs font-mono font-semibold">#ORD-2026-1001</p>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-xs">
              <span className="text-slate-500">Sample Total Display</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {currencySymbol || '৳'}12,500
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              Sidebar Header Preview
            </p>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center overflow-hidden shrink-0 font-display font-bold text-xs">
                {safePreviewLogo ? (
                  <img
                    src={safePreviewLogo}
                    alt="Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-white p-0.5"
                  />
                ) : (
                  (name || 'FL').slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-display font-bold text-slate-900 dark:text-slate-100 truncate">
                  {name || 'Your Business Name'}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {tagline || 'Powered by FlexiLedger OMS'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
                Quick Branding Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Update brand name, logo, contact info, and invoice currency.
              </p>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto flex-1">{content}</div>
        </div>
      </div>
    );
  }

  return content;
}
