import React, { useEffect, useState } from 'react';
import { CheckCircle2, PauseCircle, PlayCircle, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { Attempt, Facility, Language, Referral, RejectReason } from '../types/sojourn';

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
  const [nowMs, setNowMs] = useState(Date.now());

  const loadAttempts = async () => {
    try {
      const res = await api.listFacilityAttempts(op.facilityId);
      setAttempts(res.attempts);
    } catch {
      // ignore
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

  const handleAccept = async (att: Attempt) => {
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

  const handleTogglePause = async () => {
    if (!facility) return;
    setBusy(true);
    setError(null);
    try {
      await api.pauseIntake(facility.facilityId, op.operatorId, facility.acceptingRequests);
      await onRefreshFacilities();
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
      setStatusMsg(`Referral ${res.referral.referralCode} -> ${res.referral.status}`);
      onReferralUpdate(res.referral, attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arrival action failed');
    } finally {
      setBusy(false);
    }
  };

  const pendingAttempts = attempts.filter((a) => a.status === 'PENDING');

  return (
    <div className="space-y-6">
      {/* Operator Identity & Facility Status */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <label htmlFor="op-select" className="text-sm font-medium text-slate-400 block">
            {t(lang, 'operatorSelect')}
          </label>
          <select
            id="op-select"
            value={selectedIdx}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
            className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-base text-slate-100"
          >
            {OPERATOR_OPTIONS.map((o, idx) => (
              <option key={o.operatorId} value={idx}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {facility && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm">
              Freshness: <strong className="text-amber-400">{facility.freshnessStatus}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm">
              Verified Beds: <strong className="text-emerald-400">{facility.verifiedAvailableBeds}</strong>
            </span>
            <button
              type="button"
              onClick={handleTogglePause}
              disabled={busy}
              className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${
                facility.acceptingRequests
                  ? 'bg-rose-950/70 border border-rose-700 text-rose-200 hover:bg-rose-900/60'
                  : 'bg-emerald-950/70 border border-emerald-700 text-emerald-200 hover:bg-emerald-900/60'
              }`}
            >
              {facility.acceptingRequests ? (
                <>
                  <PauseCircle className="w-4 h-4" />
                  {t(lang, 'pauseIntake')}
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4" />
                  {t(lang, 'resumeIntake')}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-sm flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {statusMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700 text-emerald-200 text-sm">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Incoming Pending Requests */}
        <div className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-100">{t(lang, 'incomingRequests')}</h2>
            <button
              type="button"
              onClick={loadAttempts}
              className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:bg-slate-800"
              aria-label="Refresh attempts"
            >
              <RefreshCw className="w-4 h-4 text-slate-300" />
            </button>
          </div>

          {pendingAttempts.length === 0 ? (
            <p className="text-slate-400 text-base py-6 text-center">{t(lang, 'noPending')}</p>
          ) : (
            <div className="space-y-4">
              {pendingAttempts.map((att) => {
                const sec = Math.max(0, Math.ceil((att.expiresAtEpochMs - nowMs) / 1000));
                return (
                  <div
                    key={att.attemptId}
                    className="rounded-xl bg-slate-950 border border-amber-800/60 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-mono text-slate-400">{att.referralId}</p>
                        <p className="text-lg font-semibold text-slate-100">
                          {att.headcount} bed(s) · Max ₹{att.budgetCapInr}
                        </p>
                        <p className="text-sm text-slate-400">
                          {[
                            att.hasWomenOrChildren && 'Women/Children',
                            att.soloMale && 'Solo Male',
                            att.elderlyPresent && 'Elderly',
                            att.wheelchairRequired && 'Wheelchair',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <span className="text-2xl font-mono font-bold text-amber-400">{sec}s</span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAccept(att)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {t(lang, 'accept')}
                      </button>
                      {(['FULL', 'ELIGIBILITY_MISMATCH', 'MAINTENANCE'] as RejectReason[]).map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          disabled={busy}
                          onClick={() => handleReject(att, reason)}
                          className="px-3 py-2.5 rounded-xl bg-rose-950/70 border border-rose-800 hover:bg-rose-900/70 text-rose-200 text-sm font-medium flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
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
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">{t(lang, 'verifyCapacity')}</h3>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={0}
                max={2000}
                value={bedsInput}
                onChange={(e) => setBedsInput(Number(e.target.value))}
                aria-label="Available beds count"
                className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyCapacity}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                {t(lang, 'verifyCapacity')}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">{t(lang, 'confirmArrival')}</h3>
            <input
              type="text"
              placeholder="Referral ID (e.g. ref-...)"
              value={arrivalRefId}
              onChange={(e) => setArrivalRefId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono"
            />
            <input
              type="text"
              placeholder="Referral Code (e.g. SJN-XXXXX)"
              value={arrivalCode}
              onChange={(e) => setArrivalCode(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono uppercase"
            />
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={docsVerified}
                onChange={(e) => setDocsVerified(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>{t(lang, 'docsVerified')}</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || !arrivalRefId || !arrivalCode}
                onClick={() => handleArrival(false)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-sm"
              >
                {t(lang, 'confirmArrival')}
              </button>
              <button
                type="button"
                disabled={busy || !arrivalRefId}
                onClick={() => handleArrival(true)}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-sm"
              >
                {t(lang, 'markNoShow')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
