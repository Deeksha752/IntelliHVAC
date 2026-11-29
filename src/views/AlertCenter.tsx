import { useState, useEffect, useCallback } from 'react';
import { Bell, AlertTriangle, CheckCircle2, Clock, XCircle, Filter, RefreshCw } from 'lucide-react';
import type { ViewId, AlertRecord } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { useSettings } from '@/hooks/useSettings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { KpiCard } from '@/components/KpiCard';
import { generateAlerts } from '@/lib/alerts';
import { getAllAlerts, saveAlerts, updateAlertStatus } from '@/lib/db';
import { formatNumber, classNames } from '@/lib/format';

interface AlertCenterProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

const SEVERITY_STYLE: Record<AlertRecord['severity'], { color: string; badge: 'danger' | 'warning' | 'neutral' }> = {
  high: { color: 'text-rose-400', badge: 'danger' },
  medium: { color: 'text-amber-400', badge: 'warning' },
  low: { color: 'text-slate-400', badge: 'neutral' },
};

const TYPE_ICON: Record<AlertRecord['type'], typeof Bell> = {
  high_energy: Zap,
  spike: AlertTriangle,
  unoccupied_hvac: Wind,
  sensor_fault: Thermometer,
  severe_anomaly: AlertTriangle,
  overnight_energy: Moon,
  forecast_high: TrendingUp,
  poor_data_quality: Database,
};

import { Zap, Wind, Thermometer, Moon, TrendingUp, Database } from 'lucide-react';

export function AlertCenter({ data }: AlertCenterProps) {
  const { settings } = useSettings();
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'acknowledged' | 'resolved'>('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const generated = generateAlerts(data.readings, settings);
    const stored = await getAllAlerts();
    const storedIds = new Set(stored.map((a) => a.id));
    const merged = [...stored];
    for (const g of generated) {
      if (!storedIds.has(g.id)) merged.push(g);
    }
    merged.sort((a, b) => (a.status === 'active' ? -1 : 1));
    setAlerts(merged);
    await saveAlerts(merged);
    setLoading(false);
  }, [data.readings, settings]);

  useEffect(() => { load(); }, [load]);

  const handleStatus = async (id: string, status: 'acknowledged' | 'resolved') => {
    await updateAlertStatus(id, status);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const filtered = alerts.filter((a) => filter === 'all' || a.status === filter);
  const activeCount = alerts.filter((a) => a.status === 'active').length;
  const highCount = alerts.filter((a) => a.severity === 'high' && a.status === 'active').length;
  const resolvedCount = alerts.filter((a) => a.status === 'resolved').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total Alerts" value={formatNumber(alerts.length)} icon={<Bell size={20} />} accent="cyan" sublabel="Across all detections" />
        <KpiCard label="Active" value={formatNumber(activeCount)} icon={<AlertTriangle size={20} />} accent="rose" sublabel="Require attention" />
        <KpiCard label="High Severity" value={formatNumber(highCount)} icon={<AlertTriangle size={20} />} accent="amber" sublabel="Critical issues" />
        <KpiCard label="Resolved" value={formatNumber(resolvedCount)} icon={<CheckCircle2 size={20} />} accent="emerald" sublabel="Closed alerts" />
      </div>

      <Panel
        title="Alert Center"
        subtitle="Auto-generated alerts from HVAC data patterns"
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-0.5">
              {(['all', 'active', 'acknowledged', 'resolved'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={classNames('rounded-md px-2.5 py-1 text-xs font-medium capitalize', filter === f ? 'bg-cyan-500/15 text-cyan-400' : 'text-slate-400 hover:text-slate-200')}>{f}</button>
              ))}
            </div>
            <button onClick={load} className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"><RefreshCw size={13} /> Refresh</button>
          </div>
        }
      >
        {loading ? (
          <div className="flex h-32 items-center justify-center text-sm text-slate-400">Loading alerts...</div>
        ) : filtered.length === 0 ? (
          <div className="flex h-32 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <CheckCircle2 size={32} className="text-emerald-400/50" />
            No alerts in this view.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((alert) => {
              const Icon = TYPE_ICON[alert.type] || Bell;
              const sev = SEVERITY_STYLE[alert.severity];
              return (
                <div key={alert.id} className={classNames('rounded-xl border p-4 transition-colors', alert.status === 'active' ? 'border-slate-700/60 bg-slate-900/60' : 'border-slate-800/40 bg-slate-900/20 opacity-70')}>
                  <div className="flex items-start gap-3">
                    <div className={classNames('mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg', sev.color, 'bg-slate-800')}>
                      <Icon size={17} />
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">{alert.title}</h4>
                        <Badge variant={sev.badge}>{alert.severity}</Badge>
                        <Badge variant={alert.status === 'active' ? 'info' : alert.status === 'acknowledged' ? 'warning' : 'success'}>{alert.status}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1"><Clock size={11} /> {alert.detectedAt}</span>
                        <span>Room: {alert.affectedRoom}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-300">{alert.evidence}</p>
                      <div className="mt-1.5 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-xs text-slate-400">
                        <span className="font-medium text-slate-300">Recommended: </span>{alert.recommendedAction}
                      </div>
                      {alert.status === 'active' && (
                        <div className="mt-2 flex gap-2">
                          <button onClick={() => handleStatus(alert.id, 'acknowledged')} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-400 hover:bg-amber-500/20">Acknowledge</button>
                          <button onClick={() => handleStatus(alert.id, 'resolved')} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20">Resolve</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
