import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { FreshnessStatus, ReferralStatus } from '../../types/sojourn';

export const SOJOURN_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const FilmGrainOverlay: React.FC = () => (
  <svg
    aria-hidden="true"
    className="hidden sm:block pointer-events-none fixed inset-0 z-50 h-full w-full opacity-[0.02]"
  >
    <filter id="sojourn-grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
    </filter>
    <rect width="100%" height="100%" filter="url(#sojourn-grain)" />
  </svg>
);

export const StatusBadge: React.FC<{
  status: ReferralStatus | string;
  dark?: boolean;
}> = ({ status, dark = false }) => {
  const isSuccess = status === 'CONFIRMED' || status === 'ADMITTED' || status === 'ACCEPTED';
  const isDanger =
    status === 'EXHAUSTED' ||
    status === 'CANCELLED' ||
    status === 'REJECTED' ||
    status === 'TIMED_OUT' ||
    status === 'NO_SHOW';

  const cls = isSuccess
    ? dark
      ? 'bg-[#0F766E]/25 text-teal-200 border-[#0F766E]/60'
      : 'bg-[#CCFBF1]/60 text-[#0F766E] border-[#0F766E]/30'
    : isDanger
    ? dark
      ? 'bg-[#9F1239]/25 text-rose-200 border-[#9F1239]/60'
      : 'bg-[#FFE4E6]/60 text-[#9F1239] border-[#9F1239]/30'
    : dark
    ? 'bg-[#B45309]/25 text-amber-200 border-[#B45309]/60'
    : 'bg-[#FEF3C7]/60 text-[#B45309] border-[#B45309]/30';

  const Icon = isSuccess ? CheckCircle2 : isDanger ? XCircle : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold border ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
};

export const FreshnessBadge: React.FC<{
  freshness?: FreshnessStatus;
  dark?: boolean;
}> = ({ freshness = 'BLOCKED', dark = false }) => {
  const map: Record<FreshnessStatus, string> = {
    FRESH: dark
      ? 'bg-[#0F766E]/25 text-teal-200 border-[#0F766E]/50'
      : 'bg-[#CCFBF1]/60 text-[#0F766E] border-[#0F766E]/30',
    AGING: dark
      ? 'bg-[#B45309]/25 text-amber-200 border-[#B45309]/50'
      : 'bg-[#FEF3C7]/60 text-[#B45309] border-[#B45309]/30',
    STALE: dark
      ? 'bg-orange-950/60 text-orange-200 border-orange-700/60'
      : 'bg-orange-50 text-orange-900 border-orange-300',
    BLOCKED: dark
      ? 'bg-[#9F1239]/25 text-rose-200 border-[#9F1239]/50'
      : 'bg-[#FFE4E6]/60 text-[#9F1239] border-[#9F1239]/30',
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium border ${map[freshness]}`}>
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
        ? 'bg-[#9F1239]/20 border-[#9F1239]/60 text-rose-200'
        : 'bg-[#FFE4E6]/60 border-[#9F1239]/30 text-[#9F1239]'
      : variant === 'success'
      ? dark
        ? 'bg-[#0F766E]/20 border-[#0F766E]/60 text-teal-200'
        : 'bg-[#CCFBF1]/60 border-[#0F766E]/30 text-[#0F766E]'
      : dark
      ? 'bg-[#B45309]/20 border-[#B45309]/60 text-amber-200'
      : 'bg-[#FEF3C7]/60 border-[#B45309]/30 text-[#B45309]';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111110]/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-editorial-hover ${
          dark ? 'bg-[#141413] border-[#262624] text-[#F6F5F0]' : 'bg-white border-[#DCE6E6] text-[#252725]'
        }`}
      >
        <h3 id="confirm-dialog-title" className="text-lg font-semibold">
          {title}
        </h3>
        <p className={`text-sm leading-relaxed ${dark ? 'text-stone-300' : 'text-[#57534E]'}`}>{description}</p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border min-h-[48px] ${
              dark
                ? 'border-[#262624] bg-[#1C1C1A] text-stone-200 hover:bg-stone-800'
                : 'border-[#DCE6E6] bg-[#F6F5F0] text-[#252725] hover:bg-[#DCE6E6]/50'
            }`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold min-h-[48px] ${
              tone === 'danger'
                ? 'bg-[#9F1239] hover:bg-rose-900 text-white'
                : 'bg-[#23332F] hover:bg-[#1a2623] text-[#F6F5F0]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
