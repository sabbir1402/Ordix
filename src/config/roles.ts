import type { AssignableRoleKey, RoleConfig, RoleKey, RolePermissionsMap } from '../types/oms';

export const DEFAULT_ROLE_CONFIGS: Omit<RoleConfig, 'id' | 'updatedAt'>[] = [
  {
    roleKey: 'super_admin',
    label: 'Super Admin / Owner',
    description: 'Full control over business schemas, pricing rules, financial reports, employees, and immutable audit logs.',
    permissions: {
      canCreateOrder: true,
      canEditCustomer: true,
      canViewAllOrders: true,
      canUpdateProof: true,
      canAdvanceWorkflow: true,
      canRecordPayment: true,
      canViewFinancials: true,
      canManageTeam: true,
      canManageBusinesses: true,
      canViewAudit: true,
    },
  },
  {
    roleKey: 'order_sales',
    label: 'Order / Sales Staff',
    description: 'Create orders, update customer details, assign jobs, and track order progress.',
    permissions: {
      canCreateOrder: true,
      canEditCustomer: true,
      canViewAllOrders: true,
      canUpdateProof: true,
      canAdvanceWorkflow: false,
      canRecordPayment: true,
      canViewFinancials: false,
      canManageTeam: false,
      canManageBusinesses: false,
      canViewAudit: false,
    },
  },
  {
    roleKey: 'designer_operator',
    label: 'Designer / Press Operator',
    description: 'View assigned job tickets only, upload design proofs, and advance production stages without financial access.',
    permissions: {
      canCreateOrder: false,
      canEditCustomer: false,
      canViewAllOrders: false,
      canUpdateProof: true,
      canAdvanceWorkflow: true,
      canRecordPayment: false,
      canViewFinancials: false,
      canManageTeam: false,
      canManageBusinesses: false,
      canViewAudit: false,
    },
  },
  {
    roleKey: 'accountant',
    label: 'Accountant / Cashier',
    description: 'Record partial or full payments, track customer dues, and print official invoices.',
    permissions: {
      canCreateOrder: false,
      canEditCustomer: false,
      canViewAllOrders: true,
      canUpdateProof: false,
      canAdvanceWorkflow: false,
      canRecordPayment: true,
      canViewFinancials: true,
      canManageTeam: false,
      canManageBusinesses: false,
      canViewAudit: false,
    },
  },
  {
    roleKey: 'auditor',
    label: 'Auditor (Read-Only)',
    description: 'Inspect orders, payment ledgers, and immutable audit trail history with zero edit privileges.',
    permissions: {
      canCreateOrder: false,
      canEditCustomer: false,
      canViewAllOrders: true,
      canUpdateProof: false,
      canAdvanceWorkflow: false,
      canRecordPayment: false,
      canViewFinancials: true,
      canManageTeam: false,
      canManageBusinesses: false,
      canViewAudit: true,
    },
  },
];

export const ROLE_LABELS: Record<RoleKey, string> = {
  super_admin: 'Super Admin / Owner',
  order_sales: 'Order / Sales Staff',
  designer_operator: 'Designer / Press Operator',
  accountant: 'Accountant / Cashier',
  auditor: 'Auditor (Read-Only)',
  pending: 'Pending Approval',
};

export const PERMISSION_LABELS: Record<keyof RolePermissionsMap, string> = {
  canCreateOrder: 'Create Orders',
  canEditCustomer: 'Edit Customer Details',
  canViewAllOrders: 'View All Orders',
  canUpdateProof: 'Upload / Update Proofs',
  canAdvanceWorkflow: 'Advance Workflow Stages',
  canRecordPayment: 'Record Payments',
  canViewFinancials: 'View Financials & Dues',
  canManageTeam: 'Manage Team & Roles',
  canManageBusinesses: 'Configure Businesses',
  canViewAudit: 'Inspect Audit Logs',
};

export function getPermissionsForRole(roleKey: RoleKey, roleConfigs: RoleConfig[]): RolePermissionsMap {
  if (roleKey === 'super_admin') {
    return DEFAULT_ROLE_CONFIGS[0].permissions;
  }
  const found = roleConfigs.find((r) => r.roleKey === roleKey);
  if (found) return found.permissions;
  const fallback = DEFAULT_ROLE_CONFIGS.find((r) => r.roleKey === (roleKey as AssignableRoleKey));
  return (
    fallback?.permissions ?? {
      canCreateOrder: false,
      canEditCustomer: false,
      canViewAllOrders: false,
      canUpdateProof: false,
      canAdvanceWorkflow: false,
      canRecordPayment: false,
      canViewFinancials: false,
      canManageTeam: false,
      canManageBusinesses: false,
      canViewAudit: false,
    }
  );
}
