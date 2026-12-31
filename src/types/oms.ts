import type { Timestamp } from 'firebase/firestore';

export type BusinessType =
  | 'printing_press'
  | 'retail_wholesale'
  | 'pharmacy_medical'
  | 'food_catering'
  | 'custom_services'
  | 'fashion_boutique';

export type RoleKey =
  | 'super_admin'
  | 'order_sales'
  | 'designer_operator'
  | 'accountant'
  | 'auditor'
  | 'pending';

export type AssignableRoleKey = Exclude<RoleKey, 'pending'>;

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank_transfer';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export type ProofStatus = 'pending' | 'approved' | 'revision_needed' | 'not_applicable';
export type AuditAction = 'CREATE' | 'UPDATE' | 'PAYMENT_ADDED' | 'STATUS_CHANGE' | 'DELETE_REQUEST';
export type AuditEntityType =
  | 'business'
  | 'order'
  | 'payment'
  | 'job_assignment'
  | 'user_profile'
  | 'role'
  | 'catalog_item';

export type FieldType = 'text' | 'number' | 'select' | 'multiselect' | 'date' | 'url' | 'textarea';

export interface CustomFieldSchema {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  unit?: string;
  group?: string;
}

export interface PricingRules {
  enableCostBreakdown: boolean;
  chargeLabels: {
    designCharge: string;
    plateSetupCharge: string;
    printMaterialCost: string;
    finishingCost: string;
    deliveryCharge: string;
  };
  defaultDeliveryFee: number;
  taxRatePercent: number;
  notes?: string;
}

export interface BusinessBranding {
  name: string;
  tagline?: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxRegNo?: string;
  currencySymbol: string;
  currency?: string;
}

export interface Business {
  id: string;
  name: string;
  businessType: BusinessType;
  description?: string;
  tagline?: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxRegNo?: string;
  orderPrefix: string;
  currency: string;
  currencySymbol: string;
  workflowStages: string[];
  terminalStages?: string[];
  customFields: CustomFieldSchema[];
  pricingRules: PricingRules;
  isActive: boolean;
  createdBy: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface RolePermissionsMap {
  canCreateOrder: boolean;
  canEditCustomer: boolean;
  canViewAllOrders: boolean;
  canUpdateProof: boolean;
  canAdvanceWorkflow: boolean;
  canRecordPayment: boolean;
  canViewFinancials: boolean;
  canManageTeam: boolean;
  canManageBusinesses: boolean;
  canViewAudit: boolean;
}

export interface RoleConfig {
  id: string;
  roleKey: AssignableRoleKey;
  label: string;
  description?: string;
  permissions: RolePermissionsMap;
  updatedAt?: Timestamp | Date | string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  roleKey: RoleKey;
  department?: string;
  isActive: boolean;
  businessIds: string[];
  email?: string;
  phone?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface CatalogItem {
  id: string;
  businessId: string;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  description?: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface CostBreakdown {
  designCharge: number;
  plateSetupCharge: number;
  printMaterialCost: number;
  finishingCost: number;
  deliveryCharge: number;
  discount: number;
}

export interface Order {
  id: string;
  businessId: string;
  businessType?: string;
  orderCode: string;
  jobTitle: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customFields?: Record<string, unknown>;
  costBreakdown?: CostBreakdown;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: PaymentStatus;
  workflowStage: string;
  proofStatus?: ProofStatus;
  designFileUrl?: string;
  estimatedDeliveryDate?: string;
  assignedToUid?: string;
  assignedToName?: string;
  notes?: string;
  deleteRequested?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface Payment {
  id: string;
  orderId: string;
  orderCode?: string;
  businessId: string;
  amount: number;
  method: PaymentMethod;
  transactionId?: string;
  receivedByUid: string;
  receivedByName: string;
  note?: string;
  createdAt?: Timestamp | Date | string;
}

export interface JobAssignment {
  id: string;
  businessId: string;
  orderId: string;
  orderCode: string;
  jobTitle: string;
  assigneeUid: string;
  assigneeName: string;
  stage: string;
  priority: 'normal' | 'high' | 'urgent';
  dueDate?: string;
  status: 'open' | 'in_progress' | 'completed';
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  userId: string;
  userName: string;
  entityType: AuditEntityType;
  entityId: string;
  entityLabel?: string;
  action: AuditAction;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  note?: string;
  createdAt?: Timestamp | Date | string;
}

export type ActiveNavTab =
  | 'dashboard'
  | 'orders'
  | 'tasks'
  | 'reports'
  | 'audit'
  | 'businesses'
  | 'branding'
  | 'team'
  | 'schema';
