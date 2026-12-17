import React, { useEffect, useState } from 'react';
import { Cpu, Database, RefreshCw, Shield } from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { InspectorPayload, Language } from '../types/sojourn';
import { AlertBanner } from './ui/Primitives';

interface Props {
  lang: Language;
}

export const AwsInspector: React.FC<Props> = ({ lang }) => {
  const [data, setData] = useState<InspectorPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await api.getInspector();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load execution traces');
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
          <Cpu className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
          <h2 className="font-serif text-3xl font-normal tracking-[-0.02em] text-[#111110]">
            {t(lang, 'inspectorTitle')}
          </h2>
          <span className="px-2.5 py-1 rounded-full bg-[#141413] border border-[#262624] text-[#F7F5F0] text-xs font-mono">
            LOCAL EXECUTION TRACE (NOT AWS INSPECTOR SERVICE)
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

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#141413] border border-[#262624] p-5 text-[#F7F5F0]">
              <p className="text-xs font-mono uppercase text-stone-400">Runtime Adapter</p>
              <p className="text-sm font-mono text-amber-300 mt-1.5 break-all">{data.executionMode}</p>
            </div>
            <div className="rounded-2xl bg-[#141413] border border-[#262624] p-5 text-[#F7F5F0]">
              <p className="text-xs font-mono uppercase text-stone-400">Policy Engine</p>
              <p className="text-sm font-mono text-teal-300 mt-1.5">{data.cedarEngine}</p>
            </div>
            <div className="rounded-2xl bg-[#141413] border border-[#262624] p-5 text-[#F7F5F0]">
              <p className="text-xs font-mono uppercase text-stone-400">DynamoDB Tables</p>
              <p className="text-sm font-mono text-stone-200 mt-1.5">{data.tables.join(', ')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#141413] border border-[#262624] p-5 space-y-3 text-[#F7F5F0]">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-teal-400" aria-hidden="true" />
                <h3 className="text-base font-semibold">
                  Cedar Policy Evaluations ({data.cedarEvaluations.length})
                </h3>
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {data.cedarEvaluations.length === 0 ? (
                  <p className="text-sm text-stone-400">Submit a referral or operator action to inspect live Cedar traces.</p>
                ) : (
                  data.cedarEvaluations.map((ev) => (
                    <div key={ev.eventId} className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5 text-xs font-mono space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-stone-200">{ev.cedarTrace?.action}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            ev.cedarTrace?.decision === 'ALLOW'
                              ? 'bg-[#0F766E]/30 text-teal-200'
                              : 'bg-[#9F1239]/30 text-rose-200'
                          }`}
                        >
                          {ev.cedarTrace?.decision}
                        </span>
                      </div>
                      <p className="text-stone-400">Principal: {ev.cedarTrace?.principal}</p>
                      <p className="text-stone-400">Resource: {ev.cedarTrace?.resource}</p>
                      <p className="text-amber-300">
                        Policies: {ev.cedarTrace?.determiningPolicies.join(', ') || 'none (default deny)'}
                      </p>
                      {ev.cedarTrace?.errors && ev.cedarTrace.errors.length > 0 && (
                        <p className="text-rose-400">Errors: {ev.cedarTrace.errors.join('; ')}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#141413] border border-[#262624] p-5 space-y-3 text-[#F7F5F0]">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-amber-400" aria-hidden="true" />
                <h3 className="text-base font-semibold">
                  DynamoDB Operations &amp; Transactions ({data.dynamodbOperations.length})
                </h3>
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {data.dynamodbOperations.length === 0 ? (
                  <p className="text-sm text-stone-400">No DynamoDB operations recorded yet.</p>
                ) : (
                  data.dynamodbOperations.map((ev) => (
                    <div key={ev.eventId} className="rounded-xl bg-[#1C1C1A] border border-[#262624] p-3.5 text-xs font-mono space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-300">{ev.dbOperation}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            ev.dbOutcome === 'CONFLICT'
                              ? 'bg-[#9F1239]/30 text-rose-200'
                              : 'bg-[#0F766E]/30 text-teal-200'
                          }`}
                        >
                          {ev.dbOutcome}
                        </span>
                      </div>
                      <p className="text-stone-300 font-sans">{ev.summary}</p>
                      <p className="text-stone-500">{ev.timestamp}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
