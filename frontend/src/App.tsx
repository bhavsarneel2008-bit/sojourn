import { useCallback, useEffect, useState } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { BarChart3, Building2, Compass, Cpu, Globe, RotateCcw, ShieldCheck } from 'lucide-react';
import { api } from './api/client';
import { AwsInspector } from './components/AwsInspector';
import { OperatorConsole } from './components/OperatorConsole';
import { OpsDashboard } from './components/OpsDashboard';
import { OverviewView } from './components/OverviewView';
import { TriageView } from './components/TriageView';
import { FilmGrainOverlay, SOJOURN_EASE } from './components/ui/Primitives';
import { t } from './i18n/translations';
import type { Attempt, Facility, Language, Referral } from './types/sojourn';

type Tab = 'overview' | 'triage' | 'operator' | 'ops' | 'inspector';

export function App() {
  const [tab, setTab] = useState<Tab>('overview');
  const [lang, setLang] = useState<Language>('en');
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [activeReferral, setActiveReferral] = useState<Referral | null>(null);
  const [activeAttempts, setActiveAttempts] = useState<Attempt[]>([]);
  const [resetting, setResetting] = useState(false);

  const loadFacilities = useCallback(async () => {
    try {
      const res = await api.listFacilities();
      setFacilities(res.facilities);
    } catch {
      // Handled in individual views if backend is unreachable
    }
  }, []);

  useEffect(() => {
    loadFacilities();
  }, [loadFacilities]);

  const handleReferralUpdate = useCallback((ref: Referral | null, attempts: Attempt[]) => {
    setActiveReferral(ref);
    setActiveAttempts(attempts);
  }, []);

  const handleReset = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      setActiveReferral(null);
      setActiveAttempts([]);
      await loadFacilities();
    } finally {
      setResetting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#111110] relative">
        <FilmGrainOverlay />

        {/* Compact Demo Notice with Soft Pulsing Amber Dot */}
        <div className="border-b border-[#E5E0D8] bg-white/70 px-4 py-1.5 text-center text-xs font-medium text-[#57534E] flex items-center justify-center gap-2">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B45309] opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#B45309]" />
          </span>
          <span>{t(lang, 'simBanner')}</span>
        </div>

        {/* Floating Frosted-Glass Pill Navbar */}
        <header className="sticky top-3 z-30 px-4 pt-3">
          <div className="max-w-7xl mx-auto rounded-full backdrop-blur-md bg-[#F7F5F0]/85 border border-[#E5E0D8] shadow-sm px-4 py-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className="flex items-center gap-2.5 text-left rounded-full pr-2"
            >
              <div className="w-8 h-8 rounded-full bg-[#111110] text-[#F7F5F0] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="text-base font-bold tracking-tight text-[#111110]">
                {t(lang, 'brand')}
              </span>
            </button>

            <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'overview', label: t(lang, 'navOverview'), icon: Compass },
                  { id: 'triage', label: t(lang, 'navTriage'), icon: ShieldCheck },
                  { id: 'operator', label: t(lang, 'navOperator'), icon: Building2 },
                  { id: 'ops', label: t(lang, 'navOps'), icon: BarChart3 },
                  { id: 'inspector', label: t(lang, 'navInspector'), icon: Cpu },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`relative px-3.5 py-1.5 rounded-full text-sm font-medium flex items-center gap-1.5 transition-colors min-h-[38px] ${
                      active ? 'text-[#F7F5F0]' : 'text-[#57534E] hover:text-[#111110]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeNav"
                        transition={{ duration: 0.25, ease: SOJOURN_EASE }}
                        className="absolute inset-0 rounded-full bg-[#111110]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
                className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium flex items-center gap-1.5 bg-white border border-[#E5E0D8] hover:border-stone-400 text-[#111110] min-h-[38px]"
                aria-label="Switch language"
              >
                <Globe className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={resetting}
                className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium flex items-center gap-1.5 bg-white border border-[#E5E0D8] hover:border-stone-400 text-[#111110] min-h-[38px]"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span className="hidden sm:inline">{t(lang, 'resetDemo')}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:py-10">
          <motion.div
            key={`${tab}-${lang}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: SOJOURN_EASE }}
          >
            {tab === 'overview' && (
              <OverviewView
                lang={lang}
                activeReferral={activeReferral}
                activeAttempts={activeAttempts}
                onStartTriage={() => setTab('triage')}
                onOpenOperator={() => setTab('operator')}
              />
            )}
            {tab === 'triage' && (
              <TriageView
                lang={lang}
                facilities={facilities}
                activeReferral={activeReferral}
                activeAttempts={activeAttempts}
                onReferralUpdate={handleReferralUpdate}
              />
            )}
            {tab === 'operator' && (
              <OperatorConsole
                lang={lang}
                facilities={facilities}
                onRefreshFacilities={loadFacilities}
                onReferralUpdate={handleReferralUpdate}
              />
            )}
            {tab === 'ops' && <OpsDashboard lang={lang} facilities={facilities} />}
            {tab === 'inspector' && <AwsInspector lang={lang} />}
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}

export default App;
