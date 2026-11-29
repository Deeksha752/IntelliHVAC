import { useState, useMemo } from 'react';
import { Thermometer, AlertTriangle, Activity, Search, ArrowRight } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { ViewId, SensorError } from '@/types';
import { detectSensorErrors } from '@/lib/analytics';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { BarChart } from '@/components/charts/BarChart';
import { FLOORS } from '@/data/generator';
import { formatNumber, classNames } from '@/lib/format';

interface SensorMonitoringProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

const ERROR_TYPE_LABELS: Record<SensorError['errorType'], string> = {
  unrealistic: 'Unrealistic Value',
  sudden_change: 'Sudden Change',
  stuck: 'Sensor Stuck',
  missing: 'Missing Reading',
  inconsistent: 'Inconsistent',
  abnormal_vs_history: 'Abnormal vs History',
};

export function SensorMonitoring({ data, onNavigate }: SensorMonitoringProps) {
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const errors = useMemo(() => detectSensorErrors(data.readings), [data.readings]);

  const filtered = useMemo(() => {
    return errors.filter((e) => {
      if (floorFilter !== 'all' && e.floor !== floorFilter) return false;
      if (typeFilter !== 'all' && e.errorType !== typeFilter) return false;
      if (search && !`${e.sensorId} ${e.floor} ${e.reason}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [errors, floorFilter, typeFilter, search]);

  const highCount = errors.filter((e) => e.severity === 'high').length;
  const mediumCount = errors.filter((e) => e.severity === 'medium').length;
  const lowCount = errors.filter((e) => e.severity === 'low').length;

  const byFloorData = FLOORS.map((f) => ({
    label: f,
    value: errors.filter((e) => e.floor === f).length,
  }));

  const byTypeData = (Object.keys(ERROR_TYPE_LABELS) as SensorError['errorType'][]).map((t) => ({
    label: ERROR_TYPE_LABELS[t].split(' ')[0],
    value: errors.filter((e) => e.errorType === t).length,
  })).filter((d) => d.value > 0);

  const errorTypes = Object.keys(ERROR_TYPE_LABELS) as SensorError['errorType'][];

  return (
    <div className="space-y-5">
      {onNavigate && (
        <button
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-cyan-400"
        >
          <ArrowRight size={14} className="rotate-180" /> Back to Overview
        </button>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Sensor Anomalies"
          value={formatNumber(errors.length)}
          icon={<AlertTriangle size={20} />}
          accent="rose"
          sublabel="Across all temperature sensors"
        />
        <KpiCard
          label="High Severity"
          value={formatNumber(highCount)}
          icon={<AlertTriangle size={20} />}
          accent="rose"
          sublabel="Require immediate attention"
        />
        <KpiCard
          label="Medium Severity"
          value={formatNumber(mediumCount)}
          icon={<Activity size={20} />}
          accent="amber"
          sublabel="Review recommended"
        />
        <KpiCard
          label="Sensors Monitored"
          value={formatNumber(FLOORS.length * 3)}
          icon={<Thermometer size={20} />}
          accent="cyan"
          sublabel="5 rooms × 3 HVAC units"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Sensor Errors by Room" subtitle="Distribution of anomalies across rooms">
          <BarChart data={byFloorData} height={240} horizontal color="#ef4444" yFormat={(n) => `${n.toFixed(0)}`} />
        </Panel>
        <Panel title="Errors by Type" subtitle="Breakdown of detected error categories">
          {byTypeData.length > 0 ? (
            <BarChart data={byTypeData} height={240} color="#f59e0b" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">No sensor errors detected</div>
          )}
        </Panel>
      </div>

      {/* Filters */}
      <Panel title="Sensor Error Log" subtitle={`${filtered.length} of ${errors.length} anomalies shown`}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-slate-800 bg-slate-900/60 p-0.5">
            <button
              onClick={() => setFloorFilter('all')}
              className={classNames('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', floorFilter === 'all' ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200')}
            >
              All Rooms
            </button>
            {FLOORS.map((f) => (
              <button
                key={f}
                onClick={() => setFloorFilter(f)}
                className={classNames('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', floorFilter === f ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200')}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap rounded-lg border border-slate-800 bg-slate-900/60 p-0.5">
            <button
              onClick={() => setTypeFilter('all')}
              className={classNames('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', typeFilter === 'all' ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200')}
            >
              All Types
            </button>
            {errorTypes.map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={classNames('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', typeFilter === t ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200')}
              >
                {ERROR_TYPE_LABELS[t].split(' ')[0]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-1.5">
            <Search size={14} className="text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sensors..."
              className="bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-600 w-40"
            />
          </div>
        </div>

        {/* Error table */}
        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Sensor ID</th>
                  <th className="pb-2 pr-4 font-medium">Room</th>
                  <th className="pb-2 pr-4 font-medium">Reading</th>
                  <th className="pb-2 pr-4 font-medium">Error Type</th>
                  <th className="pb-2 pr-4 font-medium">Detected</th>
                  <th className="pb-2 pr-4 font-medium">Severity</th>
                  <th className="pb-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 50).map((e) => (
                  <tr key={e.id} className="border-b border-slate-800/50">
                    <td className="py-2.5 pr-4 font-mono text-xs text-cyan-400">{e.sensorId}</td>
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{e.floor}</td>
                    <td className="py-2.5 pr-4 text-slate-300">
                      {e.reading === null ? <span className="text-rose-400">—</span> : `${e.reading.toFixed(1)}°C`}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="text-slate-300">{ERROR_TYPE_LABELS[e.errorType]}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">{e.detectedAt}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={e.severity === 'high' ? 'danger' : e.severity === 'medium' ? 'warning' : 'info'}>
                        {e.severity}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-xs text-slate-400 max-w-xs">{e.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length > 50 && (
              <p className="mt-3 text-center text-xs text-slate-500">Showing 50 of {filtered.length} results — refine filters to see more</p>
            )}
          </div>
        ) : (
          <div className="flex h-32 items-center justify-center text-sm text-slate-400">
            No sensor errors match the current filters
          </div>
        )}
      </Panel>
    </div>
  );
}
