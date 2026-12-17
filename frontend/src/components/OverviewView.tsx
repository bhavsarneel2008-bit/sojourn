import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TicketCheck,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type { Attempt, Language, Referral } from '../types/sojourn';
import { SOJOURN_EASE, StatusBadge } from './ui/Primitives';

interface Props {
  lang: Language;
  activeReferral: Referral | null;
  activeAttempts: Attempt[];
  onStartTriage: () => void;
  onOpenOperator: () => void;
}

export const OverviewView: React.FC<Props> = ({
  lang,
  activeReferral,
  activeAttempts,
  onStartTriage,
  onOpenOperator,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const pendingAttempt = activeAttempts.find((a) => a.status === 'PENDING');

  useEffect(() => {
    if (!activeReferral || activeReferral.status !== 'ATTEMPTING' || !pendingAttempt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [activeReferral?.status, pendingAttempt?.attemptId]);

  const remainingSec =
    activeReferral?.status === 'ATTEMPTING' && pendingAttempt
      ? Math.max(0, Math.ceil((pendingAttempt.expiresAtEpochMs - nowMs) / 1000))
      : null;

  const persistedStates = [
    { state: 'CREATED', label: 'Request recorded' },
    { state: 'ATTEMPTING', label: 'Timed operator dispatch' },
    { state: 'CONFIRMED', label: 'Operator accepted & beds locked' },
    { state: 'ADMITTED', label: 'Arrival verified at desk' },
  ] as const;

  return (
    <div className="space-y-20 pb-14">
      {/* Editorial Asymmetric Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start pt-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: SOJOURN_EASE }}
          className="lg:col-span-7 space-y-6 pt-2"
        >
          <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#B66B3D] bg-[#DCE6E6]/45 border border-[#DCE6E6] px-3.5 py-1 rounded-full">
            <span>{t(lang, 'heroEyebrow')}</span>
          </p>

          <h1 className="font-serif text-4xl sm:text-6xl font-normal tracking-[-0.03em] text-[#252725] leading-[1.06]">
            {t(lang, 'heroTitle')}
          </h1>

          <p className="text-base sm:text-lg text-[#57534E] max-w-2xl leading-relaxed">
            {t(lang, 'heroBody')}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onStartTriage}
              className="group px-6 py-3.5 rounded-full bg-[#23332F] hover:bg-[#1a2623] text-[#F6F5F0] font-medium text-base inline-flex items-center gap-2.5 min-h-[52px] shadow-editorial transition-colors"
            >
              <span>{t(lang, 'heroCtaPrimary')}</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={onOpenOperator}
              className="px-6 py-3.5 rounded-full bg-white border border-[#DCE6E6] hover:border-[#71858A] hover:shadow-editorial text-[#252725] font-medium text-base inline-flex items-center gap-2 min-h-[52px] transition-all"
            >
              <Building2 className="w-4 h-4 text-[#71858A]" aria-hidden="true" />
              <span>{t(lang, 'heroCtaSecondary')}</span>
            </button>
          </div>
        </motion.div>

        {/* Truthful Referral Coordination Widget */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: SOJOURN_EASE }}
          className="lg:col-span-5"
        >
          <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-5 shadow-editorial">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
                Referral Coordination
              </p>
              {activeReferral ? (
                <StatusBadge status={activeReferral.status} />
              ) : (
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] text-[#57534E]">
                  Illustrative coordination flow — not a live request
                </span>
              )}
            </div>

            {/* Distinct Pre-Referral Gate */}
            <div className="rounded-xl bg-[#DCE6E6]/45 border border-[#DCE6E6] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#23332F] shrink-0" aria-hidden="true" />
                <span className="text-sm font-medium text-[#252725]">
                  Pre-referral check: Eligibility &amp; availability info
                </span>
              </div>
              <span className="text-xs font-mono text-[#23332F] bg-white border border-[#DCE6E6] px-2 py-0.5 rounded">
                PRE-CHECK
              </span>
            </div>

            {/* Persisted Referral Progression */}
            <div className="relative pl-5 space-y-3">
              <div
                aria-hidden="true"
                className="absolute left-[7px] top-2 bottom-2 w-px bg-[#E5E0D8]"
              />
              {persistedStates.map((item) => {
                const isCurrent = activeReferral?.status === item.state;
                return (
                  <div key={item.state} className="relative flex items-center justify-between gap-3">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-5 w-3.5 h-3.5 rounded-full border-2 ${
                        isCurrent
                          ? 'bg-[#B45309] border-[#FEF3C7]'
                          : 'bg-white border-[#E5E0D8]'
                      }`}
                    />
                    <span className={`text-sm ${isCurrent ? 'font-semibold text-[#111110]' : 'text-[#57534E]'}`}>
                      {item.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-mono font-semibold ${
                        isCurrent
                          ? 'bg-[#FEF3C7]/80 text-[#B45309] border border-[#B45309]/30'
                          : 'bg-[#F7F5F0] text-[#57534E] border border-[#E5E0D8]'
                      }`}
                    >
                      {item.state}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Authoritative Live Countdown (only when real ATTEMPTING exists) */}
            {remainingSec !== null && pendingAttempt && (
              <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#B45309]/30 p-3.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[#B45309]">
                  Active attempt #{pendingAttempt.sequence} ({pendingAttempt.facilityId})
                </span>
                <span className="text-sm font-mono font-bold text-[#B45309] tabular-nums">
                  {remainingSec}s
                </span>
              </div>
            )}

            {/* Confirmed Referral Code (only when real CONFIRMED/ADMITTED exists) */}
            {activeReferral &&
              (activeReferral.status === 'CONFIRMED' || activeReferral.status === 'ADMITTED') &&
              activeReferral.referralCode && (
                <div className="rounded-xl bg-[#CCFBF1]/60 border border-[#0F766E]/30 p-3.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#0F766E]">Confirmed Pass Code</span>
                  <span className="text-sm font-mono font-bold text-[#0F766E] tabular-nums">
                    {activeReferral.referralCode}
                  </span>
                </div>
              )}

            {/* Alternate Terminal Outcomes */}
            <div className="pt-2 border-t border-[#E5E0D8] flex items-center justify-between gap-2 flex-wrap text-xs text-[#57534E]">
              <span>Alternate outcomes:</span>
              <div className="flex items-center gap-1.5 font-mono">
                <span className="px-2 py-0.5 rounded bg-[#FFE4E6]/60 text-[#9F1239]">EXHAUSTED</span>
                <span className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E0D8]">CANCELLED</span>
                <span className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E0D8]">NO_SHOW</span>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Editorial Problem Callout + Side-by-Side Comparison */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.45, ease: SOJOURN_EASE }}
        className="rounded-2xl bg-white border border-[#E5E0D8] p-7 sm:p-10 shadow-editorial space-y-8"
      >
        <div className="space-y-3 max-w-3xl">
          <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#111110]">
            {t(lang, 'problemTitle')}
          </h2>
          <p className="text-base text-[#57534E] leading-relaxed">{t(lang, 'problemBody')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-5 space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
              Static Public Directories
            </p>
            <p className="text-sm text-[#111110] font-medium">
              Show historical capacity and addresses without verifying whether intake is open tonight.
            </p>
          </div>
          <div className="rounded-xl bg-[#CCFBF1]/40 border border-[#0F766E]/30 p-5 space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#0F766E]">
              Sojourn Operator-Confirmed Referral
            </p>
            <p className="text-sm text-[#111110] font-medium">
              Checks Cedar eligibility &amp; freshness, dispatches timed requests, and locks capacity only upon acceptance.
            </p>
          </div>
        </div>
      </motion.section>

      {/* 4-Step 2x2 Bento Grid */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.45, ease: SOJOURN_EASE }}
        className="space-y-6"
      >
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#111110]">
          {t(lang, 'mechanismTitle')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1 */}
          <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-shadow">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] flex items-center justify-center">
                <FileCheck2 className="w-4 h-4 text-[#111110]" aria-hidden="true" />
              </div>
              <div className="flex gap-1.5 font-mono text-xs">
                <span className="px-2 py-0.5 rounded-full bg-[#CCFBF1]/60 text-[#0F766E]">No Aadhaar</span>
                <span className="px-2 py-0.5 rounded-full bg-[#F7F5F0] border border-[#E5E0D8] text-[#57534E]">Zero PII</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-[#111110]">{t(lang, 'mech1Title')}</h3>
            <p className="text-sm text-[#57534E] leading-relaxed">{t(lang, 'mech1Desc')}</p>
          </div>

          {/* Card 2 */}
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-shadow">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-[#23332F]" aria-hidden="true" />
              </div>
              <div className="flex gap-1.5 font-mono text-xs">
                <span className="px-2 py-0.5 rounded-full bg-[#DCE6E6]/60 text-[#23332F]">Eligibility Check</span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6]/60 text-[#9F1239]">Outdated Filtered</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-[#252725]">{t(lang, 'mech2Title')}</h3>
            <p className="text-sm text-[#57534E] leading-relaxed">{t(lang, 'mech2Desc')}</p>
          </div>

          {/* Card 3 */}
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-shadow">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] flex items-center justify-center">
                <Clock className="w-4 h-4 text-[#B66B3D]" aria-hidden="true" />
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs text-[#B45309] bg-[#FEF3C7]/60 px-2.5 py-0.5 rounded-full">
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Tries Next Option on Timeout</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-[#252725]">{t(lang, 'mech3Title')}</h3>
            <p className="text-sm text-[#57534E] leading-relaxed">{t(lang, 'mech3Desc')}</p>
          </div>

          {/* Card 4: Illustrative Pass Preview (Unmistakably Illustrative, No Fake QR) */}
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-all">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="w-9 h-9 rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] flex items-center justify-center">
                <TicketCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              </div>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-[#DCE6E6]/60 text-[#23332F]">
                Example referral pass — not a real booking
              </span>
            </div>
            <h3 className="text-lg font-semibold text-[#252725]">{t(lang, 'mech4Title')}</h3>
            <p className="text-sm text-[#57534E] leading-relaxed">{t(lang, 'mech4Desc')}</p>
            <div className="rounded-xl bg-[#F6F5F0] border border-dashed border-[#71858A]/60 p-3 flex items-center justify-between text-xs font-mono text-[#57534E]">
              <span>PASS CODE: SJN-XXXXX</span>
              <span>ISSUED AFTER ACCEPTANCE</span>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Boundaries 2x2 Grid */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.45, ease: SOJOURN_EASE }}
        className="space-y-5"
      >
        <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#111110]">
          {t(lang, 'trustTitle')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { icon: Lock, text: t(lang, 'trust1') },
            { icon: CheckCircle2, text: t(lang, 'trust2') },
            { icon: Clock, text: t(lang, 'trust3') },
            { icon: ShieldAlert, text: t(lang, 'trust4') },
          ].map(({ icon: Icon, text }) => (
            <div
              key={text}
              className="rounded-xl bg-white border border-[#E5E0D8] p-5 flex items-start gap-3.5 shadow-editorial"
            >
              <Icon className="w-5 h-5 text-[#111110] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#57534E] leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </motion.section>
    </div>
  );
};
