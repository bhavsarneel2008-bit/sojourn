import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { FreshnessStatus, ReferralStatus } from '../../types/sojourn';

export const StatusBadge: React.FC<{
  status: ReferralStatus | string;
  dark?: boolean;
}> = ({ status, dark = false }) => {
  const isSuccess = status === 'CONFIRMED' || status === 'ADMITTED' || status === 'ACCEPTED';
  const isDanger = status === 'EXHAUSTED' || status === 'CANCELLED' || status === 'REJECTED' || status === 'TIMED_OUT' || status === 'NO_SHOW';

  const cls = isSuccess
    ? dark
      ? 'bg-teal-950/80 text-teal-200 border-teal-700'
      : 'bg-teal-50 text-teal-800 border-teal-300'
    : isDanger
    ? dark
      ? 'bg-rose-950/80 text-rose-200 border-rose-700'
      : 'bg-rose-50 text-rose-800 border-rose-300'
    : dark
    ? 'bg-amber-950/80 text-amber-200 border-amber-700'
    : 'bg-amber-50 text-amber-900 border-amber-300';

  const Icon = isSuccess ? CheckCircle2 : isDanger ? XCircle : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${cls}`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
};

export const FreshnessBadge: React.FC<{
  freshness?: FreshnessStatus;
  dark?: boolean;
}> = ({ freshness = 'BLOCKED', dark = false }) => {
  const map: Record<FreshnessStatus, string> = {
    FRESH: dark ? 'bg-teal-950/70 text-teal-300 border-teal-800' : 'bg-teal-50 text-teal-800 border-teal-300',
    AGING: dark ? 'bg-amber-950/70 text-amber-300 border-amber-800' : 'bg-amber-50 text-amber-900 border-amber-300',
    STALE: dark ? 'bg-orange-950/70 text-orange-300 border-orange-800' : 'bg-orange-50 text-orange-900 border-orange-300',
    BLOCKED: dark ? 'bg-rose-950/70 text-rose-300 border-rose-800' : 'bg-rose-50 text-rose-800 border-rose-300',
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold border ${map[freshness]}`}>
      {freshness}
    </span>
  );
};

export const AlertBanner: React.FC<{
  variant: 'error' | 'success' | 'info';
  message: string;
  dark?: boolean;
}> = ({ variant, message, dark = false }) => {
  const styles =
    variant === 'error'
      ? dark
        ? 'bg-rose-950/70 border-rose-700 text-rose-200'
        : 'bg-rose-50 border-rose-300 text-rose-900'
      : variant === 'success'
      ? dark
        ? 'bg-teal-950/70 border-teal-700 text-teal-200'
        : 'bg-teal-50 border-teal-300 text-teal-900'
      : dark
      ? 'bg-amber-950/60 border-amber-700 text-amber-200'
      : 'bg-amber-50 border-amber-300 text-amber-950';

  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 text-sm flex items-start gap-3 ${styles}`}>
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'primary' | 'danger';
  dark?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, description, confirmLabel, cancelLabel, tone = 'primary', dark = false, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-xl ${
          dark ? 'bg-[#161B22] border-[#2A313C] text-[#F4F1EA]' : 'bg-white border-[#E6E1D6] text-[#161B22]'
        }`}
      >
        <h3 id="confirm-dialog-title" className="text-lg font-semibold">
          {title}
        </h3>
        <p className={`text-sm leading-relaxed ${dark ? 'text-slate-300' : 'text-[#4A525E]'}`}>{description}</p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border min-h-[44px] ${
              dark
                ? 'border-[#2A313C] bg-[#0D1117] text-slate-200 hover:bg-slate-800'
                : 'border-[#E6E1D6] bg-[#FAF8F4] text-[#161B22] hover:bg-[#F3EFE6]'
            }`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] ${
              tone === 'danger'
                ? 'bg-rose-700 hover:bg-rose-600 text-white'
                : 'bg-teal-700 hover:bg-teal-600 text-white'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
