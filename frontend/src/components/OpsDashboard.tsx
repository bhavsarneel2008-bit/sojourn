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
    <div className="space-y-6 text-[#F4F1EA]">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <BarChart3 className="w-6 h-6 text-amber-400" aria-hidden="true" />
          <h2 className="text-xl font-semibold">{t(lang, 'opsTitle')}</h2>
          <span className="px-2.5 py-1 rounded-md bg-amber-950/80 border border-amber-700 text-amber-200 text-xs font-mono font-semibold uppercase">
            SIMULATED METRICS
          </span>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-3.5 py-2 rounded-xl bg-[#161B22] border border-[#2A313C] hover:bg-slate-800 text-sm flex items-center gap-2 min-h-[44px]"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && <AlertBanner variant="error" message={error} dark />}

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
              <div key={card.label} className="rounded-2xl bg-[#161B22] border border-[#2A313C] p-4">
                <p className="text-sm text-slate-400">{card.label}</p>
                <p className="text-2xl font-mono font-bold text-[#F4F1EA] mt-1 tabular-nums">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#161B22] border border-[#2A313C] p-5 space-y-3">
              <h3 className="text-base font-semibold">Rejections by Reason (Simulated)</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {Object.entries(metrics.rejectionsByReason).map(([reason, count]) => (
                  <div key={reason} className="rounded-xl bg-[#0D1117] border border-[#2A313C] p-3 flex justify-between">
                    <span className="text-slate-300 font-mono">{reason}</span>
                    <span className="font-mono font-bold text-rose-400 tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#161B22] border border-[#2A313C] p-5 space-y-3">
              <h3 className="text-base font-semibold">Facility Freshness Distribution</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {Object.entries(metrics.facilityFreshnessCounts).map(([status, count]) => (
                  <div key={status} className="rounded-xl bg-[#0D1117] border border-[#2A313C] p-3 flex justify-between">
                    <span className="text-slate-300 font-mono">{status}</span>
                    <span className="font-mono font-bold text-amber-400 tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Facility Integrity Table */}
      <div className="rounded-2xl bg-[#161B22] border border-[#2A313C] p-5 overflow-x-auto">
        <h3 className="text-base font-semibold mb-3">
          Sourced AIIMS & DUSIB Facility Cluster (Published Historical vs. Simulated Verified)
        </h3>
        <table className="w-full text-left text-sm">
          <thead className="text-slate-400 border-b border-[#2A313C]">
            <tr>
              <th className="py-2.5 pr-4">Facility</th>
              <th className="py-2.5 pr-4">Source Date</th>
              <th className="py-2.5 pr-4">Published Cap</th>
              <th className="py-2.5 pr-4">Verified (Sim)</th>
              <th className="py-2.5 pr-4">Freshness</th>
              <th className="py-2.5">Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2A313C]/70">
            {facilities.map((f) => (
              <tr key={f.facilityId}>
                <td className="py-3 pr-4 font-medium text-[#F4F1EA]">
                  {lang === 'hi' ? f.nameHi : f.nameEn}
                </td>
                <td className="py-3 pr-4 font-mono text-slate-400">{f.sourceDate}</td>
                <td className="py-3 pr-4 font-mono text-slate-300 tabular-nums">{f.publishedCapacity}</td>
                <td className="py-3 pr-4 font-mono text-teal-300 tabular-nums">{f.verifiedAvailableBeds}</td>
                <td className="py-3 pr-4">
                  <FreshnessBadge freshness={f.freshnessStatus} dark />
                </td>
                <td className="py-3 font-mono text-xs text-slate-400">{f.operationalMode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Event Log */}
      <div className="rounded-2xl bg-[#161B22] border border-[#2A313C] p-5 space-y-3">
        <h3 className="text-base font-semibold">Audit Events (Zero PII)</h3>
        {events.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">No audit events recorded yet. Submit a referral to inspect live transitions.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.eventId} className="rounded-xl bg-[#0D1117] border border-[#2A313C] p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-amber-400">{ev.eventType}</span>
                  <span className="font-mono text-xs text-slate-500">{ev.timestamp}</span>
                </div>
                <p className="text-slate-300 mt-1">{ev.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
