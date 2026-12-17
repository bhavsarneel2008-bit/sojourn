import React from 'react';
import { ArrowRight, Building2, CheckCircle2, Clock, FileCheck2, ShieldCheck } from 'lucide-react';
import { t } from '../i18n/translations';
import type { Language } from '../types/sojourn';

interface Props {
  lang: Language;
  onStartTriage: () => void;
  onOpenOperator: () => void;
}

export const OverviewView: React.FC<Props> = ({ lang, onStartTriage, onOpenOperator }) => {
  const steps = [
    { icon: FileCheck2, title: t(lang, 'mech1Title'), desc: t(lang, 'mech1Desc') },
    { icon: ShieldCheck, title: t(lang, 'mech2Title'), desc: t(lang, 'mech2Desc') },
    { icon: Clock, title: t(lang, 'mech3Title'), desc: t(lang, 'mech3Desc') },
    { icon: CheckCircle2, title: t(lang, 'mech4Title'), desc: t(lang, 'mech4Desc') },
  ];

  return (
    <div className="space-y-16 pb-12">
      {/* Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pt-4">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium tracking-wide uppercase text-amber-800">
            {t(lang, 'heroEyebrow')}
          </p>
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#161B22] leading-[1.15]">
            {t(lang, 'heroTitle')}
          </h2>
          <p className="text-lg text-[#4A525E] max-w-2xl leading-relaxed">
            {t(lang, 'heroBody')}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onStartTriage}
              className="px-6 py-3.5 rounded-xl bg-[#161B22] hover:bg-slate-800 text-[#FAF8F4] font-semibold text-base inline-flex items-center gap-2.5 min-h-[52px] transition-colors"
            >
              <span>{t(lang, 'heroCtaPrimary')}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenOperator}
              className="px-6 py-3.5 rounded-xl bg-white border border-[#E6E1D6] hover:bg-[#F3EFE6] text-[#161B22] font-semibold text-base inline-flex items-center gap-2 min-h-[52px] transition-colors"
            >
              <Building2 className="w-4 h-4 text-[#4A525E]" aria-hidden="true" />
              <span>{t(lang, 'heroCtaSecondary')}</span>
            </button>
          </div>
        </div>

        {/* Honest Coordination Flow Diagram */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-6 space-y-4 shadow-sm">
            <p className="text-xs font-mono uppercase tracking-wider text-[#5E6773]">
              Referral State Coordination
            </p>
            <ol className="space-y-3">
              {[
                { label: 'Need identified', state: 'CREATED', tone: 'bg-[#F3EFE6] text-[#161B22]' },
                { label: 'Cedar policy & freshness gate (in-process)', state: 'EVALUATION', tone: 'bg-[#FAF8F4] text-[#4A525E] border border-[#E6E1D6]' },
                { label: 'Timed operator request', state: 'ATTEMPTING', tone: 'bg-amber-50 text-amber-900 border border-amber-200' },
                { label: 'Operator acceptance & bed lock', state: 'CONFIRMED', tone: 'bg-teal-50 text-teal-900 border border-teal-200' },
                { label: 'QR pass & arrival check-in', state: 'ADMITTED', tone: 'bg-teal-700 text-white' },
              ].map((item, idx) => (
                <li key={item.state} className="flex items-center justify-between gap-3 py-1.5 border-b border-[#F3EFE6] last:border-0">
                  <span className="text-sm font-medium text-[#161B22]">
                    {idx + 1}. {item.label}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold ${item.tone}`}>
                    {item.state}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Problem Distinction */}
      <section className="rounded-2xl bg-[#F3EFE6] border border-[#E6E1D6] p-6 sm:p-10 space-y-4">
        <h3 className="text-2xl font-semibold text-[#161B22] max-w-2xl">
          {t(lang, 'problemTitle')}
        </h3>
        <p className="text-base text-[#4A525E] max-w-3xl leading-relaxed">
          {t(lang, 'problemBody')}
        </p>
      </section>

      {/* Mechanism */}
      <section className="space-y-6">
        <h3 className="text-2xl font-semibold text-[#161B22]">{t(lang, 'mechanismTitle')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl bg-white border border-[#E6E1D6] p-5 space-y-3">
              <div className="w-9 h-9 rounded-lg bg-[#F3EFE6] flex items-center justify-center text-[#161B22]">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h4 className="text-base font-semibold text-[#161B22]">{title}</h4>
              <p className="text-sm text-[#4A525E] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy & Honesty Boundaries */}
      <section className="rounded-2xl bg-white border border-[#E6E1D6] p-6 sm:p-8 space-y-4">
        <h3 className="text-xl font-semibold text-[#161B22]">{t(lang, 'trustTitle')}</h3>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-[#4A525E]">
          {[t(lang, 'trust1'), t(lang, 'trust2'), t(lang, 'trust3'), t(lang, 'trust4')].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
