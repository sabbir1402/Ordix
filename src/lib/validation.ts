import { z } from 'zod';

// Synced verbatim with firebase-blueprint.json & firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PREFIX_PATTERN = /^[A-Z0-9-]+$/;

export const LIMITS = {
  displayName: 120,
  department: 80,
  businessName: 120,
  businessDescription: 500,
  orderPrefix: 16,
  jobTitle: 160,
  customerName: 120,
  customerPhone: 40,
  customerAddress: 300,
  designFileUrl: 500,
  notes: 1000,
  transactionId: 100,
  paymentNote: 400,
  auditNote: 500,
  maxAmount: 100000000,
} as const;

export function sanitizeExternalUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, LIMITS.designFileUrl);
    }
  } catch {
    return '';
  }
  return '';
}

export const orderFormSchema = z.object({
  jobTitle: z.string().trim().min(1, 'Job title is required').max(LIMITS.jobTitle),
  customerName: z.string().trim().min(1, 'Customer name is required').max(LIMITS.customerName),
  customerPhone: z.string().trim().max(LIMITS.customerPhone).optional(),
  customerAddress: z.string().trim().max(LIMITS.customerAddress).optional(),
  designFileUrl: z
    .string()
    .trim()
    .max(LIMITS.designFileUrl)
    .refine(
      (val) => !val || val.startsWith('https://') || val.startsWith('http://'),
      'Design link must start with https:// or http://'
    )
    .optional(),
  proofStatus: z.enum(['pending', 'approved', 'revision_needed', 'not_applicable']),
  estimatedDeliveryDate: z.string().max(30).optional(),
  notes: z.string().max(LIMITS.notes).optional(),
  designCharge: z.number().min(0).max(LIMITS.maxAmount),
  plateSetupCharge: z.number().min(0).max(LIMITS.maxAmount),
  printMaterialCost: z.number().min(0).max(LIMITS.maxAmount),
  finishingCost: z.number().min(0).max(LIMITS.maxAmount),
  deliveryCharge: z.number().min(0).max(LIMITS.maxAmount),
  discount: z.number().min(0).max(LIMITS.maxAmount),
});

export const paymentFormSchema = z.object({
  amount: z.number().positive('Amount must be greater than 0').max(LIMITS.maxAmount),
  method: z.enum(['cash', 'bkash', 'nagad', 'bank_transfer']),
  transactionId: z.string().trim().max(LIMITS.transactionId).optional(),
  note: z.string().trim().max(LIMITS.paymentNote).optional(),
});

export const businessFormSchema = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(LIMITS.businessName),
  businessType: z.enum([
    'printing_press',
    'retail_wholesale',
    'pharmacy_medical',
    'food_catering',
    'custom_services',
    'fashion_boutique',
  ]),
  description: z.string().trim().max(LIMITS.businessDescription).optional(),
  orderPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(LIMITS.orderPrefix)
    .regex(PREFIX_PATTERN, 'Prefix may only contain A–Z, 0–9, and hyphens'),
  currency: z.string().trim().min(1).max(8),
  currencySymbol: z.string().trim().min(1).max(8),
});

export function sanitizeLogoUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 120000 ? trimmed : '';
  }
  return sanitizeExternalUrl(trimmed);
}

export const brandingFormSchema = z.object({
  name: z.string().trim().min(2, 'Business / Brand name must be at least 2 characters').max(LIMITS.businessName),
  tagline: z.string().trim().max(160).optional(),
  logoUrl: z
    .string()
    .trim()
    .max(120000, 'Uploaded logo exceeds maximum size (please use a smaller PNG/JPG/WebP image)')
    .refine(
      (val) =>
        !val ||
        val.startsWith('https://') ||
        val.startsWith('http://') ||
        /^data:image\/(png|jpeg|jpg|webp);base64,/.test(val),
      'Logo must be an HTTPS/HTTP image URL or an uploaded PNG/JPG/WebP image'
    )
    .optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(60).optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Enter a valid business email address')
    .optional(),
  taxRegNo: z.string().trim().max(80).optional(),
  currencySymbol: z.string().trim().min(1, 'Currency symbol is required').max(8),
  currency: z.string().trim().min(1).max(8).optional(),
});

