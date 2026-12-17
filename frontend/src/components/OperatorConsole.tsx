import React, { useEffect, useState } from 'react';
import { CheckCircle2, PauseCircle, PlayCircle, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { Attempt, Facility, Language, Referral, RejectReason } from '../types/sojourn';
import { AlertBanner, ConfirmDialog, FreshnessBadge } from './ui/Primitives';

const OPERATOR_OPTIONS = [
  { operatorId: 'op-dusib-584', facilityId: 'dusib-584', label: 'DUSIB NS-584 (Gate 2) [Simulated]' },
  { operatorId: 'op-dusib-792', facilityId: 'dusib-792', label: 'DUSIB NS-792 (Gate 9) [Simulated]' },
  { operatorId: 'op-dusib-773', facilityId: 'dusib-773', label: 'DUSIB NS-773 (Gate 3) [Simulated]' },
  { operatorId: 'op-dusib-536', facilityId: 'dusib-536', label: 'DUSIB NS-536 (Site-1) [Simulated]' },
  { operatorId: 'op-sai-sadan', facilityId: 'aiims-sai-sadan', label: 'Shri Sai Sadan (AIIMS) [Simulated]' },
  { operatorId: 'op-rajgariya', facilityId: 'aiims-rajgariya', label: 'Rajgarhia Sadan (AIIMS) [Simulated]' },
  { operatorId: 'op-power-grid', facilityId: 'aiims-power-grid', label: 'Power Grid Sadan (AIIMS) [Simulated]' },
];

interface Props {
  lang: Language;
  facilities: Facility[];
  onRefreshFacilities: () => Promise<void>;
  onReferralUpdate: (ref: Referral | null, attempts: Attempt[]) => void;
}

export const OperatorConsole: React.FC<Props> = ({
  lang,
  facilities,
  onRefreshFacilities,
  onReferralUpdate,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const op = OPERATOR_OPTIONS[selectedIdx];
  const facility = facilities.find((f) => f.facilityId === op.facilityId);

  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [bedsInput, setBedsInput] = useState<number>(facility?.verifiedAvailableBeds ?? 0);
  const [arrivalRefId, setArrivalRefId] = useState('');
  const [arrivalCode, setArrivalCode] = useState('');
  const [docsVerified, setDocsVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { type: 'accept'; attempt: Attempt }
    | { type: 'pause' }
    | { type: 'noshow' }
    | null
  >(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadAttempts = async () => {
    try {
      const res = await api.listFacilityAttempts(op.facilityId);
      setAttempts(res.attempts);
    } catch {
      // ignore transient poll failure
    }
  };

  useEffect(() => {
    if (facility) setBedsInput(facility.verifiedAvailableBeds);
  }, [op.facilityId, facility?.verifiedAvailableBeds]);

  useEffect(() => {
    loadAttempts();
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    const poller = setInterval(loadAttempts, 1500);
    return () => {
      clearInterval(timer);
      clearInterval(poller);
    };
  }, [op.facilityId]);

  const executeAccept = async (att: Attempt) => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.acceptAttempt(att.attemptId, op.operatorId);
      setStatusMsg(`Confirmed ${res.referral.referralCode} (${att.headcount} beds reserved).`);
      setArrivalRefId(res.referral.referralId);
      setArrivalCode(res.referral.referralCode);
      onReferralUpdate(res.referral, [res.attempt]);
      await Promise.all([loadAttempts(), onRefreshFacilities()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Accept failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (att: Attempt, reason: RejectReason) => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.rejectAttempt(att.attemptId, op.operatorId, reason);
      setStatusMsg(`Rejected (${reason}); referral status: ${res.referral.status}`);
      onReferralUpdate(res.referral, res.attempts);
      await loadAttempts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reject failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCapacity = async () => {
    if (!facility) return;
    setBusy(true);
    setError(null);
    try {
      await api.verifyCapacity(facility.facilityId, op.operatorId, bedsInput, facility.acceptingRequests);
      await onRefreshFacilities();
      setStatusMsg(`Capacity verified: ${bedsInput} available beds.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verify failed');
    } finally {
      setBusy(false);
    }
  };

  const executeTogglePause = async () => {
    if (!facility) return;
    setBusy(true);
    setError(null);
    try {
      await api.pauseIntake(facility.facilityId, op.operatorId, facility.acceptingRequests);
      await onRefreshFacilities();
      setStatusMsg(facility.acceptingRequests ? 'Facility intake paused.' : 'Facility intake resumed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Toggle intake failed');
    } finally {
      setBusy(false);
    }
  };

  const handleArrival = async (noShow: boolean) => {
    if (!arrivalRefId) return;
    setBusy(true);
    setError(null);
    try {
      const res = noShow
        ? await api.markNoShow(arrivalRefId, op.operatorId)
        : await api.confirmArrival(arrivalRefId, op.operatorId, arrivalCode, docsVerified);
      setStatusMsg(`Referral ${res.referral.referralCode || res.referral.referralId} -> ${res.referral.status}`);
      onReferralUpdate(res.referral, attempts);
      await onRefreshFacilities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arrival action failed');
    } finally {
      setBusy(false);
    }
  };

  const pendingAttempts = attempts.filter((a) => a.status === 'PENDING');
  const acceptedCount = attempts.filter((a) => a.status === 'ACCEPTED').length;

  return (
    <div className="space-y-6">
      {/* Command Desk Header & Top KPI Strip */}
      <div className="rounded-2xl bg-[#141413] border border-[#262624] text-[#F7F5F0] p-6 space-y-5 shadow-editorial">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <label htmlFor="op-select" className="text-xs font-mono uppercase tracking-wider text-stone-400 block">
              {t(lang, 'operatorSelect')}
            </label>
            <select
              id="op-select"
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              className="bg-[#1C1C1A] border border-[#262624] rounded-xl px-4 py-2.5 text-sm font-medium text-[#F7F5F0] min-h-[44px]"
            >
              {OPERATOR_OPTIONS.map((o, idx) => (
                <option key={o.operatorId} value={idx}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {facility && (
            <button
              type="button"
              onClick={() => setPendingConfirm({ type: 'pause' })}
              disabled={busy}
              className={`px-4 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2 min-h-[44px] border ${
                facility.acceptingRequests
                  ? 'bg-[#9F1239]/25 border-[#9F1239]/60 text-rose-200 hover:bg-[#9F1239]/40'
                  : 'bg-[#0F766E]/25 border-[#0F766E]/60 text-teal-200 hover:bg-[#0F766E]/40'
              }`}
            >
              {facility.acceptingRequests ? (
                <>
                  <PauseCircle className="w-4 h-4" aria-hidden="true" />
                  {t(lang, 'pauseIntake')}
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4" aria-hidden="true" />
                  {t(lang, 'resumeIntake')}
                </>
              )}
            </button>
          )}
        </div>

        {facility && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#262624]">
            <div className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5">
              <p className="text-xs font-mono text-stone-400">Verified Beds (Sim)</p>
              <p className="text-2xl font-mono font-bold text-teal-300 tabular-nums mt-0.5">
                {facility.verifiedAvailableBeds}
              </p>
            </div>
            <div className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5">
              <p className="text-xs font-mono text-stone-400">Published Historical</p>
              <p className="text-2xl font-mono font-bold text-stone-200 tabular-nums mt-0.5">
                {facility.publishedCapacity}
              </p>
            </div>
            <div className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5">
              <p className="text-xs font-mono text-stone-400">Pending / Accepted</p>
              <p className="text-2xl font-mono font-bold text-amber-300 tabular-nums mt-0.5">
                {pendingAttempts.length} / {acceptedCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5 flex flex-col justify-between">
              <p className="text-xs font-mono text-stone-400">Freshness Gate</p>
              <div className="mt-1">
                <FreshnessBadge freshness={facility.freshnessStatus} dark />
              </div>
            </div>
          </div>
        )}
      </div>

      {error && <AlertBanner variant="error" message={error} />}
      {statusMsg && <AlertBanner variant="success" message={statusMsg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Incoming Timed Requests */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-4 shadow-editorial">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#111110]">{t(lang, 'incomingRequests')}</h2>
            <button
              type="button"
              onClick={loadAttempts}
              className="p-2.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] hover:bg-[#EFECE6] min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Refresh attempts"
            >
              <RefreshCw className="w-4 h-4 text-[#111110]" />
            </button>
          </div>

          {pendingAttempts.length === 0 ? (
            <div className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-8 text-center space-y-1">
              <p className="text-[#111110] text-base font-medium">{t(lang, 'noPending')}</p>
              <p className="text-sm text-[#57534E]">
                New Cedar-eligible referrals dispatched to this facility will appear here with a live expiry countdown.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingAttempts.map((att) => {
                const sec = Math.max(0, Math.ceil((att.expiresAtEpochMs - nowMs) / 1000));
                const totalWindowMs = Math.max(1000, att.expiresAtEpochMs - new Date(att.createdAt).getTime());
                const pct = Math.max(0, Math.min(100, Math.round(((att.expiresAtEpochMs - nowMs) / totalWindowMs) * 100)));

                return (
                  <div
                    key={att.attemptId}
                    className="rounded-2xl bg-[#F7F5F0] border border-[#B45309]/40 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-mono text-[#57534E]">{att.referralId}</p>
                        <p className="text-lg font-semibold text-[#111110] font-mono tabular-nums">
                          {att.headcount} bed(s) · Max ₹{att.budgetCapInr}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {[
                            att.hasWomenOrChildren && 'Women/Children',
                            att.soloMale && 'Solo Male',
                            att.elderlyPresent && 'Elderly',
                            att.wheelchairRequired && 'Wheelchair',
                          ]
                            .filter(Boolean)
                            .map((tag) => (
                              <span
                                key={String(tag)}
                                className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-xs text-[#57534E]"
                              >
                                {tag}
                              </span>
                            ))}
                        </div>
                      </div>
                      <span className="text-3xl font-mono font-bold text-[#B45309] tabular-nums">{sec}s</span>
                    </div>

                    {/* Shrinking countdown bar */}
                    <div className="h-1.5 w-full rounded-full bg-[#E5E0D8] overflow-hidden" aria-hidden="true">
                      <div
                        className="h-full bg-[#B45309] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingConfirm({ type: 'accept', attempt: att })}
                        className="px-4 py-2.5 rounded-full bg-[#0F766E] hover:bg-teal-800 text-white font-semibold text-sm flex items-center gap-2 min-h-[44px]"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        {t(lang, 'accept')}
                      </button>
                      {(['FULL', 'ELIGIBILITY_MISMATCH', 'MAINTENANCE'] as RejectReason[]).map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          disabled={busy}
                          onClick={() => handleReject(att, reason)}
                          className="px-3.5 py-2.5 rounded-full bg-white border border-[#9F1239]/35 hover:bg-[#FFE4E6]/60 text-[#9F1239] text-xs font-mono font-semibold flex items-center gap-1.5 min-h-[44px]"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          {reason}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Capacity Verification + Arrival Check-In */}
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-4 shadow-editorial">
            <h3 className="text-base font-semibold text-[#111110]">{t(lang, 'verifyCapacity')}</h3>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={0}
                max={2000}
                value={bedsInput}
                onChange={(e) => setBedsInput(Number(e.target.value))}
                aria-label="Available beds count"
                className="w-24 bg-[#F7F5F0] border border-[#E5E0D8] rounded-xl px-3 py-2.5 text-base font-mono text-[#111110] tabular-nums min-h-[44px]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyCapacity}
                className="flex-1 py-2.5 px-4 rounded-full bg-[#111110] hover:bg-stone-800 text-[#F7F5F0] font-semibold text-sm min-h-[44px]"
              >
                {t(lang, 'verifyCapacity')}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-4 shadow-editorial">
            <h3 className="text-base font-semibold text-[#111110]">{t(lang, 'confirmArrival')}</h3>
            <input
              type="text"
              placeholder="Referral ID (e.g. ref-...)"
              value={arrivalRefId}
              onChange={(e) => setArrivalRefId(e.target.value)}
              className="w-full bg-[#F7F5F0] border border-[#E5E0D8] rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#111110] min-h-[44px]"
            />
            <input
              type="text"
              placeholder="Referral Code (e.g. SJN-XXXXX)"
              value={arrivalCode}
              onChange={(e) => setArrivalCode(e.target.value)}
              className="w-full bg-[#F7F5F0] border border-[#E5E0D8] rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-[#111110] min-h-[44px]"
            />
            <label className="flex items-center gap-2.5 text-sm text-[#57534E] cursor-pointer">
              <input
                type="checkbox"
                checked={docsVerified}
                onChange={(e) => setDocsVerified(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t(lang, 'docsVerified')}</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || !arrivalRefId || !arrivalCode}
                onClick={() => handleArrival(false)}
                className="flex-1 py-2.5 px-3 rounded-full bg-[#0F766E] hover:bg-teal-800 disabled:opacity-40 text-white font-semibold text-sm min-h-[44px]"
              >
                {t(lang, 'confirmArrival')}
              </button>
              <button
                type="button"
                disabled={busy || !arrivalRefId}
                onClick={() => setPendingConfirm({ type: 'noshow' })}
                className="py-2.5 px-4 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] hover:bg-[#EFECE6] disabled:opacity-40 text-[#111110] text-sm min-h-[44px]"
              >
                {t(lang, 'markNoShow')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.type === 'accept'
            ? `Reserve ${pendingConfirm.attempt.headcount} bed(s)?`
            : pendingConfirm?.type === 'pause'
            ? facility?.acceptingRequests
              ? 'Pause facility intake?'
              : 'Resume facility intake?'
            : 'Mark referral as No-Show?'
        }
        description={
          pendingConfirm?.type === 'accept'
            ? 'This atomically decrements verified available beds and issues a confirmed QR referral pass.'
            : pendingConfirm?.type === 'pause'
            ? 'Changing intake status immediately updates Cedar admission eligibility for incoming referrals.'
            : 'Marking No-Show releases the reserved beds back to the facility.'
        }
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        tone={pendingConfirm?.type === 'noshow' ? 'danger' : 'primary'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (!action) return;
          if (action.type === 'accept') executeAccept(action.attempt);
          else if (action.type === 'pause') executeTogglePause();
          else handleArrival(true);
        }}
      />
    </div>
  );
};
