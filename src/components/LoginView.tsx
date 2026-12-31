import { ArrowRight, Layers, ShieldCheck, Wallet } from 'lucide-react';
import { useState } from 'react';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  error?: string | null;
}

export function LoginView({ onSignIn, error }: LoginViewProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await onSignIn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Auth Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 md:p-12 lg:p-16">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center font-display font-bold text-sm tracking-tight">
            FL
          </div>
          <span className="font-display font-bold text-lg tracking-tight whitespace-nowrap">
            FlexiLedger OMS
          </span>
        </div>

        <div className="my-12 max-w-md">
          <h1
            className="text-3xl md:text-4xl font-bold tracking-tight leading-tight mb-4 text-slate-900 dark:text-slate-100"
            style={{ textWrap: 'balance' }}
          >
            Multi-business orders, due ledgers, and press job tickets in one place.
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed mb-8">
            Configure custom order schemas, track partial installment payments across Cash, bKash, Nagad, or bank transfers, and inspect permanent before-and-after audit logs.
          </p>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-60 text-white font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            {busy ? 'Opening Google Sign-In…' : 'Sign in with Google'}
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <div className="mt-10 space-y-4 border-t border-slate-200 dark:border-slate-800 pt-8">
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Config-Driven Printing Press Engine</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Dynamic GSM, color mode, finishing options, proof status, and cost breakdown formula.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Wallet className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Automatic Payment &amp; Due Ledger</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Multiple installments sync total, paid, due, and unpaid/partial/paid status atomically.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Immutable Audit Trail &amp; RBAC</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Append-only change records with strict role separation for sales, operators, cashiers, and auditors.</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Role-verified access · Printing Press &amp; Multi-Business Operations
        </p>
      </div>

      {/* Right Editorial Media Panel */}
      <div className="hidden lg:block lg:col-span-7 relative overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/press_studio_hero_1798641848793.jpg"
          alt="Modern offset printing press studio with Pantone swatches and packaging samples"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 max-w-xl text-white">
          <p className="text-xs font-mono tracking-wider text-blue-300 mb-3">
            Printing Press Module · Offset, Digital &amp; Packaging
          </p>
          <p className="text-2xl font-display font-semibold leading-snug tracking-tight mb-3">
            From job ticket to press floor to final settlement without losing a single edit.
          </p>
          <p className="text-sm text-slate-300">
            Track Pending · Design &amp; Proof · Approved · Printing · Finishing · Ready · Delivered
          </p>
        </div>
      </div>
    </div>
  );
}
