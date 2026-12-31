import { ArrowRight, CheckCircle2, ClipboardList, ExternalLink } from 'lucide-react';
import { getNextWorkflowStage, PROOF_STATUS_LABELS } from '../lib/calculations';
import { sanitizeExternalUrl } from '../lib/validation';
import type { Business, JobAssignment, Order, RolePermissionsMap } from '../types/oms';

interface TasksViewProps {
  business: Business | null;
  orders: Order[];
  assignments: JobAssignment[];
  currentUserUid: string;
  permissions: RolePermissionsMap;
  onAdvanceStage: (order: Order, nextStage: string) => Promise<void>;
  onCompleteAssignment: (assignment: JobAssignment) => Promise<void>;
  onSelectOrder: (order: Order) => void;
}

export function TasksView({
  business,
  orders,
  assignments,
  currentUserUid,
  permissions,
  onAdvanceStage,
  onCompleteAssignment,
  onSelectOrder,
}: TasksViewProps) {
  const terminal = new Set((business?.terminalStages ?? ['Delivered', 'Cancelled']).map((s) => s.toLowerCase()));
  const myActiveOrders = orders.filter((o) => {
    const isMine = o.assignedToUid === currentUserUid;
    return (permissions.canViewAllOrders || isMine) && !terminal.has(o.workflowStage.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
            Assigned Job Tickets
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {permissions.canViewAllOrders
              ? 'Overview of active production tasks across the team.'
              : 'Showing only jobs assigned to you. Company financial totals remain hidden for press operator focus.'}
          </p>
        </div>
      </div>

      {myActiveOrders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No active job tickets in your queue
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            When an order is assigned to you, it will appear here with quick status update controls.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {myActiveOrders.map((order) => {
            const nextStage = business
              ? getNextWorkflowStage(business.workflowStages, order.workflowStage)
              : null;
            const designUrl = sanitizeExternalUrl(order.designFileUrl);

            return (
              <div
                key={order.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                      {order.orderCode}
                    </span>
                    <span className="font-medium text-blue-700 dark:text-blue-400">
                      {order.workflowStage}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    {order.jobTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {order.customerName}
                    {order.estimatedDeliveryDate ? ` · Due ${order.estimatedDeliveryDate}` : ''}
                  </p>

                  {/* Printing specs inline summary */}
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {Boolean(order.customFields?.printCategory) && (
                      <p>Category: <strong className="text-slate-800 dark:text-slate-200">{String(order.customFields?.printCategory)}</strong></p>
                    )}
                    {Boolean(order.customFields?.paperType) && (
                      <p>
                        Material: <strong className="text-slate-800 dark:text-slate-200">{String(order.customFields?.paperType)}</strong>
                        {order.customFields?.gsm ? ` (${String(order.customFields.gsm)} GSM)` : ''}
                      </p>
                    )}
                    {Boolean(order.customFields?.quantity) && (
                      <p className="tabular-nums">
                        Quantity: <strong className="text-slate-800 dark:text-slate-200">{String(order.customFields?.quantity)} pcs</strong>
                      </p>
                    )}
                    <p>
                      Proof: <strong className="text-slate-800 dark:text-slate-200">{order.proofStatus ? PROOF_STATUS_LABELS[order.proofStatus] : '—'}</strong>
                    </p>
                  </div>

                  {designUrl && (
                    <a
                      href={designUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline mt-3"
                    >
                      Open Proof File <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectOrder(order)}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    Open Ticket
                  </button>

                  {permissions.canAdvanceWorkflow && nextStage && (
                    <button
                      type="button"
                      onClick={() => onAdvanceStage(order, nextStage)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Move to {nextStage}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Explicit Job Assignment Queue */}
      {assignments.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Assignment Checklist
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {assignments.map((job) => (
              <div
                key={job.id}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    <span className="font-mono text-xs text-slate-500 mr-2">{job.orderCode}</span>
                    {job.jobTitle}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Assigned to {job.assigneeName} · Stage: {job.stage} · Priority: {job.priority}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs font-semibold ${
                      job.status === 'completed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {job.status === 'completed' ? 'Completed' : job.status === 'in_progress' ? 'In Progress' : 'Open'}
                  </span>
                  {job.status !== 'completed' && permissions.canAdvanceWorkflow && (
                    <button
                      type="button"
                      onClick={() => onCompleteAssignment(job)}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Mark Done
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
