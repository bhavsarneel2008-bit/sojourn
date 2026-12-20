import React, { useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { AuditEvent, Facility, Language, OpsMetrics } from '../types/sojourn';
import { AlertBanner, FreshnessBadge } from './ui/Primitives';

interface Props {
  lang: Language;
  facilities: Facility[];
}

export const OpsDashboard: React.FC<Props> = ({ lang, facilities }) => {
  const [metrics, setMetrics] = useState<OpsMetrics | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [m, a] = await Promise.all([api.getOpsMetrics(), api.getAuditEvents()]);
      setMetrics(m);
      setEvents(a.events);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load metrics');
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <BarChart3 className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
          <h2 className="font-serif text-3xl font-normal tracking-[-0.02em] text-[#111110]">
            {t(lang, 'opsTitle')}
          </h2>
          <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7]/70 border border-[#B45309]/30 text-[#B45309] text-xs font-mono font-semibold uppercase">
            SIMULATED METRICS
          </span>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-4 py-2 rounded-full bg-white border border-[#E5E0D8] hover:bg-[#EFECE6] text-sm font-medium inline-flex items-center gap-2 min-h-[44px]"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      {metrics && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Total Requests (Simulated)', value: metrics.totalRequests },
              { label: 'Confirmed Placements (Simulated)', value: metrics.confirmedPlacements },
              { label: 'Verified Arrivals (Simulated)', value: metrics.verifiedArrivals },
              { label: 'Exhausted Referrals (Simulated)', value: metrics.exhaustedReferrals },
              { label: 'Timed-Out Attempts (Simulated)', value: metrics.timedOutAttempts },
              { label: 'Rerouting Success Rate (Simulated)', value: `${metrics.reroutingSuccessRatePercent}%` },
              { label: 'Published Historical Beds', value: metrics.publishedCapacityTotal },
              { label: 'Operator-Verified Available (Sim)', value: metrics.operatorVerifiedAvailableTotal },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl bg-white border border-[#E5E0D8] p-5 shadow-editorial">
                <p className="text-xs font-mono text-[#57534E]">{card.label}</p>
                <p className="text-3xl font-mono font-bold text-[#111110] mt-1.5 tabular-nums">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-3 shadow-editorial">
              <h3 className="text-base font-semibold text-[#111110]">Rejections by Reason (Simulated)</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {Object.entries(metrics.rejectionsByReason).map(([reason, count]) => (
                  <div key={reason} className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-3 flex justify-between">
                    <span className="text-[#57534E] font-mono text-xs">{reason}</span>
                    <span className="font-mono font-bold text-[#9F1239] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-3 shadow-editorial">
              <h3 className="text-base font-semibold text-[#111110]">
                Facility Freshness Distribution (App Thresholds)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {Object.entries(metrics.facilityFreshnessCounts).map(([status, count]) => (
                  <div key={status} className="rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-3 flex justify-between">
                    <span className="text-[#57534E] font-mono text-xs">{status}</span>
                    <span className="font-mono font-bold text-[#B45309] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Facility Integrity Table */}
      <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 overflow-x-auto shadow-editorial">
        <h3 className="text-base font-semibold text-[#111110] mb-3">
          Sourced AIIMS &amp; DUSIB Facility Cluster (Published Historical vs. Simulated Verified)
        </h3>
        <table className="w-full text-left text-sm">
          <thead className="text-[#57534E] font-mono text-xs border-b border-[#E5E0D8]">
            <tr>
              <th className="py-2.5 pr-4">Facility</th>
              <th className="py-2.5 pr-4">Source Date</th>
              <th className="py-2.5 pr-4">Published Cap</th>
              <th className="py-2.5 pr-4">Verified (Sim)</th>
              <th className="py-2.5 pr-4">Freshness</th>
              <th className="py-2.5">Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E0D8]">
            {facilities.map((f) => (
              <tr key={f.facilityId}>
                <td className="py-3 pr-4 font-medium text-[#111110]">
                  {lang === 'hi' ? f.nameHi : f.nameEn}
                </td>
                <td className="py-3 pr-4 font-mono text-[#57534E]">{f.sourceDate}</td>
                <td className="py-3 pr-4 font-mono text-[#111110] tabular-nums">{f.publishedCapacity}</td>
                <td className="py-3 pr-4 font-mono text-[#0F766E] font-semibold tabular-nums">
                  {f.verifiedAvailableBeds}
                </td>
                <td className="py-3 pr-4">
                  <FreshnessBadge freshness={f.freshnessStatus} />
                </td>
                <td className="py-3 font-mono text-xs text-[#57534E]">{f.operationalMode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Vertical Audit Timeline */}
      <div className="rounded-2xl bg-white border border-[#E5E0D8] p-6 space-y-4 shadow-editorial">
        <h3 className="text-base font-semibold text-[#111110]">Audit Events Timeline (Privacy-Minimised)</h3>
        {events.length === 0 ? (
          <p className="text-sm text-[#57534E] py-4">
            No audit events recorded yet. Submit a referral to inspect live transitions.
          </p>
        ) : (
          <div className="relative pl-5 space-y-3 max-h-96 overflow-y-auto">
            <div aria-hidden="true" className="absolute left-[7px] top-2 bottom-2 w-px bg-[#E5E0D8]" />
            {events.map((ev) => (
              <div key={ev.eventId} className="relative rounded-xl bg-[#F7F5F0] border border-[#E5E0D8] p-3.5 text-sm">
                <span aria-hidden="true" className="absolute -left-[18px] top-4 w-2.5 h-2.5 rounded-full bg-[#B45309]" />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-[#B45309]">{ev.eventType}</span>
                  <span className="font-mono text-xs text-[#57534E]">{ev.timestamp}</span>
                </div>
                <p className="text-[#111110] mt-1">{ev.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
