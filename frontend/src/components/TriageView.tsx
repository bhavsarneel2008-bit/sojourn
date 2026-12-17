import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Accessibility,
  AlertTriangle,
  Clock,
  HeartHandshake,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { Attempt, Facility, Language, Referral } from '../types/sojourn';
import { AlertBanner, ConfirmDialog, FreshnessBadge, StatusBadge } from './ui/Primitives';

interface Props {
  lang: Language;
  facilities: Facility[];
  activeReferral: Referral | null;
  activeAttempts: Attempt[];
  onReferralUpdate: (ref: Referral | null, attempts: Attempt[]) => void;
}

export const TriageView: React.FC<Props> = ({
  lang,
  facilities,
  activeReferral,
  activeAttempts,
  onReferralUpdate,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [hasWomenOrChildren, setHasWomenOrChildren] = useState(true);
  const [soloMale, setSoloMale] = useState(false);
  const [elderlyPresent, setElderlyPresent] = useState(false);
  const [wheelchairRequired, setWheelchairRequired] = useState(false);
  const [volunteerAssisted, setVolunteerAssisted] = useState(false);
  const [headcount, setHeadcount] = useState(2);
  const [budgetCapInr, setBudgetCapInr] = useState(0);
  const [lookupId, setLookupId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!activeReferral || activeReferral.status !== 'ATTEMPTING') return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    const poller = setInterval(async () => {
      try {
        const res = await api.tickReferral(activeReferral.referralId);
        onReferralUpdate(res.referral, res.attempts);
      } catch {
        // Ignore transient poll errors
      }
    }, 1500);
    return () => {
      clearInterval(timer);
      clearInterval(poller);
    };
  }, [activeReferral?.referralId, activeReferral?.status, onReferralUpdate]);

  const getFacility = (fid: string) => facilities.find((x) => x.facilityId === fid);
  const facilityName = (fid: string) => {
    const f = getFacility(fid);
    if (!f) return fid;
    return lang === 'hi' ? f.nameHi : f.nameEn;
  };

  const toggleWomen = () => {
    const next = !hasWomenOrChildren;
    setHasWomenOrChildren(next);
    if (next) setSoloMale(false);
  };

  const toggleSoloMale = () => {
    const next = !soloMale;
    setSoloMale(next);
    if (next) setHasWomenOrChildren(false);
  };

  const canProceedStep1 = hasWomenOrChildren || soloMale || elderlyPresent || wheelchairRequired;

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.createReferral({
        hasWomenOrChildren,
        soloMale,
        elderlyPresent,
        wheelchairRequired,
        headcount,
        budgetCapInr,
        volunteerAssisted,
        language: lang,
        clientRequestId: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      });
      onReferralUpdate(res.referral, res.attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = lookupId.trim();
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getReferral(id);
      onReferralUpdate(res.referral, res.attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Referral not found');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!activeReferral) return;
    setConfirmCancelOpen(false);
    setLoading(true);
    setError(null);
    try {
      const res = await api.cancelReferral(activeReferral.referralId);
      onReferralUpdate(res.referral, activeAttempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setLoading(false);
    }
  };

  if (activeReferral) {
    const pendingAttempt = activeAttempts.find((a) => a.status === 'PENDING');
    const remainingSec = pendingAttempt
      ? Math.max(0, Math.ceil((pendingAttempt.expiresAtEpochMs - nowMs) / 1000))
      : 0;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        {error && <AlertBanner variant="error" message={error} />}

        <div className="rounded-2xl bg-white border border-[#E6E1D6] p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-sm font-mono text-[#5E6773]">{activeReferral.referralId}</p>
              <h2 className="text-2xl font-semibold text-[#161B22] mt-1">
                {activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED'
                  ? t(lang, 'referralPass')
                  : activeReferral.status === 'EXHAUSTED'
                  ? t(lang, 'exhaustedTitle')
                  : t(lang, 'waitingOperator')}
              </h2>
            </div>
            <div aria-live="polite">
              <StatusBadge status={activeReferral.status} />
            </div>
          </div>

          {/* Confirmed QR Pass */}
          {(activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED') &&
            activeReferral.confirmedFacilityId && (
              <div className="rounded-2xl bg-teal-50/70 border border-teal-300 p-6 flex flex-col sm:flex-row items-center gap-6">
                <div className="bg-white p-3.5 rounded-xl border border-teal-200 shrink-0" aria-label="Referral QR Code">
                  <QRCodeSVG
                    value={JSON.stringify({
                      referralId: activeReferral.referralId,
                      referralCode: activeReferral.referralCode,
                      facilityId: activeReferral.confirmedFacilityId,
                    })}
                    size={136}
                  />
                </div>
                <div className="space-y-2 text-center sm:text-left">
                  <p className="text-sm font-medium text-teal-900">{t(lang, 'referralCode')}</p>
                  <p className="text-3xl font-mono font-bold tracking-wider text-teal-800 tabular-nums">
                    {activeReferral.referralCode}
                  </p>
                  <p className="text-base font-semibold text-[#161B22]">
                    {facilityName(activeReferral.confirmedFacilityId)}
                  </p>
                  <p className="text-sm text-[#4A525E]">
                    {activeReferral.headcount} bed(s) · Max ₹{activeReferral.budgetCapInr}
                  </p>
                  <p className="text-sm text-teal-900 pt-1">{t(lang, 'nextStepConfirmed')}</p>
                </div>
              </div>
            )}

          {activeReferral.status === 'EXHAUSTED' && (
            <AlertBanner variant="error" message={t(lang, 'exhaustedDesc')} />
          )}

          {pendingAttempt && (
            <div
              className="rounded-2xl bg-amber-50 border border-amber-300 p-5 flex items-center justify-between gap-4"
              aria-live="polite"
            >
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-base font-semibold text-[#161B22]">
                    {facilityName(pendingAttempt.facilityId)}
                  </p>
                  <p className="text-sm text-amber-900">
                    Attempt #{pendingAttempt.sequence} · Awaiting operator confirmation ({remainingSec}s remaining)
                  </p>
                </div>
              </div>
              <span className="text-3xl font-mono font-bold text-amber-900 tabular-nums">{remainingSec}s</span>
            </div>
          )}

          {/* Facility Matching & Provenance Timeline */}
          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#5E6773]">
              {t(lang, 'cascadeTimeline')}
            </h3>
            <ol className="space-y-3">
              {activeAttempts.map((att) => {
                const fac = getFacility(att.facilityId);
                return (
                  <li
                    key={att.attemptId}
                    className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <p className="text-base font-semibold text-[#161B22]">
                          #{att.sequence} {facilityName(att.facilityId)}
                        </p>
                        {fac && (
                          <p className="text-sm text-[#4A525E] flex items-center gap-1.5 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'hi' ? fac.addressHi : fac.addressEn}</span>
                          </p>
                        )}
                      </div>
                      <StatusBadge status={att.status} />
                    </div>

                    {fac && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#4A525E]">
                        <FreshnessBadge freshness={fac.freshnessStatus} />
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E6E1D6] font-mono">
                          {fac.operationalMode}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E6E1D6]">
                          {fac.rules.maxChargeInr === 0 ? 'Free (₹0)' : `Up to ₹${fac.rules.maxChargeInr}`}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E6E1D6]">
                          Source: {fac.sourceDate}
                        </span>
                        {att.rejectReason && (
                          <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono">
                            Reason: {att.rejectReason}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            {(activeReferral.status === 'ATTEMPTING' || activeReferral.status === 'CONFIRMED') && (
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(true)}
                disabled={loading}
                className="px-5 py-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 font-medium text-base min-h-[48px]"
              >
                {t(lang, 'cancelReferral')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onReferralUpdate(null, []);
                setStep(1);
              }}
              className="px-5 py-3 rounded-xl bg-[#161B22] hover:bg-slate-800 text-[#FAF8F4] font-medium text-base min-h-[48px]"
            >
              {t(lang, 'startNew')}
            </button>
          </div>
        </div>

        <ConfirmDialog
          open={confirmCancelOpen}
          title="Cancel this referral request?"
          description="If a bed was confirmed, cancelling will release the reserved capacity back to the facility."
          confirmLabel="Yes, cancel referral"
          cancelLabel="Keep referral"
          tone="danger"
          onConfirm={handleCancel}
          onCancel={() => setConfirmCancelOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl sm:text-3xl font-semibold text-[#161B22]">{t(lang, 'triageHeroTitle')}</h2>
        <p className="text-base text-[#4A525E]">{t(lang, 'triageHeroSub')}</p>
      </div>

      {/* Aadhaar Reassurance */}
      <div className="rounded-xl bg-teal-50/80 border border-teal-200 p-4 flex items-start gap-3 text-sm text-teal-950">
        <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{t(lang, 'aadhaarNote')}</span>
      </div>

      {/* Stepper Header */}
      <div className="flex items-center gap-2" aria-label="Triage progress">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`h-2 flex-1 rounded-full transition-colors ${
              s <= step ? 'bg-amber-600' : 'bg-[#E6E1D6]'
            }`}
          />
        ))}
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      {step === 1 && (
        <div className="rounded-2xl bg-white border border-[#E6E1D6] p-6 sm:p-8 space-y-5 shadow-sm">
          <h3 className="text-xl font-semibold text-[#161B22]">{t(lang, 'step1Title')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={toggleWomen}
              aria-pressed={hasWomenOrChildren}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[68px] transition-colors ${
                hasWomenOrChildren
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E] hover:border-slate-400'
              }`}
            >
              <Users className="w-6 h-6 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="text-base font-medium">{t(lang, 'womenChildren')}</span>
            </button>

            <button
              type="button"
              onClick={toggleSoloMale}
              aria-pressed={soloMale}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[68px] transition-colors ${
                soloMale
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E] hover:border-slate-400'
              }`}
            >
              <User className="w-6 h-6 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="text-base font-medium">{t(lang, 'soloMale')}</span>
            </button>

            <button
              type="button"
              onClick={() => setElderlyPresent(!elderlyPresent)}
              aria-pressed={elderlyPresent}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[68px] transition-colors ${
                elderlyPresent
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E] hover:border-slate-400'
              }`}
            >
              <HeartHandshake className="w-6 h-6 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="text-base font-medium">{t(lang, 'elderly')}</span>
            </button>

            <button
              type="button"
              onClick={() => setWheelchairRequired(!wheelchairRequired)}
              aria-pressed={wheelchairRequired}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[68px] transition-colors ${
                wheelchairRequired
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E] hover:border-slate-400'
              }`}
            >
              <Accessibility className="w-6 h-6 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="text-base font-medium">{t(lang, 'wheelchair')}</span>
            </button>
          </div>

          <label className="flex items-center gap-3 p-4 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] cursor-pointer min-h-[52px]">
            <input
              type="checkbox"
              checked={volunteerAssisted}
              onChange={(e) => setVolunteerAssisted(e.target.checked)}
              className="w-5 h-5 accent-amber-700"
            />
            <span className="text-base text-[#161B22]">{t(lang, 'volunteerAssisted')}</span>
          </label>

          <button
            type="button"
            disabled={!canProceedStep1}
            onClick={() => setStep(2)}
            className="w-full py-3.5 px-6 rounded-xl bg-[#161B22] hover:bg-slate-800 disabled:opacity-40 text-[#FAF8F4] font-semibold text-base min-h-[52px]"
          >
            {t(lang, 'next')}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="rounded-2xl bg-white border border-[#E6E1D6] p-6 sm:p-8 space-y-6 shadow-sm">
          <h3 className="text-xl font-semibold text-[#161B22]">{t(lang, 'step2Title')}</h3>

          <div className="space-y-3">
            <p className="text-base font-medium text-[#161B22]">{t(lang, 'headcount')}</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="Decrease beds"
                onClick={() => setHeadcount((h) => Math.max(1, h - 1))}
                className="w-12 h-12 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] flex items-center justify-center hover:bg-[#F3EFE6] text-[#161B22]"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="text-3xl font-mono font-bold w-12 text-center tabular-nums text-[#161B22]">
                {headcount}
              </span>
              <button
                type="button"
                aria-label="Increase beds"
                onClick={() => setHeadcount((h) => Math.min(8, h + 1))}
                className="w-12 h-12 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] flex items-center justify-center hover:bg-[#F3EFE6] text-[#161B22]"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setBudgetCapInr(0)}
              aria-pressed={budgetCapInr === 0}
              className={`p-4 rounded-xl border text-left min-h-[60px] ${
                budgetCapInr === 0
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E]'
              }`}
            >
              <span className="text-base font-medium">{t(lang, 'freeOnly')}</span>
            </button>
            <button
              type="button"
              onClick={() => setBudgetCapInr(150)}
              aria-pressed={budgetCapInr === 150}
              className={`p-4 rounded-xl border text-left min-h-[60px] ${
                budgetCapInr === 150
                  ? 'bg-amber-50 border-amber-600 text-[#161B22]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] text-[#4A525E]'
              }`}
            >
              <span className="text-base font-medium">{t(lang, 'subsidised')}</span>
            </button>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-5 py-3.5 rounded-xl bg-[#F3EFE6] hover:bg-[#E6E1D6] text-[#161B22] font-medium min-h-[52px]"
            >
              {t(lang, 'back')}
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="flex-1 py-3.5 px-6 rounded-xl bg-[#161B22] hover:bg-slate-800 text-[#FAF8F4] font-semibold text-base min-h-[52px]"
            >
              {t(lang, 'next')}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="rounded-2xl bg-white border border-[#E6E1D6] p-6 sm:p-8 space-y-5 shadow-sm">
          <h3 className="text-xl font-semibold text-[#161B22]">{t(lang, 'step3Title')}</h3>

          <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 space-y-2 text-base">
            <p>
              <span className="text-[#4A525E]">{t(lang, 'headcount')}: </span>
              <strong className="text-[#161B22]">{headcount}</strong>
            </p>
            <p>
              <span className="text-[#4A525E]">Budget: </span>
              <strong className="text-[#161B22]">
                {budgetCapInr === 0 ? t(lang, 'freeOnly') : t(lang, 'subsidised')}
              </strong>
            </p>
            <p className="text-sm text-[#4A525E]">
              {[
                hasWomenOrChildren && t(lang, 'womenChildren'),
                soloMale && t(lang, 'soloMale'),
                elderlyPresent && t(lang, 'elderly'),
                wheelchairRequired && t(lang, 'wheelchair'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-sm text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t(lang, 'disclaimer')}</span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-5 py-3.5 rounded-xl bg-[#F3EFE6] hover:bg-[#E6E1D6] text-[#161B22] font-medium min-h-[52px]"
            >
              {t(lang, 'back')}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleSubmit}
              className="flex-1 py-3.5 px-6 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white font-semibold text-base min-h-[52px]"
            >
              {loading ? t(lang, 'submitting') : t(lang, 'submitReferral')}
            </button>
          </div>
        </div>
      )}

      {/* Existing Referral Lookup */}
      <form
        onSubmit={handleLookup}
        className="rounded-2xl bg-white border border-[#E6E1D6] p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="lookup-ref-id" className="text-sm font-medium text-[#4A525E] block">
            {t(lang, 'lookupLabel')}
          </label>
          <input
            id="lookup-ref-id"
            type="text"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder={t(lang, 'lookupPlaceholder')}
            className="w-full bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#161B22]"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !lookupId.trim()}
          className="px-4 py-2.5 rounded-xl bg-[#F3EFE6] hover:bg-[#E6E1D6] disabled:opacity-50 text-[#161B22] font-medium text-sm inline-flex items-center justify-center gap-2 min-h-[44px]"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{t(lang, 'lookupButton')}</span>
        </button>
      </form>
    </div>
  );
};
