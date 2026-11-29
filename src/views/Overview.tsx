import {
  Zap,
  Database,
  AlertTriangle,
  TrendingUp,
  Building2,
  Thermometer,
  ArrowRight,
  Activity,
  Leaf,
  Target,
  Cpu,
} from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { ViewId } from '@/types';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { BarChart } from '@/components/charts/BarChart';
import { Heatmap } from '@/components/charts/Heatmap';
import { DonutChart } from '@/components/charts/DonutChart';
import { FLOORS } from '@/data/generator';
import { formatKwh, formatNumber, formatDate, classNames } from '@/lib/format';

interface OverviewProps {
  data: AnalyticsDataset;
  onNavigate: (v: ViewId) => void;
}

export function Overview({ data, onNavigate }: OverviewProps) {
  const { quality, anomalies, forecast, floors, dailyTotals, hourlyAverages, heatmapData } = data;
  const totalKwh = dailyTotals.reduce((a, b) => a + b.kwh, 0);
  const avgDaily = totalKwh / Math.max(1, dailyTotals.length);
  const recentDays = dailyTotals.slice(-7);
  const prevDays = dailyTotals.slice(-14, -7);
  const recentSum = recentDays.reduce((a, b) => a + b.kwh, 0);
  const prevSum = prevDays.reduce((a, b) => a + b.kwh, 0);
  const trendPct = prevSum > 0 ? ((recentSum - prevSum) / prevSum) * 100 : 0;
  const trendDir = Math.abs(trendPct) < 1 ? 'neutral' : trendPct > 0 ? 'up' : 'down';

  const last7 = dailyTotals.slice(-7).map((d) => ({ label: formatDate(d.date), value: d.kwh }));
  const hourlyData = hourlyAverages.map((h) => ({ label: `${h.hour}h`, value: h.kwh }));

  const severitySegments = [
    { label: 'High severity', value: anomalies.filter((a) => a.severity === 'high').length, color: '#fb7185' },
    { label: 'Medium severity', value: anomalies.filter((a) => a.severity === 'medium').length, color: '#fbbf24' },
    { label: 'Low severity', value: anomalies.filter((a) => a.severity === 'low').length, color: '#22d3ee' },
  ];

  const topRooms = [...floors]
    .sort((a, b) => b.totalKwh - a.totalKwh)
    .slice(0, 5)
    .map((f) => ({ label: f.floor, value: f.totalKwh }));

  const estimatedSavings = totalKwh * 0.15;
  const co2Saved = estimatedSavings * 0.42;
  const peakReduction = 15 + Math.abs(trendPct) * 0.5;

  return (
    <div className="space-y-5">
      {/* Predictive Control Hero */}
      <div className="card-enter overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/60 via-[#0c121f]/80 to-cyan-950/30 p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-cyan-400 live-dot" />
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Predictive Control Active</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              AI-driven HVAC optimization
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-400">
              Machine learning models analyze historical patterns to forecast energy demand,
              match cooling loads to occupancy, and detect equipment performance dips —
              turning reactive monitoring into predictive control.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <Leaf size={16} className="text-emerald-400" />
                <div>
                  <p className="text-xs text-slate-500">Est. Energy Savings</p>
                  <p className="text-sm font-bold text-emerald-400">{formatKwh(estimatedSavings)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <Target size={16} className="text-cyan-400" />
                <div>
                  <p className="text-xs text-slate-500">Peak Demand Reduction</p>
                  <p className="text-sm font-bold text-cyan-400">{peakReduction.toFixed(0)}%</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <Activity size={16} className="text-amber-400" />
                <div>
                  <p className="text-xs text-slate-500">CO₂ Reduction</p>
                  <p className="text-sm font-bold text-amber-400">{(co2Saved / 1000).toFixed(1)} tons</p>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-3 lg:w-64">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center gap-2">
                <Cpu size={16} className="text-cyan-400" />
                <span className="text-sm font-medium text-slate-300">Model Status</span>
              </div>
              <div className="mt-3 space-y-2">
                <StatusRow label="Forecast model" value="Trained" active />
                <StatusRow label="Anomaly detector" value="Running" active />
                <StatusRow label="Quality monitor" value="Active" active />
              </div>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Forecast accuracy</span>
                <span className="text-lg font-bold text-cyan-400">{forecast.accuracy.toFixed(1)}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${forecast.accuracy}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Within {forecast.mape.toFixed(1)}% MAPE of actual usage</p>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Navigation Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <FeatureCard
          icon={<TrendingUp size={22} />}
          accentColor="from-cyan-500/20 to-blue-500/10"
          iconColor="text-cyan-400 bg-cyan-500/10 ring-cyan-500/20"
          title="Energy Trends"
          description="Analyze electricity consumption patterns over time. Interactive charts with daily, weekly, and monthly views."
          chart={<MiniLineChart data={last7} color="#22d3ee" />}
          badge={null}
          buttonText="View Energy Trends"
          onClick={() => onNavigate('energy-trends')}
        />
        <FeatureCard
          icon={<AlertTriangle size={22} />}
          accentColor="from-rose-500/20 to-orange-500/10"
          iconColor="text-rose-400 bg-rose-500/10 ring-rose-500/20"
          title="Anomaly Detection"
          description="Identify unusual HVAC energy consumption and abnormal operating patterns across all rooms."
          chart={<MiniAnomalyChart anomalies={anomalies} />}
          badge={`${anomalies.length} detected`}
          buttonText="View Anomalies"
          onClick={() => onNavigate('anomalies')}
        />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Energy (30 days)"
          value={formatNumber(totalKwh)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="amber"
          sublabel={`Avg ${formatKwh(avgDaily)} / day`}
          trend={{ value: `${Math.abs(trendPct).toFixed(1)}%`, direction: trendDir as 'up' | 'down' | 'neutral' }}
        />
        <KpiCard
          label="Data Quality Score"
          value={quality.overallScore.toFixed(1)}
          unit="/ 100"
          icon={<Database size={20} />}
          accent="cyan"
          sublabel={`${quality.completeRecords.toLocaleString()} clean records`}
        />
        <KpiCard
          label="Anomalies Detected"
          value={formatNumber(anomalies.length)}
          icon={<AlertTriangle size={20} />}
          accent="rose"
          sublabel={`${anomalies.filter((a) => a.severity === 'high').length} high severity`}
        />
        <KpiCard
          label="Forecast Accuracy"
          value={forecast.accuracy.toFixed(1)}
          unit="%"
          icon={<TrendingUp size={20} />}
          accent="emerald"
          sublabel={`Trend: ${forecast.trend}`}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel
          title="Daily Energy Consumption"
          subtitle="Last 7 days total electricity usage"
          className="lg:col-span-2"
          actions={
            <button
              onClick={() => onNavigate('energy-trends')}
              className="flex items-center gap-1 text-sm font-medium text-cyan-400 hover:text-cyan-300"
            >
              View details <ArrowRight size={14} />
            </button>
          }
        >
          <LineChart data={last7} height={260} color="#22d3ee" />
        </Panel>

        <Panel title="Anomaly Distribution" subtitle="By severity level">
          {anomalies.length > 0 ? (
            <DonutChart
              segments={severitySegments}
              centerValue={formatNumber(anomalies.length)}
              centerLabel="Total anomalies"
            />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">
              No anomalies detected
            </div>
          )}
          <button
            onClick={() => onNavigate('anomalies')}
            className="mt-4 flex w-full items-center justify-center gap-1 rounded-lg border border-slate-800 py-2 text-sm font-medium text-slate-400 hover:bg-slate-800/50"
          >
            Investigate anomalies <ArrowRight size={14} />
          </button>
        </Panel>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel
          title="Average Hourly Consumption"
          subtitle="Cooling load pattern throughout the day"
          className="lg:col-span-2"
        >
          <BarChart data={hourlyData} height={240} color="#22d3ee" />
        </Panel>

        <Panel title="Room Comparison" subtitle="Total consumption by room">
          <BarChart data={topRooms} height={240} horizontal />
        </Panel>
      </div>

      {/* Charts Row 3 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel
          title="Energy Heatmap"
          subtitle="Average kWh by room and hour"
          className="lg:col-span-2"
          actions={
            <button
              onClick={() => onNavigate('floor-analysis')}
              className="flex items-center gap-1 text-sm font-medium text-cyan-400 hover:text-cyan-300"
            >
              Room analysis <ArrowRight size={14} />
            </button>
          }
        >
          <Heatmap data={heatmapData} floors={FLOORS} />
        </Panel>

        <div className="space-y-5">
          <Panel title="7-Day Forecast" subtitle="Predicted daily consumption">
            <div className="space-y-3">
              {forecast.points.slice(0, 4).map((p, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-slate-200">{formatDate(p.date)}</p>
                    <p className="text-xs text-slate-500">{p.confidence.toFixed(0)}% confidence</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">{formatKwh(p.predictedKwh)}</p>
                    <p className="text-xs text-slate-500">{formatKwh(p.lowerBound)} – {formatKwh(p.upperBound)}</p>
                  </div>
                </div>
              ))}
              <button
                onClick={() => onNavigate('forecast')}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-cyan-500/10 py-2 text-sm font-medium text-cyan-400 hover:bg-cyan-500/20"
              >
                Full forecast <ArrowRight size={14} />
              </button>
            </div>
          </Panel>

          <Panel title="Room Efficiency" subtitle="Efficiency scores by room">
            <div className="space-y-2.5">
              {floors.map((f) => (
                <div key={f.floor} className="flex items-center gap-3">
                  <Building2 size={16} className="text-slate-500 flex-shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-400">{f.floor}</span>
                      <Badge variant={f.efficiencyScore >= 80 ? 'success' : f.efficiencyScore >= 60 ? 'warning' : 'danger'}>
                        {f.efficiencyScore.toFixed(0)}
                      </Badge>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={classNames(
                          'h-full rounded-full transition-all',
                          f.efficiencyScore >= 80 ? 'bg-emerald-400' : f.efficiencyScore >= 60 ? 'bg-amber-400' : 'bg-rose-400'
                        )}
                        style={{ width: `${f.efficiencyScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <QuickStat
          icon={<Thermometer size={18} />}
          label="Avg Indoor Temperature"
          value={`${(floors.reduce((a, b) => a + b.avgTemperatureC, 0) / floors.length).toFixed(1)}°C`}
          hint="Across all rooms"
        />
        <QuickStat
          icon={<Zap size={18} />}
          label="Peak Consumption"
          value={formatKwh(Math.max(...floors.map((f) => f.peakKwh)))}
          hint="Single highest reading"
        />
        <QuickStat
          icon={<Database size={18} />}
          label="Records Processed"
          value={formatNumber(quality.totalRecords)}
          hint={`${quality.missingValueCount} missing values found`}
        />
      </div>
    </div>
  );
}

function StatusRow({ label, value, active }: { label: string; value: string; active?: boolean }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="flex items-center gap-1.5 font-medium text-slate-200">
        {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 live-dot" />}
        {value}
      </span>
    </div>
  );
}

function QuickStat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-400">
        {icon}
      </div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-lg font-bold text-white">{value}</p>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  accentColor,
  iconColor,
  title,
  description,
  chart,
  badge,
  buttonText,
  onClick,
}: {
  icon: React.ReactNode;
  accentColor: string;
  iconColor: string;
  title: string;
  description: string;
  chart: React.ReactNode;
  badge: string | null;
  buttonText: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`card-enter group flex flex-col items-stretch overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br ${accentColor} p-5 text-left transition-all hover:border-slate-700/80 hover:shadow-lg`}
    >
      <div className="flex items-start justify-between">
        <div className={`flex h-12 w-12 items-center justify-center rounded-xl ring-4 ${iconColor}`}>
          {icon}
        </div>
        {badge && (
          <span className="rounded-full bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-400 ring-1 ring-rose-500/20">
            {badge}
          </span>
        )}
      </div>
      <h3 className="mt-4 text-lg font-bold text-white">{title}</h3>
      <p className="mt-1 text-sm text-slate-400">{description}</p>
      <div className="mt-3 flex-1">{chart}</div>
      <div className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
        {buttonText}
        <ArrowRight size={16} />
      </div>
    </button>
  );
}

function MiniLineChart({ data, color }: { data: { label: string; value: number }[]; color: string }) {
  if (data.length === 0) return null;
  const w = 300;
  const h = 60;
  const pad = 4;
  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pts = data.map((d, i) => {
    const x = pad + (i / Math.max(1, data.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (d.value - min) / range) * (h - pad * 2);
    return { x, y };
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${h - pad} L ${pts[0].x.toFixed(1)} ${h - pad} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: h }}>
      <defs>
        <linearGradient id={`mini-grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#mini-grad-${color.replace('#', '')})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function MiniAnomalyChart({ anomalies }: { anomalies: import('@/types').Anomaly[] }) {
  const w = 300;
  const h = 60;
  const pad = 6;
  const high = anomalies.filter((a) => a.severity === 'high').length;
  const med = anomalies.filter((a) => a.severity === 'medium').length;
  const low = anomalies.filter((a) => a.severity === 'low').length;
  const maxVal = Math.max(high, med, low, 1);
  const barW = 40;
  const gap = (w - pad * 2 - barW * 3) / 2;
  const bars = [
    { label: 'High', val: high, color: '#fb7185' },
    { label: 'Med', val: med, color: '#fbbf24' },
    { label: 'Low', val: low, color: '#22d3ee' },
  ];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: h }}>
      {bars.map((b, i) => {
        const bh = (b.val / maxVal) * (h - pad * 2 - 14);
        const x = pad + i * (barW + gap);
        const y = h - pad - 14 - bh;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={bh} rx="3" fill={b.color} opacity="0.85" />
            <text x={x + barW / 2} y={h - pad} textAnchor="middle" className="fill-slate-500" fontSize="9">
              {b.label}
            </text>
            <text x={x + barW / 2} y={y - 2} textAnchor="middle" fill={b.color} fontSize="9" fontWeight="bold">
              {b.val}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
