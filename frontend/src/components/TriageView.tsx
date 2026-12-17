import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { Attempt, Facility, Language, Referral } from '../types/sojourn';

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Live 1s countdown & polling when referral is ATTEMPTING
  useEffect(() => {
    if (!activeReferral || activeReferral.status !== 'ATTEMPTING') return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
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

  const facilityName = (fid: string) => {
    const f = facilities.find((x) => x.facilityId === fid);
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

  const handleCancel = async () => {
    if (!activeReferral) return;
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
      <div className="max-w-2xl mx-auto space-y-6">
        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-sm">
            {error}
          </div>
        )}

        {/* Status Card */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-sm text-slate-400 font-mono">{activeReferral.referralId}</p>
              <h2 className="text-xl font-semibold text-slate-100 mt-0.5">
                {activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED'
                  ? t(lang, 'referralPass')
                  : activeReferral.status === 'EXHAUSTED'
                  ? t(lang, 'exhaustedTitle')
                  : t(lang, 'waitingOperator')}
              </h2>
            </div>
            <span
              className={`px-3 py-1.5 rounded-full text-sm font-semibold ${
                activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED'
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                  : activeReferral.status === 'EXHAUSTED' || activeReferral.status === 'CANCELLED'
                  ? 'bg-rose-950 text-rose-300 border border-rose-700'
                  : 'bg-amber-950 text-amber-300 border border-amber-700'
              }`}
            >
              {activeReferral.status}
            </span>
          </div>

          {/* Confirmed QR Pass */}
          {(activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED') &&
            activeReferral.confirmedFacilityId && (
              <div className="rounded-xl bg-slate-950 border border-emerald-800/70 p-5 flex flex-col sm:flex-row items-center gap-6">
                <div className="bg-white p-3 rounded-xl shrink-0" aria-label="Referral QR Code">
                  <QRCodeSVG
                    value={JSON.stringify({
                      referralId: activeReferral.referralId,
                      referralCode: activeReferral.referralCode,
                      facilityId: activeReferral.confirmedFacilityId,
                    })}
                    size={132}
                  />
                </div>
                <div className="space-y-2 text-center sm:text-left">
                  <p className="text-sm text-slate-400">{t(lang, 'referralCode')}</p>
                  <p className="text-3xl font-mono font-bold tracking-wider text-emerald-400">
                    {activeReferral.referralCode}
                  </p>
                  <p className="text-base font-medium text-slate-100">
                    {facilityName(activeReferral.confirmedFacilityId)}
                  </p>
                  <p className="text-sm text-slate-400">
                    {activeReferral.headcount} bed(s) · Max ₹{activeReferral.budgetCapInr}
                  </p>
                </div>
              </div>
            )}

          {activeReferral.status === 'EXHAUSTED' && (
            <div className="rounded-xl bg-rose-950/40 border border-rose-800 p-4 text-rose-200 text-base">
              {t(lang, 'exhaustedDesc')}
            </div>
          )}

          {pendingAttempt && (
            <div className="rounded-xl bg-amber-950/40 border border-amber-800/70 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <p className="text-base font-medium text-amber-200">
                    {facilityName(pendingAttempt.facilityId)}
                  </p>
                  <p className="text-sm text-amber-300/80">
                    Attempt #{pendingAttempt.sequence} · {remainingSec}s remaining
                  </p>
                </div>
              </div>
              <span className="text-2xl font-mono font-bold text-amber-400">{remainingSec}s</span>
            </div>
          )}

          {/* Cascade Timeline */}
          <div className="pt-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
              {t(lang, 'cascadeTimeline')}
            </h3>
            <ol className="space-y-2.5">
              {activeAttempts.map((att) => (
                <li
                  key={att.attemptId}
                  className="flex items-center justify-between rounded-xl bg-slate-950 border border-slate-800 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    {att.status === 'ACCEPTED' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : att.status === 'PENDING' ? (
                      <RefreshCw className="w-5 h-5 text-amber-400 animate-spin shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                    <div>
                      <p className="text-base font-medium text-slate-100">
                        #{att.sequence} {facilityName(att.facilityId)}
                      </p>
                      <p className="text-sm text-slate-400">
                        {att.status}
                        {att.rejectReason ? ` (${att.rejectReason})` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-500">{att.attemptId}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            {(activeReferral.status === 'ATTEMPTING' || activeReferral.status === 'CONFIRMED') && (
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="px-4 py-3 rounded-xl border border-rose-700 text-rose-300 hover:bg-rose-950/60 font-medium text-base min-h-[48px]"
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
              className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-base min-h-[48px]"
            >
              {t(lang, 'startNew')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Stepper Header */}
      <div className="flex items-center gap-2" aria-label="Triage progress">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`h-2 flex-1 rounded-full transition-colors ${
              s <= step ? 'bg-amber-500' : 'bg-slate-800'
            }`}
          />
        ))}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-sm">
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-slate-100">{t(lang, 'step1Title')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={toggleWomen}
              aria-pressed={hasWomenOrChildren}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                hasWomenOrChildren
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Users className="w-6 h-6 shrink-0 text-amber-400" />
              <span className="text-base font-medium">{t(lang, 'womenChildren')}</span>
            </button>

            <button
              type="button"
              onClick={toggleSoloMale}
              aria-pressed={soloMale}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                soloMale
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <User className="w-6 h-6 shrink-0 text-amber-400" />
              <span className="text-base font-medium">{t(lang, 'soloMale')}</span>
            </button>

            <button
              type="button"
              onClick={() => setElderlyPresent(!elderlyPresent)}
              aria-pressed={elderlyPresent}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                elderlyPresent
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <HeartHandshake className="w-6 h-6 shrink-0 text-amber-400" />
              <span className="text-base font-medium">{t(lang, 'elderly')}</span>
            </button>

            <button
              type="button"
              onClick={() => setWheelchairRequired(!wheelchairRequired)}
              aria-pressed={wheelchairRequired}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                wheelchairRequired
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Accessibility className="w-6 h-6 shrink-0 text-amber-400" />
              <span className="text-base font-medium">{t(lang, 'wheelchair')}</span>
            </button>
          </div>

          <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={volunteerAssisted}
              onChange={(e) => setVolunteerAssisted(e.target.checked)}
              className="w-5 h-5 accent-amber-500"
            />
            <span className="text-base text-slate-200">{t(lang, 'volunteerAssisted')}</span>
          </label>

          <button
            type="button"
            disabled={!canProceedStep1}
            onClick={() => setStep(2)}
            className="w-full py-3.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-base min-h-[52px]"
          >
            {t(lang, 'next')}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6">
          <h2 className="text-xl font-semibold text-slate-100">{t(lang, 'step2Title')}</h2>

          <div className="space-y-2">
            <p className="text-base text-slate-300">{t(lang, 'headcount')}</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="Decrease beds"
                onClick={() => setHeadcount((h) => Math.max(1, h - 1))}
                className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center hover:bg-slate-800"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="text-3xl font-mono font-bold w-12 text-center">{headcount}</span>
              <button
                type="button"
                aria-label="Increase beds"
                onClick={() => setHeadcount((h) => Math.min(8, h + 1))}
                className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center hover:bg-slate-800"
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
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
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
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
            >
              <span className="text-base font-medium">{t(lang, 'subsidised')}</span>
            </button>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-5 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium min-h-[52px]"
            >
              {t(lang, 'back')}
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="flex-1 py-3.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-base min-h-[52px]"
            >
              {t(lang, 'next')}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-slate-100">{t(lang, 'step3Title')}</h2>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2 text-base">
            <p>
              <span className="text-slate-400">{t(lang, 'headcount')}: </span>
              <strong className="text-slate-100">{headcount}</strong>
            </p>
            <p>
              <span className="text-slate-400">Budget: </span>
              <strong className="text-slate-100">
                {budgetCapInr === 0 ? t(lang, 'freeOnly') : t(lang, 'subsidised')}
              </strong>
            </p>
            <p className="text-sm text-slate-400">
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

          <div className="rounded-xl bg-amber-950/40 border border-amber-800/70 p-4 flex items-start gap-3 text-sm text-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <span>{t(lang, 'disclaimer')}</span>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center gap-2 text-sm text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{t(lang, 'privacyNote')}</span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-5 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium min-h-[52px]"
            >
              {t(lang, 'back')}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleSubmit}
              className="flex-1 py-3.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-base min-h-[52px]"
            >
              {loading ? t(lang, 'submitting') : t(lang, 'submitReferral')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
