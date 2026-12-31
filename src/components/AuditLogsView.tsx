import { Search, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { diffObjects, formatTimestamp } from '../lib/calculations';
import type { AuditAction, AuditLog } from '../types/oms';

interface AuditLogsViewProps {
  logs: AuditLog[];
}

const ACTION_OPTIONS: Array<'all' | AuditAction> = [
  'all',
  'CREATE',
  'UPDATE',
  'PAYMENT_ADDED',
  'STATUS_CHANGE',
  'DELETE_REQUEST',
];

export function AuditLogsView({ logs }: AuditLogsViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | AuditAction>('all');
  const [selectedId, setSelectedId] = useState<string | null>(logs[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        (log.entityLabel || '').toLowerCase().includes(q) ||
        log.userName.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        (log.note || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter]);

  const activeLog = filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? null;
  const diffs = activeLog ? diffObjects(activeLog.oldValues, activeLog.newValues) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, order code, note..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AuditAction)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            {ACTION_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a === 'all' ? 'All Actions' : a}
              </option>
            ))}
          </select>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          Append-only · Edit and delete permanently blocked
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Audit Feed */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[68vh] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No audit records match your filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((log) => {
                const isSelected = activeLog?.id === log.id;
                return (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setSelectedId(log.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span
                        className={`font-mono font-semibold ${
                          log.action === 'DELETE_REQUEST'
                            ? 'text-red-700 dark:text-red-400'
                            : log.action === 'PAYMENT_ADDED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : log.action === 'STATUS_CHANGE'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatTimestamp(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {log.entityLabel || log.entityId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {log.userName} · {log.entityType}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Side-by-Side Diff Inspector */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          {!activeLog ? (
            <p className="text-sm text-slate-500">Select an audit entry to inspect before/after changes.</p>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1">
                  {activeLog.action} · {activeLog.entityType} · {activeLog.entityId}
                </p>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
                  {activeLog.entityLabel || activeLog.entityId}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Actor: <strong className="text-slate-800 dark:text-slate-200">{activeLog.userName}</strong> ·{' '}
                  {formatTimestamp(activeLog.createdAt)}
                </p>
                {activeLog.note && (
                  <p className="text-sm text-slate-700 dark:text-slate-300 mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {activeLog.note}
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                  Side-by-Side Change Inspector (Before vs. After)
                </h4>

                {diffs.length === 0 ? (
                  <p className="text-xs text-slate-400">No field-level diff payload recorded.</p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2.5 px-3 w-1/4">Field</th>
                          <th className="py-2.5 px-3 w-[37.5%]">Before (Old)</th>
                          <th className="py-2.5 px-3 w-[37.5%]">After (New)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {diffs.map((row) => (
                          <tr key={row.key}>
                            <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-300 align-top">
                              {row.key}
                            </td>
                            <td className="py-2.5 px-3 text-red-700 dark:text-red-400 bg-red-50/40 dark:bg-red-950/20 break-words align-top">
                              {row.before === undefined ? '—' : JSON.stringify(row.before)}
                            </td>
                            <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 break-words align-top">
                              {row.after === undefined ? '—' : JSON.stringify(row.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
