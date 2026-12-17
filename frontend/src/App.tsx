import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Building2,
  ChevronDown,
  Compass,
  Cpu,
  Globe,
  Menu,
  RotateCcw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { AwsInspector } from './components/AwsInspector';
import { OperatorConsole } from './components/OperatorConsole';
import { OpsDashboard } from './components/OpsDashboard';
import { OverviewView } from './components/OverviewView';
import { TriageView } from './components/TriageView';
import { ConfirmDialog, FilmGrainOverlay, SOJOURN_EASE } from './components/ui/Primitives';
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
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const demoMenuRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDemoMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (demoMenuRef.current && !demoMenuRef.current.contains(e.target as Node)) {
        setDemoMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const handleReferralUpdate = useCallback((ref: Referral | null, attempts: Attempt[]) => {
    setActiveReferral(ref);
    setActiveAttempts(attempts);
  }, []);

  const executeReset = async () => {
    setConfirmResetOpen(false);
    setDemoMenuOpen(false);
    setMobileMenuOpen(false);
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

  const selectTab = (next: Tab) => {
    setTab(next);
    setDemoMenuOpen(false);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const primaryTabs = [
    { id: 'overview', label: t(lang, 'navOverview'), icon: Compass },
    { id: 'triage', label: t(lang, 'navTriage'), icon: ShieldCheck },
    { id: 'operator', label: t(lang, 'navOperator'), icon: Building2 },
  ] as const;

  const isDemoTabActive = tab === 'ops' || tab === 'inspector';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F6F5F0] text-[#252725] relative">
        <FilmGrainOverlay />

        {/* Clean Announcement Banner: single line on desktop, aligned dot on mobile */}
        <div className="border-b border-[#DCE6E6] bg-white/85 px-4 py-1.5 text-xs sm:text-sm font-medium text-[#57534E]">
          <div className="max-w-7xl mx-auto flex items-start sm:items-center justify-center gap-2 text-left sm:text-center">
            <span
              className="mt-1.5 sm:mt-0 inline-block h-2 w-2 rounded-full bg-[#B66B3D] shrink-0"
              aria-hidden="true"
            />
            <span>{t(lang, 'simBanner')}</span>
          </div>
        </div>

        {/* Sticky Header: Core Product Nav Pill + Detached Demo Tools Utility */}
        <header className="sticky top-2 z-30 px-3 sm:px-4 pt-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            {/* Core Product Navigation Container */}
            <div className="flex-1 rounded-2xl md:rounded-full backdrop-blur-md bg-[#F6F5F0]/90 border border-[#DCE6E6] shadow-sm px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
              {/* Left: Enlarged Brand Mark & Wordmark */}
              <button
                type="button"
                onClick={() => selectTab('overview')}
                className="flex items-center gap-2.5 sm:gap-3 text-left rounded-full shrink-0 pr-1"
              >
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl md:rounded-full bg-[#23332F] text-[#F6F5F0] flex items-center justify-center shrink-0 shadow-sm">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-[21px] md:text-[25px] font-semibold tracking-tight text-[#23332F] whitespace-nowrap">
                  {t(lang, 'brand')}
                </span>
              </button>

              {/* Center: Desktop Primary Navigation (Product Destinations Only) */}
              <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1 shrink-0">
                {primaryTabs.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectTab(id)}
                      className={`relative px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 whitespace-nowrap transition-colors min-h-[40px] ${
                        active ? 'text-[#F6F5F0]' : 'text-[#57534E] hover:text-[#23332F]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="activeNav"
                          transition={{ duration: 0.25, ease: SOJOURN_EASE }}
                          className="absolute inset-0 rounded-full bg-[#23332F]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="w-4 h-4 relative z-10 shrink-0" aria-hidden="true" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Right inside product pill: Prominent Language Control + Mobile Menu Button */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
                  className="px-3.5 py-2 rounded-full text-sm font-semibold flex items-center gap-2 bg-white border-2 border-[#23332F]/25 hover:border-[#23332F] text-[#23332F] min-h-[44px] whitespace-nowrap shadow-sm transition-colors"
                  aria-label="Switch language"
                >
                  <Globe className="w-4 h-4 text-[#B66B3D] shrink-0" aria-hidden="true" />
                  <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
                </button>

                <button
                  type="button"
                  aria-label={t(lang, 'menuLabel')}
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen((o) => !o)}
                  className="md:hidden px-3 py-2 rounded-full bg-white border border-[#DCE6E6] text-[#23332F] min-h-[48px] min-w-[48px] flex items-center justify-center"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Far-Right Detached Desktop Demo Tools Utility */}
            <div className="relative hidden md:block shrink-0" ref={demoMenuRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={demoMenuOpen}
                onClick={() => setDemoMenuOpen((o) => !o)}
                className={`px-3.5 py-2.5 rounded-full text-xs font-mono font-medium flex items-center gap-1.5 border min-h-[44px] whitespace-nowrap transition-colors ${
                  isDemoTabActive
                    ? 'bg-[#23332F] text-[#F6F5F0] border-[#23332F]'
                    : 'bg-white/90 border-[#DCE6E6] hover:border-[#71858A] text-[#57534E]'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'demoTools')}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>

              {demoMenuOpen && (
                <div
                  role="menu"
                  aria-label={t(lang, 'demoTools')}
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#DCE6E6] shadow-editorial-hover p-1.5 space-y-1 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectTab('ops')}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 min-h-[44px] ${
                      tab === 'ops' ? 'bg-[#DCE6E6]/60 text-[#23332F] font-semibold' : 'text-[#252725] hover:bg-[#F6F5F0]'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'navOps')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectTab('inspector')}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 min-h-[44px] ${
                      tab === 'inspector' ? 'bg-[#DCE6E6]/60 text-[#23332F] font-semibold' : 'text-[#252725] hover:bg-[#F6F5F0]'
                    }`}
                  >
                    <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'navInspector')}</span>
                  </button>
                  <div className="my-1 border-t border-[#DCE6E6]" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={resetting}
                    onClick={() => {
                      setDemoMenuOpen(false);
                      setConfirmResetOpen(true);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 text-[#9F1239] hover:bg-[#FFE4E6]/50 min-h-[44px]"
                  >
                    <RotateCcw className={`w-4 h-4 shrink-0 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{t(lang, 'resetDemo')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Mobile Navigation Drawer (Primary Journey + Separated Demo Tools) */}
          {mobileMenuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="md:hidden mt-2 rounded-2xl bg-white border border-[#DCE6E6] shadow-editorial-hover p-3 space-y-3"
            >
              <div className="space-y-1">
                {primaryTabs.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTab(id)}
                    className={`w-full text-left px-4 py-3 rounded-xl text-base font-medium flex items-center gap-3 min-h-[48px] ${
                      tab === id ? 'bg-[#23332F] text-[#F6F5F0]' : 'text-[#252725] hover:bg-[#F6F5F0]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-[#DCE6E6] space-y-1">
                <p className="px-4 text-xs font-mono uppercase tracking-wider text-[#71858A]">
                  {t(lang, 'demoTools')}
                </p>
                <button
                  type="button"
                  onClick={() => selectTab('ops')}
                  className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-3 min-h-[48px] ${
                    tab === 'ops' ? 'bg-[#DCE6E6] text-[#23332F] font-semibold' : 'text-[#57534E] hover:bg-[#F6F5F0]'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'navOps')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('inspector')}
                  className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-3 min-h-[48px] ${
                    tab === 'inspector' ? 'bg-[#DCE6E6] text-[#23332F] font-semibold' : 'text-[#57534E] hover:bg-[#F6F5F0]'
                  }`}
                >
                  <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'navInspector')}</span>
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConfirmResetOpen(true);
                  }}
                  className="w-full text-left px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-3 text-[#9F1239] hover:bg-[#FFE4E6]/50 min-h-[48px]"
                >
                  <RotateCcw className={`w-4 h-4 shrink-0 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{t(lang, 'resetDemo')}</span>
                </button>
              </div>
            </nav>
          )}
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-4 sm:py-6">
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
                onStartTriage={() => selectTab('triage')}
                onOpenOperator={() => selectTab('operator')}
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

        <ConfirmDialog
          open={confirmResetOpen}
          title="Reset demonstration data?"
          description="This clears simulated referrals, attempts, and audit events and restores the initial facility seed counts."
          confirmLabel="Reset Demo"
          cancelLabel="Cancel"
          tone="danger"
          onConfirm={executeReset}
          onCancel={() => setConfirmResetOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
