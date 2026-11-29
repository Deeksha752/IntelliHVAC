import { useState, useMemo } from 'react';
import { AlertTriangle, Zap, TrendingDown, TrendingUp, Filter, X, ArrowRight, Clock, Wrench, Activity } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { Anomaly, ViewId } from '@/types';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { LineChart } from '@/components/charts/LineChart';
import { FLOORS } from '@/data/generator';
import { formatKwh, formatNumber, formatDate, classNames } from '@/lib/format';

interface AnomalyDetectionProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

type SeverityFilter = 'all' | 'high' | 'medium' | 'low';
type RoomFilter = 'all' | string;

function getPossibleCause(a: Anomaly): string {
  if (a.severity === 'high') {
    if (a.type === 'spike') return 'Possible equipment malfunction or HVAC running at full capacity during low occupancy';
    return 'Possible sensor failure or HVAC system shutdown';
  }
  if (a.severity === 'medium') {
    if (a.type === 'spike') return 'Sudden occupancy surge or thermostat override';
    return 'Reduced occupancy or scheduled maintenance window';
  }
  if (a.type === 'spike') return 'Minor load variation within tolerance';
  return 'Slight under-consumption, likely normal fluctuation';
}

export function AnomalyDetection({ data, onNavigate }: AnomalyDetectionProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [roomFilter, setRoomFilter] = useState<RoomFilter>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const anomalies = data.anomalies;

  const filtered = useMemo(() => {
    return anomalies.filter((a) => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (roomFilter !== 'all' && a.floor !== roomFilter) return false;
      if (dateFilter && a.date !== dateFilter) return false;
      return true;
    });
  }, [anomalies, severityFilter, roomFilter, dateFilter]);

  const highCount = anomalies.filter((a) => a.severity === 'high').length;
  const mediumCount = anomalies.filter((a) => a.severity === 'medium').length;
  const lowCount = anomalies.filter((a) => a.severity === 'low').length;
  const totalDeviation = anomalies.reduce((a, b) => a + Math.abs(b.deviationPct), 0);
  const avgDeviation = anomalies.length > 0 ? totalDeviation / anomalies.length : 0;

  const byRoomData = FLOORS.map((f) => ({
    label: f,
    value: anomalies.filter((a) => a.floor === f).length,
  })).filter((d) => d.value > 0);

  const byHourData = Array.from({ length: 24 }, (_, h) => ({
    label: `${h}h`,
    value: anomalies.filter((a) => a.hour === h).length,
  })).filter((d) => d.value > 0);

  const typeSegments = [
    { label: 'Spikes (over-consumption)', value: anomalies.filter((a) => a.type === 'spike').length, color: '#fb7185' },
    { label: 'Dips (under-consumption)', value: anomalies.filter((a) => a.type === 'dip').length, color: '#22d3ee' },
  ];

  const availableDates = [...new Set(anomalies.map((a) => a.date))].sort().reverse();

  const timelineData = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const a of anomalies) {
      byDate.set(a.date, (byDate.get(a.date) || 0) + 1);
    }
    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ label: formatDate(date), value: count }));
  }, [anomalies]);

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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Anomalies Detected"
          value={formatNumber(anomalies.length)}
          icon={<AlertTriangle size={20} />}
          accent="rose"
          sublabel="Statistical outliers (Z-score > 2.5)"
        />
        <KpiCard
          label="High Severity"
          value={formatNumber(highCount)}
          icon={<Zap size={20} />}
          accent="rose"
          sublabel="Require immediate attention"
        />
        <KpiCard
          label="Medium + Low Severity"
          value={formatNumber(mediumCount + lowCount)}
          icon={<Activity size={20} />}
          accent="amber"
          sublabel={`${mediumCount} medium, ${lowCount} low`}
        />
        <KpiCard
          label="Average Deviation"
          value={`${avgDeviation.toFixed(0)}%`}
          icon={<TrendingUp size={20} />}
          accent="cyan"
          sublabel="From expected consumption"
        />
      </div>

      {/* Distribution + Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Anomaly Distribution" subtitle="By severity level">
          {anomalies.length > 0 ? (
            <DonutChart
              segments={[
                { label: 'High severity', value: highCount, color: '#fb7185' },
                { label: 'Medium severity', value: mediumCount, color: '#fbbf24' },
                { label: 'Low severity', value: lowCount, color: '#22d3ee' },
              ]}
              centerValue={formatNumber(anomalies.length)}
              centerLabel="Total"
            />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">No anomalies detected</div>
          )}
        </Panel>

        <Panel title="Anomaly Timeline" subtitle="Anomalies detected per day" className="lg:col-span-2">
          {timelineData.length > 0 ? (
            <LineChart data={timelineData} height={240} color="#fb7185" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">No anomalies detected</div>
          )}
        </Panel>
      </div>

      {/* By Room + By Hour */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Anomalies by Room" subtitle="Which rooms have the most issues">
          {byRoomData.length > 0 ? (
            <BarChart data={byRoomData} height={240} color="#fb7185" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">No anomalies detected</div>
          )}
        </Panel>

        <Panel title="Anomalies by Hour" subtitle="When anomalies are most likely to occur">
          {byHourData.length > 0 ? (
            <BarChart data={byHourData} height={240} color="#fbbf24" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">No anomalies detected</div>
          )}
        </Panel>
      </div>

      {/* Anomaly Table with Filters */}
      <Panel
        title="Detected Anomalies"
        subtitle={`${filtered.length} of ${anomalies.length} anomalies — click any row for details`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={14} className="text-slate-500" />
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-500/50"
            >
              <option value="all">All Rooms</option>
              {FLOORS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-500/50"
            >
              <option value="">All Dates</option>
              {availableDates.slice(0, 15).map((d) => (
                <option key={d} value={d}>{formatDate(d)}</option>
              ))}
            </select>
            <div className="flex rounded-lg border border-slate-800 bg-slate-900/60 p-0.5">
              {(['all', 'high', 'medium', 'low'] as SeverityFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setSeverityFilter(f)}
                  className={classNames(
                    'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                    severityFilter === f ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Date / Time</th>
                  <th className="pb-2 pr-4 font-medium">Room</th>
                  <th className="pb-2 pr-4 font-medium text-right">Consumption</th>
                  <th className="pb-2 pr-4 font-medium text-right">Expected</th>
                  <th className="pb-2 pr-4 font-medium text-right">Deviation</th>
                  <th className="pb-2 pr-4 font-medium">Severity</th>
                  <th className="pb-2 font-medium">Possible Cause</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 50).map((a) => {
                  const isSpike = a.deviationPct > 0;
                  const isHigh = a.severity === 'high';
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedAnomaly(a)}
                      className={classNames(
                        'border-b border-slate-800/50 cursor-pointer transition-colors',
                        isHigh ? 'bg-rose-500/5 hover:bg-rose-500/10' : 'hover:bg-slate-800/40'
                      )}
                    >
                      <td className="py-2.5 pr-4 font-medium text-slate-200">
                        {formatDate(a.date)}
                        <span className="ml-1 text-slate-500">{a.hour}:00</span>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-400">{a.floor}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-white">{formatKwh(a.electricityKwh)}</td>
                      <td className="py-2.5 pr-4 text-right text-slate-400">{formatKwh(a.expectedKwh)}</td>
                      <td className="py-2.5 pr-4 text-right">
                        <span className={isSpike ? 'font-semibold text-rose-400' : 'font-semibold text-cyan-400'}>
                          {isSpike ? '+' : ''}{a.deviationPct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={isHigh ? 'danger' : a.severity === 'medium' ? 'warning' : 'info'}>
                          {a.severity}
                        </Badge>
                      </td>
                      <td className="py-2.5 max-w-xs truncate text-xs text-slate-400">
                        {getPossibleCause(a)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length > 50 && (
              <p className="mt-3 text-center text-xs text-slate-500">
                Showing 50 of {filtered.length} anomalies. Use filters to narrow results.
              </p>
            )}
          </div>
        ) : (
          <div className="flex h-48 items-center justify-center text-sm text-slate-500">
            No anomalies match the selected filters
          </div>
        )}
      </Panel>

      {/* Investigation Guide */}
      <Panel title="Investigation Guide" subtitle="How anomalies are detected and what they mean">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <InfoCard
            icon={<TrendingUp size={18} />}
            title="Detection Method"
            text="Anomalies are identified using Z-score statistical analysis. Each reading is compared to the room's historical average for the same hour. Readings with a Z-score above 2.5 are flagged as anomalies."
          />
          <InfoCard
            icon={<Zap size={18} />}
            title="Severity Levels"
            text="High: Z-score > 4 (extreme deviation). Medium: Z-score 3–4. Low: Z-score 2.5–3. High-severity anomalies typically indicate equipment malfunction or major occupancy changes."
          />
          <InfoCard
            icon={<Wrench size={18} />}
            title="Recommended Actions"
            text="High-severity spikes: inspect HVAC equipment immediately. Dips: verify sensor connectivity. Low-severity: monitor for patterns but no immediate action required."
          />
        </div>
      </Panel>

      {/* Detail Modal */}
      {selectedAnomaly && (
        <AnomalyDetailModal
          anomaly={selectedAnomaly}
          onClose={() => setSelectedAnomaly(null)}
        />
      )}
    </div>
  );
}

function AnomalyDetailModal({ anomaly: a, onClose }: { anomaly: Anomaly; onClose: () => void }) {
  const isSpike = a.deviationPct > 0;
  const cause = getPossibleCause(a);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0c121f] p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={classNames(
              'flex h-11 w-11 items-center justify-center rounded-xl ring-4',
              a.severity === 'high' ? 'bg-rose-500/10 text-rose-400 ring-rose-500/20' :
              a.severity === 'medium' ? 'bg-amber-500/10 text-amber-400 ring-amber-500/20' :
              'bg-cyan-500/10 text-cyan-400 ring-cyan-500/20'
            )}>
              {isSpike ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Anomaly Details</h3>
              <p className="text-sm text-slate-500">{a.floor} · {formatDate(a.date)} at {a.hour}:00</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-300">
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <DetailBox label="Actual Consumption" value={formatKwh(a.electricityKwh)} accent="text-white" />
          <DetailBox label="Expected Consumption" value={formatKwh(a.expectedKwh)} accent="text-slate-300" />
          <DetailBox label="Deviation" value={`${isSpike ? '+' : ''}${a.deviationPct.toFixed(1)}%`} accent={isSpike ? 'text-rose-400' : 'text-cyan-400'} />
          <DetailBox label="Severity" value={a.severity} accent={a.severity === 'high' ? 'text-rose-400' : a.severity === 'medium' ? 'text-amber-400' : 'text-cyan-400'} />
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-amber-400" />
            <span className="text-sm font-semibold text-slate-200">Possible Cause</span>
          </div>
          <p className="text-sm text-slate-400">{cause}</p>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Wrench size={16} className="text-cyan-400" />
            <span className="text-sm font-semibold text-slate-200">Recommended Action</span>
          </div>
          <p className="text-sm text-slate-400">
            {a.severity === 'high'
              ? `Inspect HVAC equipment in ${a.floor} immediately. Check for thermostat overrides, equipment faults, or unusual occupancy events around ${a.hour}:00.`
              : a.severity === 'medium'
              ? `Monitor ${a.floor} over the next 24 hours. If the pattern repeats at ${a.hour}:00, schedule a maintenance check.`
              : `Log this event for trend analysis. No immediate action required unless patterns accumulate.`}
          </p>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <Clock size={13} />
          <span>Anomaly ID: {a.id}</span>
          <span className="mx-1">·</span>
          <span>Type: {a.type}</span>
        </div>
      </div>
    </div>
  );
}

function DetailBox({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={classNames('mt-1 text-lg font-bold', accent)}>{value}</p>
    </div>
  );
}

function InfoCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center gap-2 text-slate-200">
        <span className="text-cyan-400">{icon}</span>
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <p className="text-xs leading-relaxed text-slate-400">{text}</p>
    </div>
  );
}
