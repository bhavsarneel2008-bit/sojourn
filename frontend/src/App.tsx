import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Building2, Compass, Cpu, Globe, RotateCcw, ShieldCheck } from 'lucide-react';
import { api } from './api/client';
import { AwsInspector } from './components/AwsInspector';
import { OperatorConsole } from './components/OperatorConsole';
import { OpsDashboard } from './components/OpsDashboard';
import { OverviewView } from './components/OverviewView';
import { TriageView } from './components/TriageView';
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

  const isDarkContext = tab === 'operator' || tab === 'ops' || tab === 'inspector';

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
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDarkContext ? 'bg-[#0D1117] text-[#F4F1EA]' : 'bg-[#FAF8F4] text-[#161B22]'
      }`}
    >
      {/* Unmistakable Simulation Disclosure Bar */}
      <div
        className={`border-b px-4 py-2 text-center text-xs sm:text-sm font-medium ${
          isDarkContext
            ? 'bg-amber-950/70 border-amber-800/70 text-amber-200'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        {t(lang, 'simBanner')}
      </div>

      {/* Header & Navigation */}
      <header
        className={`border-b sticky top-0 z-20 ${
          isDarkContext ? 'bg-[#161B22]/95 border-[#2A313C]' : 'bg-white/95 border-[#E6E1D6]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="flex items-center gap-3 text-left rounded-xl focus-visible:ring-2"
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                isDarkContext ? 'bg-amber-500 text-[#0D1117]' : 'bg-[#161B22] text-[#FAF8F4]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight block">{t(lang, 'brand')}</span>
              <span className={`text-xs hidden sm:block ${isDarkContext ? 'text-slate-400' : 'text-[#4A525E]'}`}>
                {t(lang, 'tagline')}
              </span>
            </div>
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
                  className={`px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors min-h-[40px] ${
                    active
                      ? isDarkContext
                        ? 'bg-amber-500 text-[#0D1117] font-semibold'
                        : 'bg-[#161B22] text-[#FAF8F4] font-semibold'
                      : isDarkContext
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-[#4A525E] hover:bg-[#F3EFE6]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className={`px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 border min-h-[40px] ${
                isDarkContext
                  ? 'bg-[#0D1117] border-[#2A313C] hover:bg-slate-800 text-slate-200'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] hover:bg-[#F3EFE6] text-[#161B22]'
              }`}
              aria-label="Switch language"
            >
              <Globe className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting}
              className={`px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 border min-h-[40px] ${
                isDarkContext
                  ? 'bg-[#0D1117] border-[#2A313C] hover:bg-slate-800 text-slate-200'
                  : 'bg-[#FAF8F4] border-[#E6E1D6] hover:bg-[#F3EFE6] text-[#161B22]'
              }`}
            >
              <RotateCcw className={`w-4 h-4 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">{t(lang, 'resetDemo')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:py-10">
        {tab === 'overview' && (
          <OverviewView
            lang={lang}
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
      </main>
    </div>
  );
}

export default App;
