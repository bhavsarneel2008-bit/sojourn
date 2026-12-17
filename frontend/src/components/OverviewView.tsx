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

type CoordinationStage = 'PRE-CHECK' | 'CREATED' | 'ATTEMPTING' | 'CONFIRMED' | 'ADMITTED' | 'EXHAUSTED';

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
  const [selectedStage, setSelectedStage] = useState<CoordinationStage>('ATTEMPTING');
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

  const stages: Array<{
    key: CoordinationStage;
    title: string;
    desc: string;
    isPreCheck?: boolean;
  }> = [
    {
      key: 'PRE-CHECK',
      title: t(lang, 'coordPreCheckTitle'),
      desc: t(lang, 'stageDescPreCheck'),
      isPreCheck: true,
    },
    { key: 'CREATED', title: t(lang, 'coordCreatedTitle'), desc: t(lang, 'stageDescCreated') },
    { key: 'ATTEMPTING', title: t(lang, 'coordAttemptingTitle'), desc: t(lang, 'stageDescAttempting') },
    { key: 'CONFIRMED', title: t(lang, 'coordConfirmedTitle'), desc: t(lang, 'stageDescConfirmed') },
    { key: 'ADMITTED', title: t(lang, 'coordAdmittedTitle'), desc: t(lang, 'stageDescAdmitted') },
    { key: 'EXHAUSTED', title: t(lang, 'coordExhaustedTitle'), desc: t(lang, 'stageDescExhausted') },
  ];

  const activeStageInfo = stages.find((s) => s.key === selectedStage) ?? stages[2];

  return (
    <div className="space-y-16 pb-12">
      {/* Editorial Asymmetric Hero — Tightened for 1366x768 & 1440x900 First Fold */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start pt-1">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: SOJOURN_EASE }}
          className="lg:col-span-7 space-y-4 pt-1"
        >
          <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#B66B3D] bg-[#DCE6E6]/45 border border-[#DCE6E6] px-3 py-1 rounded-full">
            <span>{t(lang, 'heroEyebrow')}</span>
          </p>

          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] font-normal tracking-[-0.03em] text-[#252725] leading-[1.06]">
            {t(lang, 'heroTitle')}
          </h1>

          <p className="text-base sm:text-lg text-[#57534E] max-w-2xl leading-relaxed">
            {t(lang, 'heroBody')}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onStartTriage}
              className="group px-6 py-3.5 rounded-full bg-[#23332F] hover:bg-[#1a2623] text-[#F6F5F0] font-medium text-base inline-flex items-center gap-2.5 min-h-[50px] shadow-editorial hover:shadow-editorial-hover transition-all"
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
              className="px-6 py-3.5 rounded-full bg-white border border-[#DCE6E6] hover:border-[#71858A] hover:shadow-editorial text-[#252725] font-medium text-base inline-flex items-center gap-2 min-h-[50px] transition-all"
            >
              <Building2 className="w-4 h-4 text-[#71858A]" aria-hidden="true" />
              <span>{t(lang, 'heroCtaSecondary')}</span>
            </button>
          </div>

          {/* Subtle Context & Trust Line */}
          <p className="text-sm text-[#57534E] pt-0.5 leading-snug">
            {t(lang, 'heroTrustLine')}
          </p>
        </motion.div>

        {/* Interactive Referral Coordination Card (Educational Only — Zero Side Effects) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.06, ease: SOJOURN_EASE }}
          className="lg:col-span-5"
        >
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-5 sm:p-6 space-y-4 shadow-editorial">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
                {t(lang, 'coordTitle')}
              </p>
              {activeReferral ? (
                <StatusBadge status={activeReferral.status} />
              ) : (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#F6F5F0] border border-[#DCE6E6] text-[#57534E]">
                  {t(lang, 'coordIllustrativeBadge')}
                </span>
              )}
            </div>

            {/* Selectable Stage Chips */}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t(lang, 'coordTitle')}>
              {stages.map((s) => {
                const isSelected = selectedStage === s.key;
                const isLiveCurrent = activeReferral?.status === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedStage(s.key)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-all min-h-[36px] ${
                      isSelected
                        ? 'bg-[#23332F] text-[#F6F5F0] border-[#23332F] shadow-sm'
                        : isLiveCurrent
                        ? 'bg-[#FEF3C7]/70 text-[#B45309] border-[#B45309]/40'
                        : 'bg-[#F6F5F0] text-[#57534E] border-[#DCE6E6] hover:border-[#71858A] hover:text-[#252725]'
                    }`}
                  >
                    {s.key}
                  </button>
                );
              })}
            </div>

            {/* Selected Stage Plain-Language Explanation */}
            <div className="rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] p-4 space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#252725]">{activeStageInfo.title}</p>
                <span className="text-xs font-mono text-[#71858A]">
                  {activeStageInfo.isPreCheck ? 'Pre-referral check' : 'Referral state'}
                </span>
              </div>
              <p className="text-sm text-[#57534E] leading-relaxed">{activeStageInfo.desc}</p>
            </div>

            {/* Authoritative Live Countdown (ONLY when real ATTEMPTING exists) */}
            {remainingSec !== null && pendingAttempt && (
              <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#B45309]/30 p-3.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[#B45309]">
                  Active request #{pendingAttempt.sequence} ({pendingAttempt.facilityId})
                </span>
                <span className="text-sm font-mono font-bold text-[#B45309] tabular-nums">
                  {remainingSec}s
                </span>
              </div>
            )}

            {/* Confirmed Referral Code (ONLY when real CONFIRMED/ADMITTED exists) */}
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

            <div className="pt-1 border-t border-[#DCE6E6] flex items-center justify-between gap-2 flex-wrap text-xs text-[#57534E]">
              <span>Other outcomes:</span>
              <div className="flex items-center gap-1.5 font-mono">
                <span className="px-2 py-0.5 rounded bg-[#F6F5F0] border border-[#DCE6E6]">CANCELLED</span>
                <span className="px-2 py-0.5 rounded bg-[#F6F5F0] border border-[#DCE6E6]">NO_SHOW</span>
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
        className="rounded-2xl bg-white border border-[#DCE6E6] p-7 sm:p-10 shadow-editorial space-y-8"
      >
        <div className="space-y-3 max-w-3xl">
          <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#252725]">
            {t(lang, 'problemTitle')}
          </h2>
          <p className="text-base text-[#57534E] leading-relaxed">{t(lang, 'problemBody')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] p-5 space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#57534E]">
              Static Public Directories
            </p>
            <p className="text-sm text-[#252725] font-medium">
              Show historical capacity and addresses without checking whether a facility is accepting guests tonight.
            </p>
          </div>
          <div className="rounded-xl bg-[#CCFBF1]/40 border border-[#0F766E]/30 p-5 space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#0F766E]">
              Sojourn Coordinated Referral
            </p>
            <p className="text-sm text-[#252725] font-medium">
              Checks facility eligibility and latest reported availability, sends a timed request, and issues a pass only after confirmation.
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
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#252725]">
          {t(lang, 'mechanismTitle')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1 */}
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-shadow">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] flex items-center justify-center">
                <FileCheck2 className="w-4 h-4 text-[#23332F]" aria-hidden="true" />
              </div>
              <div className="flex gap-1.5 font-mono text-xs">
                <span className="px-2 py-0.5 rounded-full bg-[#CCFBF1]/60 text-[#0F766E]">No Aadhaar</span>
                <span className="px-2 py-0.5 rounded-full bg-[#F6F5F0] border border-[#DCE6E6] text-[#57534E]">No Medical Files</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-[#252725]">{t(lang, 'mech1Title')}</h3>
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

          {/* Card 4: Tangible Illustrative Referral Pass Preview (No Fake QR) */}
          <div className="rounded-2xl bg-white border border-[#DCE6E6] p-6 space-y-4 shadow-editorial hover:shadow-editorial-hover transition-all">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="w-9 h-9 rounded-xl bg-[#F6F5F0] border border-[#DCE6E6] flex items-center justify-center">
                <TicketCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              </div>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-[#FEF3C7]/70 border border-[#B45309]/30 text-[#B45309]">
                {t(lang, 'passPreviewBadge')}
              </span>
            </div>
            <h3 className="text-lg font-semibold text-[#252725]">{t(lang, 'mech4Title')}</h3>
            <p className="text-sm text-[#57534E] leading-relaxed">{t(lang, 'mech4Desc')}</p>

            {/* Non-scannable Illustrative Pass Card */}
            <div className="rounded-xl bg-[#F6F5F0] border border-dashed border-[#71858A]/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#23332F]">{t(lang, 'passPreviewTitle')}</span>
                <span className="px-2 py-0.5 rounded text-xs font-mono bg-white border border-[#DCE6E6] text-[#57534E]">
                  EXAMPLE
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-mono font-bold tracking-wider text-[#252725]">SJN-XXXXX</span>
                <span className="text-xs text-[#57534E]">{t(lang, 'passPreviewSubtitle')}</span>
              </div>
              <p className="text-xs text-[#57534E] border-t border-[#DCE6E6] pt-2">
                {t(lang, 'passPreviewPlaceholder')}
              </p>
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
        <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#252725]">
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
              className="rounded-xl bg-white border border-[#DCE6E6] p-5 flex items-start gap-3.5 shadow-editorial"
            >
              <Icon className="w-5 h-5 text-[#23332F] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#57534E] leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </motion.section>
    </div>
  );
};
