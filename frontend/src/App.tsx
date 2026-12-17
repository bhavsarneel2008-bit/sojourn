import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Building2, Cpu, Globe, RotateCcw, ShieldCheck } from 'lucide-react';
import { api } from './api/client';
import { AwsInspector } from './components/AwsInspector';
import { OperatorConsole } from './components/OperatorConsole';
import { OpsDashboard } from './components/OpsDashboard';
import { TriageView } from './components/TriageView';
import { t } from './i18n/translations';
import type { Attempt, Facility, Language, Referral } from './types/sojourn';

type Tab = 'triage' | 'operator' | 'ops' | 'inspector';

export function App() {
  const [tab, setTab] = useState<Tab>('triage');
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Unmistakable Simulation Banner */}
      <div className="bg-amber-950/80 border-b border-amber-800/70 px-4 py-2 text-center text-xs sm:text-sm text-amber-200 font-medium">
        {t(lang, 'simBanner')}
      </div>

      {/* Header & Navigation */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-100">{t(lang, 'brand')}</h1>
              <p className="text-xs text-slate-400 hidden sm:block">{t(lang, 'tagline')}</p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'triage', label: t(lang, 'navTriage'), icon: ShieldCheck },
                { id: 'operator', label: t(lang, 'navOperator'), icon: Building2 },
                { id: 'ops', label: t(lang, 'navOps'), icon: BarChart3 },
                { id: 'inspector', label: t(lang, 'navInspector'), icon: Cpu },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors ${
                  tab === id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium flex items-center gap-1.5"
              aria-label="Switch language"
            >
              <Globe className="w-4 h-4 text-amber-400" />
              <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium flex items-center gap-1.5 text-slate-200"
            >
              <RotateCcw className={`w-4 h-4 ${resetting ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t(lang, 'resetDemo')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:py-8">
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
