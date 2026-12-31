import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  ClipboardList,
  Code2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuditLogsView } from './components/AuditLogsView';
import { BrandingSettingsView } from './components/BrandingSettingsView';
import { BusinessConfigView } from './components/BusinessConfigView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { OrderFormModal } from './components/OrderFormModal';
import { OrdersView } from './components/OrdersView';
import { PaymentModal } from './components/PaymentModal';
import { PrintableInvoice } from './components/PrintableInvoice';
import { ReportsView } from './components/ReportsView';
import { SchemaDocsView } from './components/SchemaDocsView';
import { TasksView } from './components/TasksView';
import { TeamRolesView } from './components/TeamRolesView';
import { getPermissionsForRole, ROLE_LABELS } from './config/roles';
import { auth, googleProvider, testConnection } from './firebase';
import { sanitizeLogoUrl } from './lib/validation';
import {
  createOrderWithAudit,
  ensureUserProfile,
  loadAssignments,
  loadAuditLogs,
  loadBusinesses,
  loadOrders,
  loadRoles,
  loadUsers,
  recordPaymentWithAudit,
  requestOrderDeleteWithAudit,
  saveBusinessBranding,
  saveBusinessConfig,
  seedStarterWorkspace,
  updateAssignmentStatus,
  updateOrderStageWithAudit,
  updateRolePermissions,
  updateUserRole,
} from './services/omsService';
import type {
  ActiveNavTab,
  AssignableRoleKey,
  AuditLog,
  Business,
  BusinessBranding,
  CostBreakdown,
  JobAssignment,
  Order,
  PaymentMethod,
  ProofStatus,
  RoleConfig,
  RoleKey,
  RolePermissionsMap,
  UserProfile,
} from './types/oms';

function WorkspaceApp() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('fl-theme') === 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<RoleKey | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveNavTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [roleConfigs, setRoleConfigs] = useState<RoleConfig[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [assignments, setAssignments] = useState<JobAssignment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showBrandingModal, setShowBrandingModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [reportsRefreshToken, setReportsRefreshToken] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('fl-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const userProf = await ensureUserProfile({
          uid: fbUser.uid,
          displayName: fbUser.displayName,
          email: fbUser.email,
          emailVerified: fbUser.emailVerified,
        });
        setProfile(userProf);
        setAuthError(null);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load user profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const effectiveRoleKey: RoleKey = useMemo(() => {
    if (!profile) return 'pending';
    if (profile.roleKey === 'super_admin' && previewRole) return previewRole;
    return profile.roleKey;
  }, [profile, previewRole]);

  const permissions = useMemo(
    () => getPermissionsForRole(effectiveRoleKey, roleConfigs),
    [effectiveRoleKey, roleConfigs]
  );

  const isActualAdmin = profile?.roleKey === 'super_admin';

  const refreshAll = useCallback(
    async (userProf: UserProfile, preferredBizId?: string) => {
      if (userProf.roleKey === 'pending' || !userProf.isActive) return;
      setLoadingData(true);
      try {
        const [bizList, rolesList, userList] = await Promise.all([
          loadBusinesses(),
          loadRoles(),
          loadUsers(userProf.roleKey === 'super_admin', userProf.uid),
        ]);
        setBusinesses(bizList);
        setRoleConfigs(rolesList);
        setUsers(userList);

        const targetBizId =
          preferredBizId && bizList.some((b) => b.id === preferredBizId)
            ? preferredBizId
            : bizList[0]?.id ?? '';
        setActiveBusinessId(targetBizId);

        const rolePerms = getPermissionsForRole(userProf.roleKey, rolesList);
        const onlyUid = rolePerms.canViewAllOrders ? undefined : userProf.uid;

        const [orderList, assignList, logList] = await Promise.all([
          targetBizId ? loadOrders({ businessId: targetBizId, onlyAssignedToUid: onlyUid }) : Promise.resolve([]),
          loadAssignments({ onlyAssigneeUid: onlyUid, businessId: targetBizId || undefined }),
          rolePerms.canViewAudit ? loadAuditLogs(targetBizId || undefined) : Promise.resolve([]),
        ]);
        setOrders(orderList);
        setAssignments(assignList);
        setAuditLogs(logList);
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    if (profile && profile.roleKey !== 'pending' && profile.isActive) {
      refreshAll(profile, activeBusinessId || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, profile?.roleKey, profile?.isActive]);

  const handleBusinessSwitch = async (nextBizId: string) => {
    setActiveBusinessId(nextBizId);
    if (!profile) return;
    await refreshAll(profile, nextBizId);
  };

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) ?? businesses[0] ?? null,
    [businesses, activeBusinessId]
  );

  // Sync brand name dynamically into browser <title> and cache branding in localStorage
  useEffect(() => {
    if (!activeBusiness) {
      document.title = 'FlexiLedger OMS — Multi-Business Order, Payment & Audit Platform';
      return;
    }
    const subtitle = activeBusiness.tagline || 'Order, Payment & Audit Platform';
    document.title = `${activeBusiness.name} — ${subtitle}`;
    try {
      localStorage.setItem(
        `fl-branding-${activeBusiness.id}`,
        JSON.stringify({
          name: activeBusiness.name,
          tagline: activeBusiness.tagline || '',
          logoUrl: activeBusiness.logoUrl || '',
          currencySymbol: activeBusiness.currencySymbol,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [activeBusiness]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    setPreviewRole(null);
    await signOut(auth);
  };

  const handleSeedWorkspace = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedStarterWorkspace(profile);
      await refreshAll(profile, 'biz-apex-press');
      showToast('Starter workspace initialized with Printing Press & Retail profiles.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateOrder = async (payload: {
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
  }) => {
    if (!profile || !activeBusiness) return;
    await createOrderWithAudit({
      business: activeBusiness,
      actor: profile,
      ...payload,
    });
    await refreshAll(profile, activeBusiness.id);
    setReportsRefreshToken((n) => n + 1);
    const hasAdvance = Boolean(payload.advancePayment && payload.advancePayment.amount > 0);
    showToast(
      hasAdvance
        ? 'Order and advance payment recorded in ledger and audit trail.'
        : 'Order created and logged in audit trail.'
    );
  };

  const handleRecordPayment = async (payload: {
    amount: number;
    method: PaymentMethod;
    transactionId: string;
    note: string;
  }) => {
    if (!profile || !paymentOrder) return;
    await recordPaymentWithAudit({
      order: paymentOrder,
      actor: profile,
      ...payload,
    });
    await refreshAll(profile, activeBusinessId);
    setReportsRefreshToken((n) => n + 1);
    if (selectedOrder && selectedOrder.id === paymentOrder.id) {
      const updated = await loadOrders({ businessId: paymentOrder.businessId });
      const match = updated.find((o) => o.id === paymentOrder.id);
      if (match) setSelectedOrder(match);
    }
    showToast('Payment recorded and balance recalculated.');
  };

  const handleAdvanceStage = async (
    order: Order,
    nextStage: string,
    proofStatus?: ProofStatus,
    designFileUrl?: string
  ) => {
    if (!profile) return;
    await updateOrderStageWithAudit({
      order,
      actor: profile,
      nextStage,
      proofStatus,
      designFileUrl,
    });
    await refreshAll(profile, activeBusinessId);
    setSelectedOrder((prev) =>
      prev && prev.id === order.id
        ? {
            ...prev,
            workflowStage: nextStage,
            proofStatus: proofStatus ?? prev.proofStatus,
            designFileUrl: designFileUrl ?? prev.designFileUrl,
          }
        : prev
    );
    showToast(`Order moved to ${nextStage}.`);
  };

  const handleRequestDelete = async (order: Order) => {
    if (!profile) return;
    await requestOrderDeleteWithAudit(order, profile, 'Flagged for admin review');
    await refreshAll(profile, activeBusinessId);
    setSelectedOrder((prev) => (prev && prev.id === order.id ? { ...prev, deleteRequested: true } : prev));
    showToast('Delete request permanently logged to audit trail.');
  };

  const handleCompleteAssignment = async (assignment: JobAssignment) => {
    if (!profile) return;
    await updateAssignmentStatus({
      assignment,
      actor: profile,
      status: 'completed',
      stage: assignment.stage,
    });
    await refreshAll(profile, activeBusinessId);
    showToast('Assignment marked completed.');
  };

  const handleSaveBusiness = async (
    data: Omit<Business, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    businessId?: string,
    oldData?: Business
  ) => {
    if (!profile) return;
    const savedId = await saveBusinessConfig({
      businessId,
      actor: profile,
      data,
      oldData,
    });
    await refreshAll(profile, savedId);
    showToast('Business configuration saved.');
  };

  const handleSaveBranding = async (branding: BusinessBranding) => {
    if (!profile || !activeBusiness) return;
    await saveBusinessBranding({
      business: activeBusiness,
      actor: profile,
      branding,
    });
    await refreshAll(profile, activeBusiness.id);
    showToast('Branding updated across dashboard, invoices, and PDF exports.');
  };

  const handleUpdateRoleConfig = async (
    roleKey: AssignableRoleKey,
    label: string,
    description: string | undefined,
    perms: RolePermissionsMap
  ) => {
    if (!profile) return;
    await updateRolePermissions({
      roleKey,
      label,
      description,
      permissions: perms,
      actor: profile,
      businessId: activeBusinessId || 'system',
    });
    await refreshAll(profile, activeBusinessId);
    showToast(`Updated permissions for ${label}.`);
  };

  const handleUpdateUserRole = async (
    targetUser: UserProfile,
    roleKey: AssignableRoleKey,
    department: string,
    isActive: boolean
  ) => {
    if (!profile) return;
    await updateUserRole({
      targetUser,
      roleKey,
      department,
      isActive,
      actor: profile,
      businessId: activeBusinessId || 'system',
    });
    await refreshAll(profile, activeBusinessId);
    showToast(`Updated ${targetUser.displayName}.`);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading FlexiLedger OMS…
      </div>
    );
  }

  if (!profile) {
    return <LoginView onSignIn={handleSignIn} error={authError} />;
  }

  if (profile.roleKey === 'pending' || !profile.isActive) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-4">
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
            Account Awaiting Approval
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Signed in as <strong>{profile.displayName}</strong>. A Super Admin must assign your role and business access before you can open the workspace.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: ActiveNavTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
    { id: 'orders', label: 'Orders & Ledger', icon: <ReceiptText className="w-4 h-4" />, visible: true },
    { id: 'tasks', label: 'My Job Queue', icon: <ClipboardList className="w-4 h-4" />, visible: true },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" />, visible: permissions.canViewFinancials },
    { id: 'audit', label: 'Audit Trail', icon: <ShieldCheck className="w-4 h-4" />, visible: permissions.canViewAudit },
    { id: 'businesses', label: 'Businesses', icon: <Building2 className="w-4 h-4" />, visible: permissions.canManageBusinesses },
    { id: 'branding', label: 'Branding & Profile', icon: <Palette className="w-4 h-4" />, visible: permissions.canManageBusinesses && Boolean(activeBusiness) },
    { id: 'team', label: 'Team & Roles', icon: <Users className="w-4 h-4" />, visible: permissions.canManageTeam },
    { id: 'schema', label: 'SQL & Architecture', icon: <Code2 className="w-4 h-4" />, visible: permissions.canManageBusinesses || permissions.canViewAudit },
  ];

  const visibleNav = navItems.filter((n) => n.visible);
  const currentTabLabel = visibleNav.find((n) => n.id === activeTab)?.label ?? 'Dashboard';
  const sidebarBrandName = activeBusiness?.name || 'FlexiLedger OMS';
  const sidebarLogoUrl = sanitizeLogoUrl(activeBusiness?.logoUrl);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center font-display font-bold text-sm overflow-hidden shrink-0">
            {sidebarLogoUrl ? (
              <img
                src={sidebarLogoUrl}
                alt={sidebarBrandName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-white p-0.5"
              />
            ) : (
              sidebarBrandName.slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <span className="block font-display font-bold text-sm tracking-tight truncate">
              {sidebarBrandName}
            </span>
            {activeBusiness?.tagline && (
              <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {activeBusiness.tagline}
              </span>
            )}
          </div>
        </div>

        {/* Business Switcher */}
        {businesses.length > 0 && (
          <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Active Business Profile
            </label>
            <select
              value={activeBusinessId}
              onChange={(e) => handleBusinessSwitch(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {businesses.map((biz) => (
                <option key={biz.id} value={biz.id}>
                  {biz.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Bottom Account & Role Preview */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {isActualAdmin && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Preview Role View
              </label>
              <select
                value={previewRole ?? 'super_admin'}
                onChange={(e) => {
                  const next = e.target.value as RoleKey;
                  setPreviewRole(next === 'super_admin' ? null : next);
                  if (next === 'designer_operator') setActiveTab('tasks');
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="super_admin">Super Admin / Owner</option>
                <option value="order_sales">Order / Sales Staff</option>
                <option value="designer_operator">Designer / Press Operator</option>
                <option value="accountant">Accountant / Cashier</option>
                <option value="auditor">Auditor (Read-Only)</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile.displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {ROLE_LABELS[effectiveRoleKey]}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold truncate">{sidebarBrandName}</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                    activeTab === item.id
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA + theme toggle on right */}
        <header className="no-print h-16 px-4 md:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                {activeBusiness?.name ?? 'Workspace'}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Toggle light/dark mode"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {permissions.canCreateOrder && activeBusiness && (
              <button
                type="button"
                onClick={() => setShowOrderModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                New Order
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto">
          {loadingData && businesses.length === 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            </div>
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              business={activeBusiness}
              orders={orders}
              permissions={permissions}
              isDark={isDark}
              hasAnyBusiness={businesses.length > 0}
              seeding={seeding}
              onSeedWorkspace={handleSeedWorkspace}
              onOpenNewOrder={() => setShowOrderModal(true)}
              onSelectOrder={setSelectedOrder}
              onNavigateOrders={() => setActiveTab('orders')}
              onOpenPayment={setPaymentOrder}
              onOpenBranding={
                permissions.canManageBusinesses && activeBusiness
                  ? () => setShowBrandingModal(true)
                  : undefined
              }
            />
          ) : activeTab === 'orders' ? (
            <OrdersView
              business={activeBusiness}
              orders={orders}
              permissions={permissions}
              onOpenNewOrder={() => setShowOrderModal(true)}
              onSelectOrder={setSelectedOrder}
              onOpenPayment={setPaymentOrder}
            />
          ) : activeTab === 'tasks' ? (
            <TasksView
              business={activeBusiness}
              orders={orders}
              assignments={assignments}
              currentUserUid={profile.uid}
              permissions={permissions}
              onAdvanceStage={(order, stage) => handleAdvanceStage(order, stage)}
              onCompleteAssignment={handleCompleteAssignment}
              onSelectOrder={setSelectedOrder}
            />
          ) : activeTab === 'reports' && permissions.canViewFinancials ? (
            <ReportsView
              businesses={businesses}
              activeBusiness={activeBusiness}
              isDark={isDark}
              canRecordPayment={permissions.canRecordPayment}
              refreshToken={reportsRefreshToken}
              onSelectOrder={setSelectedOrder}
              onOpenPayment={setPaymentOrder}
            />
          ) : activeTab === 'audit' && permissions.canViewAudit ? (
            <AuditLogsView logs={auditLogs} />
          ) : activeTab === 'businesses' && permissions.canManageBusinesses ? (
            <BusinessConfigView businesses={businesses} onSaveBusiness={handleSaveBusiness} />
          ) : activeTab === 'branding' && permissions.canManageBusinesses && activeBusiness ? (
            <BrandingSettingsView
              key={activeBusiness.id}
              business={activeBusiness}
              onSaveBranding={handleSaveBranding}
            />
          ) : activeTab === 'team' && permissions.canManageTeam ? (
            <TeamRolesView
              users={users}
              roleConfigs={roleConfigs}
              onUpdateRoleConfig={handleUpdateRoleConfig}
              onUpdateUserRole={handleUpdateUserRole}
            />
          ) : (
            <SchemaDocsView />
          )}
        </main>
      </div>

      {/* Modals */}
      {showBrandingModal && activeBusiness && (
        <BrandingSettingsView
          key={`modal-${activeBusiness.id}`}
          business={activeBusiness}
          onSaveBranding={handleSaveBranding}
          isModal
          onClose={() => setShowBrandingModal(false)}
        />
      )}

      {showOrderModal && activeBusiness && (
        <OrderFormModal
          business={activeBusiness}
          users={users}
          currentUser={profile}
          canRecordPayment={permissions.canRecordPayment}
          onClose={() => setShowOrderModal(false)}
          onSubmit={handleCreateOrder}
        />
      )}

      {selectedOrder && (() => {
        const orderBiz = businesses.find((b) => b.id === selectedOrder.businessId) ?? activeBusiness;
        if (!orderBiz) return null;
        return (
          <PrintableInvoice
            order={selectedOrder}
            business={orderBiz}
            permissions={permissions}
            onClose={() => setSelectedOrder(null)}
            onAdvanceStage={handleAdvanceStage}
            onOpenPayment={(ord) => {
              setPaymentOrder(ord);
            }}
            onRequestDelete={handleRequestDelete}
          />
        );
      })()}

      {paymentOrder && (() => {
        const payBiz = businesses.find((b) => b.id === paymentOrder.businessId) ?? activeBusiness;
        if (!payBiz) return null;
        return (
          <PaymentModal
            order={paymentOrder}
            currencySymbol={payBiz.currencySymbol}
            onClose={() => setPaymentOrder(null)}
            onRecordPayment={handleRecordPayment}
          />
        );
      })()}

      {/* Subtle Action Toast */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
