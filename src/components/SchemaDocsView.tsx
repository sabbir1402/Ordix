import { Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import schemaSql from '../../database/schema.sql?raw';

const FOLDER_STRUCTURE = `flexiledger-oms/
├── database/
│   └── schema.sql                 # Relational PostgreSQL / MySQL DDL + Triggers
├── firestore.rules                # Enforced RBAC & Append-Only Audit Security Rules
├── firebase-blueprint.json        # Entity Schema Intermediate Representation
└── src/
    ├── firebase.ts                # Firebase SDK Init & Structured Error Handler
    ├── types/oms.ts               # Core Domain Types (Multi-Business, Press, Ledger)
    ├── config/
    │   ├── businessTemplates.ts   # 6 Templates (Printing Press, Retail, Medical, etc.)
    │   └── roles.ts               # Granular RBAC Permission Matrix
    ├── lib/
    │   ├── validation.ts          # Zod Validation & Safe URL Sanitizer
    │   └── calculations.ts        # Cost Breakdown, Due Ledger & Diff Engine
    ├── services/
    │   └── omsService.ts          # Atomic Order, Payment & Audit Trail Transactions
    └── components/
        ├── DashboardView.tsx      # KPI Summary Cards & Settlement Charts
        ├── OrdersView.tsx         # Filterable Order & Payment Ledger
        ├── OrderFormModal.tsx     # Config-Driven Printing Press Job Ticket Form
        ├── PaymentModal.tsx       # Multi-Installment Payment Recorder
        ├── PrintableInvoice.tsx   # Print/PDF Invoice & Press Job Ticket
        ├── TasksView.tsx          # Employee Assigned Job Queue
        ├── AuditLogsView.tsx      # Immutable Side-by-Side Before/After Inspector
        ├── BusinessConfigView.tsx # Dynamic JSON Schema & Workflow Builder
        └── TeamRolesView.tsx      # Employee Accounts & Permission Matrix`;

export function SchemaDocsView() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(schemaSql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([schemaSql], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flexiledger_oms_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
            System Architecture &amp; Folder Structure
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clean config-driven separation between schema definitions, transactional ledger logic, RBAC security rules, and dynamic UI views.
          </p>
          <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 text-xs font-mono overflow-x-auto leading-relaxed">
            {FOLDER_STRUCTURE}
          </pre>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
                Relational Database Schema (SQL DDL)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PostgreSQL 15+ (with MySQL 8+ mapping notes) · Includes immutability &amp; payment sync triggers
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy SQL'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .sql
              </button>
            </div>
          </div>

          <pre className="p-6 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-[62vh] leading-relaxed">
            {schemaSql}
          </pre>
        </div>
      </div>
    </div>
  );
}
