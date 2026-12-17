import React, { useEffect, useState } from 'react';
import { Cpu, Database, RefreshCw, Shield } from 'lucide-react';
import { api } from '../api/client';
import { t } from '../i18n/translations';
import type { InspectorPayload, Language } from '../types/sojourn';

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
      setError(err instanceof Error ? err.message : 'Failed to load inspector');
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
        <div className="flex items-center gap-3">
          <Cpu className="w-6 h-6 text-amber-400" />
          <h2 className="text-xl font-semibold text-slate-100">{t(lang, 'inspectorTitle')}</h2>
          <span className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono">
            LOCAL EXECUTION TRACE (NOT AWS INSPECTOR SERVICE)
          </span>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-sm flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {error && <div className="p-4 rounded-xl bg-rose-950 border border-rose-700 text-rose-200">{error}</div>}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <p className="text-xs uppercase text-slate-400">Runtime Adapter</p>
              <p className="text-sm font-mono text-amber-300 mt-1 break-all">{data.executionMode}</p>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <p className="text-xs uppercase text-slate-400">Policy Engine</p>
              <p className="text-sm font-mono text-emerald-300 mt-1">{data.cedarEngine}</p>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <p className="text-xs uppercase text-slate-400">DynamoDB Tables</p>
              <p className="text-sm font-mono text-slate-200 mt-1">{data.tables.join(', ')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Cedar Policy Evaluations */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-semibold text-slate-100">
                  Cedar Policy Evaluations ({data.cedarEvaluations.length})
                </h3>
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {data.cedarEvaluations.length === 0 ? (
                  <p className="text-sm text-slate-400">Submit a referral or operator action to inspect live Cedar traces.</p>
                ) : (
                  data.cedarEvaluations.map((ev) => (
                    <div key={ev.eventId} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs font-mono space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">{ev.cedarTrace?.action}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            ev.cedarTrace?.decision === 'ALLOW'
                              ? 'bg-emerald-950 text-emerald-300'
                              : 'bg-rose-950 text-rose-300'
                          }`}
                        >
                          {ev.cedarTrace?.decision}
                        </span>
                      </div>
                      <p className="text-slate-400">Principal: {ev.cedarTrace?.principal}</p>
                      <p className="text-slate-400">Resource: {ev.cedarTrace?.resource}</p>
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

            {/* DynamoDB Operations */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-semibold text-slate-100">
                  DynamoDB Operations & Transactions ({data.dynamodbOperations.length})
                </h3>
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {data.dynamodbOperations.length === 0 ? (
                  <p className="text-sm text-slate-400">No DynamoDB operations recorded yet.</p>
                ) : (
                  data.dynamodbOperations.map((ev) => (
                    <div key={ev.eventId} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs font-mono space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-300">{ev.dbOperation}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            ev.dbOutcome === 'CONFLICT'
                              ? 'bg-rose-950 text-rose-300'
                              : 'bg-emerald-950 text-emerald-300'
                          }`}
                        >
                          {ev.dbOutcome}
                        </span>
                      </div>
                      <p className="text-slate-300 font-sans">{ev.summary}</p>
                      <p className="text-slate-500">{ev.timestamp}</p>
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
