import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  Accessibility,
  AlertTriangle,
  Clock,
  Footprints,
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
import { AlertBanner, ConfirmDialog, FreshnessBadge, SOJOURN_EASE, StatusBadge } from './ui/Primitives';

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
    const isConfirmedPass =
      (activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED') &&
      Boolean(activeReferral.confirmedFacilityId);

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: SOJOURN_EASE }}
        className="max-w-4xl mx-auto space-y-6"
      >
        {error && <AlertBanner variant="error" message={error} />}

        <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-editorial">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-mono text-[#57534E]">{activeReferral.referralId}</p>
              <h2 className="font-serif text-3xl font-normal tracking-[-0.02em] text-[#252725] mt-1">
                {isConfirmedPass
                  ? t(lang, 'referralPass')
                  : activeReferral.status === 'EXHAUSTED'
                  ? t(lang, 'exhaustedTitle')
                  : activeReferral.status === 'CANCELLED'
                  ? t(lang, 'cancelledTitle')
                  : activeReferral.status === 'NO_SHOW'
                  ? t(lang, 'noShowTitle')
                  : t(lang, 'waitingOperator')}
              </h2>
            </div>
            <div aria-live="polite">
              <StatusBadge status={activeReferral.status} />
            </div>
          </div>

          {/* Boarding-Pass Styled QR Referral Pass (ONLY when CONFIRMED or ADMITTED) */}
          {isConfirmedPass && activeReferral.confirmedFacilityId && (
            <div className="rounded-2xl bg-[#CCFBF1]/45 border border-[#0F766E]/35 overflow-hidden">
              <div className="p-6 flex flex-col md:flex-row items-center gap-6">
                <div className="bg-white p-3.5 rounded-xl border border-[#0F766E]/25 shrink-0 shadow-sm" aria-label="Referral QR Code">
                  <QRCodeSVG
                    value={JSON.stringify({
                      referralId: activeReferral.referralId,
                      referralCode: activeReferral.referralCode,
                      facilityId: activeReferral.confirmedFacilityId,
                    })}
                    size={136}
                  />
                </div>
                <div className="hidden md:block self-stretch border-l border-dashed border-[#0F766E]/35" aria-hidden="true" />
                <div className="space-y-2 text-center md:text-left flex-1">
                  <p className="text-xs font-mono uppercase tracking-wider text-[#0F766E]">
                    {t(lang, 'referralCode')}
                  </p>
                  <p className="text-3xl sm:text-4xl font-mono font-bold tracking-wider text-[#0F766E] tabular-nums">
                    {activeReferral.referralCode}
                  </p>
                  <p className="text-base font-semibold text-[#111110]">
                    {facilityName(activeReferral.confirmedFacilityId)}
                  </p>
                  <p className="text-sm text-[#57534E] font-mono tabular-nums">
                    {activeReferral.headcount} bed(s) · Max ₹{activeReferral.budgetCapInr}
                  </p>
                  <p className="text-sm text-[#0F766E] pt-1">{t(lang, 'nextStepConfirmed')}</p>
                </div>
              </div>
            </div>
          )}

          {activeReferral.status === 'EXHAUSTED' && (
            <AlertBanner variant="error" message={t(lang, 'exhaustedDesc')} />
          )}
          {activeReferral.status === 'CANCELLED' && (
            <AlertBanner variant="info" message={t(lang, 'cancelledDesc')} />
          )}
          {activeReferral.status === 'NO_SHOW' && (
            <AlertBanner variant="error" message={t(lang, 'noShowDesc')} />
          )}

          {pendingAttempt && (
            <div
              className="rounded-2xl bg-[#FEF3C7]/60 border border-[#B45309]/30 p-5 flex items-center justify-between gap-4"
              aria-live="polite"
            >
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-base font-semibold text-[#111110]">
                    {facilityName(pendingAttempt.facilityId)}
                  </p>
                  <p className="text-sm text-[#B45309]">
                    Attempt #{pendingAttempt.sequence} · Awaiting operator confirmation ({remainingSec}s remaining)
                  </p>
                </div>
              </div>
              <span className="text-3xl font-mono font-bold text-[#B45309] tabular-nums">{remainingSec}s</span>
            </div>
          )}

          {/* Facility Matching & Provenance Timeline */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
              {t(lang, 'cascadeTimeline')}
            </h3>
            <ol className="space-y-3">
              {activeAttempts.map((att) => {
                const fac = getFacility(att.facilityId);
                return (
                  <li
                    key={att.attemptId}
                    className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <p className="text-base font-semibold text-[#111110]">
                          #{att.sequence} {facilityName(att.facilityId)}
                        </p>
                        {fac && (
                          <p className="text-sm text-[#57534E] flex items-center gap-1.5 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'hi' ? fac.addressHi : fac.addressEn}</span>
                          </p>
                        )}
                      </div>
                      <StatusBadge status={att.status} />
                    </div>

                    {fac && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#57534E]">
                        <FreshnessBadge freshness={fac.freshnessStatus} />
                        <span className="px-2 py-0.5 rounded bg-white border border-[#DCE6E6]">
                          {fac.operationalMode === 'SIMULATED_OPERATOR' ? 'Simulated facility' : 'Public listing'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E5E0D8]">
                          {fac.rules.maxChargeInr === 0 ? 'Free (₹0)' : `Up to ₹${fac.rules.maxChargeInr}`}
                        </span>
                        {fac.walkingDistanceMeters !== null && fac.walkingDistanceMeters !== undefined && (
                          <span
                            title="Illustrative demonstration estimate (no GPS/routing)"
                            className="px-2 py-0.5 rounded bg-white border border-[#E5E0D8] font-mono inline-flex items-center gap-1"
                          >
                            <Footprints className="w-3 h-3" aria-hidden="true" />
                            ~{fac.walkingDistanceMeters}m (est.)
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E5E0D8] font-mono">
                          Source: {fac.sourceDate}
                        </span>
                        {att.rejectReason && (
                          <span className="px-2 py-0.5 rounded bg-[#FFE4E6]/60 border border-[#9F1239]/30 text-[#9F1239] font-mono">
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
                className="px-5 py-3 rounded-full border border-[#9F1239]/40 bg-[#FFE4E6]/60 text-[#9F1239] hover:bg-[#FFE4E6] font-medium text-sm min-h-[48px]"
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
              className="px-6 py-3 rounded-full bg-[#111110] hover:bg-stone-800 text-[#F7F5F0] font-medium text-sm min-h-[48px]"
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
      </motion.div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Pane: Calm Guided Triage + Lookup */}
      <div className="lg:col-span-6 space-y-5">
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#252725]">
            {t(lang, 'triageHeroTitle')}
          </h2>
          <p className="text-base text-[#57534E]">{t(lang, 'triageHeroSub')}</p>
        </div>

        <div className="rounded-xl bg-[#DCE6E6]/45 border border-[#DCE6E6] p-4 flex items-start gap-3 text-sm text-[#23332F]">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t(lang, 'aadhaarNote')}</span>
        </div>

        <div className="flex items-center gap-2" aria-label="Triage progress">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2 flex-1 rounded-full transition-colors ${
                s <= step ? 'bg-[#23332F]' : 'bg-[#DCE6E6]'
              }`}
            />
          ))}
        </div>

        {error && <AlertBanner variant="error" message={error} />}

        {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: SOJOURN_EASE }}
              className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-5 shadow-editorial"
            >
              <h3 className="text-lg font-semibold text-[#111110]">{t(lang, 'step1Title')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={toggleWomen}
                  aria-pressed={hasWomenOrChildren}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                    hasWomenOrChildren
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E] hover:border-stone-400'
                  }`}
                >
                  <Users className="w-5 h-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span className="text-sm font-medium">{t(lang, 'womenChildren')}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSoloMale}
                  aria-pressed={soloMale}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                    soloMale
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E] hover:border-stone-400'
                  }`}
                >
                  <User className="w-5 h-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span className="text-sm font-medium">{t(lang, 'soloMale')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setElderlyPresent(!elderlyPresent)}
                  aria-pressed={elderlyPresent}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                    elderlyPresent
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E] hover:border-stone-400'
                  }`}
                >
                  <HeartHandshake className="w-5 h-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span className="text-sm font-medium">{t(lang, 'elderly')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWheelchairRequired(!wheelchairRequired)}
                  aria-pressed={wheelchairRequired}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 min-h-[64px] transition-colors ${
                    wheelchairRequired
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E] hover:border-stone-400'
                  }`}
                >
                  <Accessibility className="w-5 h-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span className="text-sm font-medium">{t(lang, 'wheelchair')}</span>
                </button>
              </div>

              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] cursor-pointer min-h-[52px]">
                <input
                  type="checkbox"
                  checked={volunteerAssisted}
                  onChange={(e) => setVolunteerAssisted(e.target.checked)}
                  className="w-5 h-5 accent-[#B45309]"
                />
                <span className="text-sm text-[#111110]">{t(lang, 'volunteerAssisted')}</span>
              </label>

              <button
                type="button"
                disabled={!canProceedStep1}
                onClick={() => setStep(2)}
                className="w-full py-3.5 px-6 rounded-full bg-[#111110] hover:bg-stone-800 disabled:opacity-40 text-[#F7F5F0] font-medium text-base min-h-[52px]"
              >
                {t(lang, 'next')}
              </button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: SOJOURN_EASE }}
              className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-6 shadow-editorial"
            >
              <h3 className="text-lg font-semibold text-[#111110]">{t(lang, 'step2Title')}</h3>

              <div className="space-y-3">
                <p className="text-sm font-medium text-[#111110]">{t(lang, 'headcount')}</p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    aria-label="Decrease beds"
                    onClick={() => setHeadcount((h) => Math.max(1, h - 1))}
                    className="w-12 h-12 rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] flex items-center justify-center hover:bg-[#EFECE6]"
                  >
                    <Minus className="w-5 h-5" />
                  </button>
                  <span className="text-3xl font-mono font-bold w-12 text-center tabular-nums text-[#111110]">
                    {headcount}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase beds"
                    onClick={() => setHeadcount((h) => Math.min(8, h + 1))}
                    className="w-12 h-12 rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] flex items-center justify-center hover:bg-[#EFECE6]"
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
                  className={`p-4 rounded-xl border text-left min-h-[56px] ${
                    budgetCapInr === 0
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E]'
                  }`}
                >
                  <span className="text-sm font-medium">{t(lang, 'freeOnly')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBudgetCapInr(150)}
                  aria-pressed={budgetCapInr === 150}
                  className={`p-4 rounded-xl border text-left min-h-[56px] ${
                    budgetCapInr === 150
                      ? 'bg-[#FEF3C7]/60 border-[#B45309] text-[#111110]'
                      : 'bg-[#F7F5F0] border-[#E5E0D8] text-[#57534E]'
                  }`}
                >
                  <span className="text-sm font-medium">{t(lang, 'subsidised')}</span>
                </button>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-3.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] hover:bg-[#EFECE6] text-[#111110] font-medium min-h-[52px]"
                >
                  {t(lang, 'back')}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 py-3.5 px-6 rounded-full bg-[#111110] hover:bg-stone-800 text-[#F7F5F0] font-medium text-base min-h-[52px]"
                >
                  {t(lang, 'next')}
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: SOJOURN_EASE }}
              className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-5 shadow-editorial"
            >
              <h3 className="text-lg font-semibold text-[#111110]">{t(lang, 'step3Title')}</h3>

              <div className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-4 space-y-2 text-sm">
                <p>
                  <span className="text-[#57534E]">{t(lang, 'headcount')}: </span>
                  <strong className="font-mono text-[#111110]">{headcount}</strong>
                </p>
                <p>
                  <span className="text-[#57534E]">Budget: </span>
                  <strong className="text-[#111110]">
                    {budgetCapInr === 0 ? t(lang, 'freeOnly') : t(lang, 'subsidised')}
                  </strong>
                </p>
                <p className="text-[#57534E]">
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

              <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#B45309]/30 p-4 flex items-start gap-3 text-sm text-[#B45309]">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t(lang, 'disclaimer')}</span>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-3.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] hover:bg-[#EFECE6] text-[#111110] font-medium min-h-[52px]"
                >
                  {t(lang, 'back')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSubmit}
                  className="flex-1 py-3.5 px-6 rounded-full bg-[#B45309] hover:bg-amber-800 disabled:opacity-50 text-white font-semibold text-base min-h-[52px]"
                >
                  {loading ? t(lang, 'submitting') : t(lang, 'submitReferral')}
                </button>
              </div>
            </motion.div>
          )}

        {/* Existing Referral Lookup */}
        <form
          onSubmit={handleLookup}
          className="rounded-2xl bg-white border border-[#E5E0D8] p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3 shadow-editorial"
        >
          <div className="flex-1 space-y-1">
            <label htmlFor="lookup-ref-id" className="text-sm font-medium text-[#57534E] block">
              {t(lang, 'lookupLabel')}
            </label>
            <input
              id="lookup-ref-id"
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder={t(lang, 'lookupPlaceholder')}
              className="w-full bg-[#F7F5F0] border border-[#E5E0D8] rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#111110]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !lookupId.trim()}
            className="px-4 py-2.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] hover:bg-[#EFECE6] disabled:opacity-50 text-[#111110] font-medium text-sm inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{t(lang, 'lookupButton')}</span>
          </button>
        </form>
      </div>

      {/* Right Pane: Curated AIIMS/DUSIB Facility Provenance Cards */}
      <div className="lg:col-span-6 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
            AIIMS New Delhi &amp; DUSIB Cluster ({facilities.length})
          </h3>
          <span className="text-xs text-[#57534E]">
            Application-defined freshness · Public listings excluded until confirmed
          </span>
        </div>

        <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
          {facilities.map((fac) => {
            const isSimVerified = fac.operationalMode === 'SIMULATED_OPERATOR';
            return (
              <div
                key={fac.facilityId}
                className="rounded-2xl bg-white border border-[#E5E0D8] p-4 space-y-2.5 shadow-editorial hover:shadow-editorial-hover transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold text-[#111110]">
                      {lang === 'hi' ? fac.nameHi : fac.nameEn}
                    </p>
                    <p className="text-xs text-[#57534E] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{lang === 'hi' ? fac.addressHi : fac.addressEn}</span>
                    </p>
                  </div>
                  <FreshnessBadge freshness={fac.freshnessStatus} />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      isSimVerified
                        ? 'bg-[#CCFBF1]/60 text-[#0F766E] border-[#0F766E]/30'
                        : 'bg-[#F6F5F0] text-[#57534E] border-[#DCE6E6]'
                    }`}
                  >
                    {isSimVerified ? 'Confirmed by facility (Simulated)' : 'Public Historical Listing'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E0D8] font-mono tabular-nums text-[#111110]">
                    {isSimVerified
                      ? `${fac.verifiedAvailableBeds} simulated beds`
                      : `${fac.publishedCapacity} historical cap (unverified)`}
                  </span>
                  {fac.walkingDistanceMeters !== null && fac.walkingDistanceMeters !== undefined && (
                    <span
                      title="Illustrative demonstration estimate (no GPS/routing)"
                      className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E0D8] font-mono text-[#57534E]"
                    >
                      ~{fac.walkingDistanceMeters}m (est.)
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E0D8] font-mono text-[#57534E]">
                    Src: {fac.sourceDate}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
