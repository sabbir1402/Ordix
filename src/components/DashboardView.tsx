import {
  ArrowUpRight,
  Database,
  Plus,
  Printer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney, PAYMENT_STATUS_LABELS, PROOF_STATUS_LABELS } from '../lib/calculations';
import type { Business, Order, RolePermissionsMap } from '../types/oms';

interface DashboardViewProps {
  business: Business | null;
  orders: Order[];
  permissions: RolePermissionsMap;
  isDark: boolean;
  hasAnyBusiness: boolean;
  seeding: boolean;
  onSeedWorkspace: () => void;
  onOpenNewOrder: () => void;
  onSelectOrder: (order: Order) => void;
  onNavigateOrders: () => void;
  onOpenPayment: (order: Order) => void;
  onOpenBranding?: () => void;
}

export function DashboardView({
  business,
  orders,
  permissions,
  isDark,
  hasAnyBusiness,
  seeding,
  onSeedWorkspace,
  onOpenNewOrder,
  onSelectOrder,
  onNavigateOrders,
  onOpenPayment,
  onOpenBranding,
}: DashboardViewProps) {
  const symbol = business?.currencySymbol ?? '৳';

  if (!hasAnyBusiness) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 md:p-12 flex flex-col justify-center">
            <p className="text-xs font-mono text-blue-700 dark:text-blue-400 mb-3">
              Initial Workspace Setup
            </p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-3">
              Ready to initialize FlexiLedger OMS
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6 max-w-xl">
              Load the default Role Permission Matrix, the pre-configured <strong>Apex Offset &amp; Digital Press</strong> module (with custom GSM, color mode, finishing options, and cost breakdown formula), a secondary Retail Wholesale profile, and 3 sample orders with payment history and audit logs.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {permissions.canManageBusinesses ? (
                <button
                  type="button"
                  onClick={onSeedWorkspace}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'Initializing Workspace…' : 'Initialize Starter Workspace'}
                </button>
              ) : (
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  Your account is awaiting business setup by the Super Admin.
                </p>
              )}
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-60 bg-slate-100 dark:bg-slate-800">
            <img
              src="/src/assets/images/print_samples_grid_1798641849176.jpg"
              alt="Luxury printed stationery, foil stamped cards, and die-cut packaging sample"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  const totalOrders = orders.length;
  const terminalSet = new Set((business?.terminalStages ?? ['Delivered', 'Cancelled']).map((s) => s.toLowerCase()));
  const pendingJobs = orders.filter((o) => !terminalSet.has(o.workflowStage.toLowerCase())).length;
  const totalCollected = orders.reduce((acc, o) => acc + (Number(o.paidAmount) || 0), 0);
  const totalDue = orders.reduce((acc, o) => acc + (Number(o.dueAmount) || 0), 0);
  const totalBilled = orders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

  const paidCount = orders.filter((o) => o.paymentStatus === 'paid').length;
  const partialCount = orders.filter((o) => o.paymentStatus === 'partial').length;
  const unpaidCount = orders.filter((o) => o.paymentStatus === 'unpaid').length;

  const paymentChartData = [
    { name: 'Paid', value: paidCount, color: '#15803d' },
    { name: 'Partial', value: partialCount, color: '#d97706' },
    { name: 'Unpaid', value: unpaidCount, color: '#dc2626' },
  ].filter((d) => d.value > 0);

  const stages = business?.workflowStages ?? [];
  const stageChartData = stages.map((stage) => ({
    stage: stage.length > 10 ? `${stage.slice(0, 9)}…` : stage,
    fullStage: stage,
    count: orders.filter((o) => o.workflowStage === stage).length,
  }));

  const recentOrders = orders.slice(0, 6);
  const axisTickColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';

  return (
    <div className="space-y-6">
      {/* Branded Dashboard Greeting */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {business?.name || 'FlexiLedger OMS'}
          </h2>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {business?.tagline || 'Operations overview, due ledger, and production pipeline'}
            {business?.taxRegNo ? ` · BIN: ${business.taxRegNo}` : ''}
          </p>
        </div>
        {permissions.canManageBusinesses && onOpenBranding && (
          <button
            type="button"
            onClick={onOpenBranding}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Edit Branding
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Total Orders</p>
          <p className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {totalOrders}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {paidCount} Paid · {partialCount} Partial · {unpaidCount} Unpaid
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Pending Jobs</p>
          <p className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {pendingJobs}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Active across workflow stages
          </p>
        </div>

        {permissions.canViewFinancials ? (
          <>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Total Collected</p>
              <p className="text-3xl font-display font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatMoney(totalCollected, symbol)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {totalBilled > 0 ? `${Math.round((totalCollected / totalBilled) * 100)}% of total billed` : 'No invoices yet'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Total Due</p>
              <p className="text-3xl font-display font-bold tracking-tight text-amber-700 dark:text-amber-400 tabular-nums">
                {formatMoney(totalDue, symbol)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                Total Billed {formatMoney(totalBilled, symbol)}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Proofs Approved</p>
              <p className="text-3xl font-display font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
                {orders.filter((o) => o.proofStatus === 'approved').length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">Ready for press run</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Pending Proofs</p>
              <p className="text-3xl font-display font-bold tracking-tight text-amber-700 dark:text-amber-400 tabular-nums">
                {orders.filter((o) => o.proofStatus === 'pending').length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">Awaiting approval</p>
            </div>
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Full Paid vs. Partial vs. Unpaid
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of order settlement status</p>
            </div>
          </div>

          {paymentChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No order data to chart yet
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {paymentChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: isDark ? '#f1f5f9' : '#0f172a',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3">
                {[
                  { label: 'Full Paid', count: paidCount, color: 'bg-emerald-700' },
                  { label: 'Partial Paid', count: partialCount, color: 'bg-amber-600' },
                  { label: 'Unpaid', count: unpaidCount, color: 'bg-red-600' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className={`w-2.5 h-2.5 rounded-sm ${item.color}`} />
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Orders by Workflow Stage
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {business?.name} pipeline load
              </p>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="stage"
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullStage ?? ''
                  }
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDark ? '#f1f5f9' : '#0f172a',
                  }}
                />
                <Bar dataKey="count" name="Orders" fill={isDark ? '#3b82f6' : '#1d4ed8'} radius={[4, 4, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Orders Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Orders &amp; Job Tickets
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any row to inspect specs or print the invoice
            </p>
          </div>
          <div className="flex items-center gap-2">
            {permissions.canCreateOrder && (
              <button
                type="button"
                onClick={onOpenNewOrder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Order
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateOrders}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              View All
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
              No orders recorded for {business?.name} yet.
            </p>
            {permissions.canCreateOrder && (
              <button
                type="button"
                onClick={onOpenNewOrder}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Order
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6 whitespace-nowrap">Code</th>
                  <th className="py-3 px-4">Job &amp; Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Stage</th>
                  <th className="py-3 px-4 whitespace-nowrap">Proof</th>
                  {permissions.canViewFinancials && (
                    <>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Due</th>
                      <th className="py-3 px-4 whitespace-nowrap">Payment</th>
                    </>
                  )}
                  <th className="py-3 px-6 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-6 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {order.orderCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{order.jobTitle}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {order.customerName}
                        {order.customFields?.printCategory ? ` · ${String(order.customFields.printCategory)}` : ''}
                      </p>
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
                          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </td>
                      </>
                    )}
                    <td
                      className="py-3 px-6 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-2">
                        {permissions.canRecordPayment && order.dueAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenPayment(order)}
                            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectOrder(order)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          title="Open Job Ticket & Invoice"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
