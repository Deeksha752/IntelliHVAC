import { useMemo, useState } from 'react';
import {
  Stethoscope, Thermometer, Zap, Wind, Brain, AlertTriangle, Check, X,
  TrendingUp, Wrench, Activity, ShieldCheck, Info, ArrowLeft, ArrowRight,
} from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { ViewId, ModuleCapability, CrossModuleInsight } from '@/types';
import { useSettings } from '@/hooks/useSettings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { formatKwh, formatNumber, classNames } from '@/lib/format';
import { FaultModelPanel, EnergyModelPanel, ComfortModelPanel, Co2Panel } from '@/components/ModelPanels';
import {
  assessCapabilities, runHvacDoctor, runComfortIQ, runEnergyLeak, runVentilationIQ,
  generateCrossModuleInsights,
} from '@/lib/intelligence';

interface HvacIntelligenceProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

type ModuleId = 'hvac-doctor' | 'comfortiq' | 'energyleak' | 'ventilationiq' | 'cross-module';

interface ModuleCardMeta {
  id: ModuleId;
  name: string;
  subtitle: string;
  description: string;
  icon: typeof Stethoscope;
  accent: string;
  iconColor: string;
  ring: string;
}

const MODULE_CARDS: ModuleCardMeta[] = [
  {
    id: 'hvac-doctor',
    name: 'HVAC Monitor',
    subtitle: 'Fault Detection & Equipment Health',
    description: 'Detect abnormal operating conditions, anomaly scores, and maintenance alerts using statistical outlier analysis and sensor error detection.',
    icon: Stethoscope,
    accent: 'text-rose-400 bg-rose-500/10',
    iconColor: 'text-rose-400',
    ring: 'ring-rose-500/20',
  },
  {
    id: 'comfortiq',
    name: 'ComfortIQ',
    subtitle: 'Thermal Comfort Analysis',
    description: 'Rule-based thermal comfort assessment using temperature, humidity, and a simplified heat index with per-room comfort scoring.',
    icon: Thermometer,
    accent: 'text-amber-400 bg-amber-500/10',
    iconColor: 'text-amber-400',
    ring: 'ring-amber-500/20',
  },
  {
    id: 'energyleak',
    name: 'EnergyLeak',
    subtitle: 'Energy Prediction & Optimization',
    description: 'Linear regression model with out-of-sample evaluation, over-consumption detection, and estimated savings from excess usage.',
    icon: Zap,
    accent: 'text-cyan-400 bg-cyan-500/10',
    iconColor: 'text-cyan-400',
    ring: 'ring-cyan-500/20',
  },
  {
    id: 'ventilationiq',
    name: 'VentilationIQ',
    subtitle: 'Indoor Air Quality & Ventilation',
    description: 'CO₂-based ventilation analysis. Requires a CO₂ column in the dataset; provides occupancy-based guidance as a secondary signal.',
    icon: Wind,
    accent: 'text-emerald-400 bg-emerald-500/10',
    iconColor: 'text-emerald-400',
    ring: 'ring-emerald-500/20',
  },
  {
    id: 'cross-module',
    name: 'Cross-Module Intelligence',
    subtitle: 'Combined Findings Across Modules',
    description: 'Correlated insights that combine findings from multiple modules, prioritized by severity with actionable recommendations.',
    icon: Brain,
    accent: 'text-violet-400 bg-violet-500/10',
    iconColor: 'text-violet-400',
    ring: 'ring-violet-500/20',
  },
];

export function HvacIntelligence({ data, onNavigate }: HvacIntelligenceProps) {
  const { settings } = useSettings();
  const readings = data.readings;
  const [selected, setSelected] = useState<ModuleId | null>(null);

  const capabilities = useMemo(() => assessCapabilities(readings, settings), [readings, settings]);
  const doctor = useMemo(() => runHvacDoctor(readings, settings), [readings, settings]);
  const comfort = useMemo(() => runComfortIQ(readings, settings), [readings, settings]);
  const energy = useMemo(() => runEnergyLeak(readings, settings), [readings, settings]);
  const ventilation = useMemo(() => runVentilationIQ(readings, settings), [readings, settings]);
  const insights = useMemo(
    () => generateCrossModuleInsights(doctor, comfort, energy, ventilation),
    [doctor, comfort, energy, ventilation],
  );

  const capById = useMemo(() => {
    const m = new Map<string, ModuleCapability>();
    for (const c of capabilities) m.set(c.id, c);
    return m;
  }, [capabilities]);

  // ---- Module selection landing page ----
  if (selected === null) {
    return (
      <div className="space-y-5">
        <div className="card-enter rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/60 via-[#0c121f]/80 to-cyan-950/30 p-6">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-cyan-400 live-dot" />
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">HVAC 360 Intelligence</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">AI-Powered HVAC Analytics</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Five intelligence modules analyze the active dataset through a shared processing pipeline.
            Each module checks dataset compatibility and only reports results when the required features are available.
            Select a module below to view its detailed analysis.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {MODULE_CARDS.map((card) => {
            const Icon = card.icon;
            const cap = card.id === 'cross-module' ? null : capById.get(card.id);
            const available = card.id === 'cross-module' ? insights.length > 0 : cap?.available ?? false;
            const statusLabel = card.id === 'cross-module'
              ? `${insights.length} insights`
              : cap?.statusLabel ?? 'Unknown';

            return (
              <button
                key={card.id}
                onClick={() => setSelected(card.id)}
                className="card-enter group flex flex-col items-stretch overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 text-left transition-all hover:border-slate-700/80 hover:bg-slate-900/70 hover:shadow-lg"
              >
                <div className="flex items-start justify-between">
                  <div className={classNames('flex h-12 w-12 items-center justify-center rounded-xl ring-4', card.accent, card.ring)}>
                    <Icon size={22} />
                  </div>
                  <span className={classNames(
                    'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
                    available ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-500',
                  )}>
                    {available ? <Check size={11} /> : <X size={11} />}
                    {statusLabel}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">{card.name}</h3>
                <p className="text-xs font-medium text-slate-500">{card.subtitle}</p>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-400">{card.description}</p>
                <div className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
                  Open module <ArrowRight size={16} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---- Module detail view ----
  const activeCard = MODULE_CARDS.find((c) => c.id === selected)!;

  return (
    <div className="space-y-5">
      {/* Breadcrumb / Back */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSelected(null)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-sm font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
        >
          <ArrowLeft size={15} /> Module Selection
        </button>
        <span className="text-slate-600">/</span>
        <span className="flex items-center gap-1.5 text-sm font-medium text-cyan-400">
          <activeCard.icon size={15} className={activeCard.iconColor} />
          {activeCard.name}
        </span>
      </div>

      {/* Module header */}
      <div className="card-enter rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/60 via-[#0c121f]/80 to-cyan-950/30 p-5">
        <div className="flex items-center gap-3">
          <div className={classNames('flex h-11 w-11 items-center justify-center rounded-xl ring-4', activeCard.accent, activeCard.ring)}>
            <activeCard.icon size={20} />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">{activeCard.name}</h2>
            <p className="text-sm text-slate-400">{activeCard.subtitle}</p>
          </div>
        </div>
      </div>

      {selected === 'hvac-doctor' && (
        <Panel
          title="Fault Detection & Diagnosis"
          subtitle="Abnormal operating conditions, anomaly scores, and maintenance alerts"
          actions={
            <button onClick={() => onNavigate?.('anomalies')} className="flex items-center gap-1 text-sm font-medium text-cyan-400 hover:text-cyan-300">
              Full anomaly view <TrendingUp size={14} />
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-cyan-400" />
                <span className="text-sm font-medium text-slate-300">Equipment Condition</span>
              </div>
              <p className={classNames(
                'mt-2 text-lg font-bold',
                doctor.equipmentCondition === 'normal' ? 'text-emerald-400' :
                doctor.equipmentCondition === 'attention_required' ? 'text-amber-400' : 'text-rose-400',
              )}>
                {doctor.equipmentCondition.replace('_', ' ')}
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <Row label="Avg anomaly score" value={doctor.anomalyScoreAvg.toFixed(1)} />
                <Row label="High severity" value={formatNumber(doctor.highSeverityCount)} />
                <Row label="Total findings" value={formatNumber(doctor.findings.length)} />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                An anomaly indicates an abnormal operating pattern requiring inspection — not a confirmed mechanical fault.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Findings by Room</span>
              {doctor.byFloor.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {doctor.byFloor.slice(0, 5).map((f) => (
                    <div key={f.floor} className="flex items-center gap-3">
                      <span className="w-24 flex-shrink-0 text-sm text-slate-300">{f.floor}</span>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <Badge variant={f.avgScore > 70 ? 'danger' : f.avgScore > 50 ? 'warning' : 'info'}>
                            {f.count} findings
                          </Badge>
                          <span className="text-xs text-slate-500">avg score {f.avgScore.toFixed(0)}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={classNames('h-full rounded-full', f.avgScore > 70 ? 'bg-rose-400' : f.avgScore > 50 ? 'bg-amber-400' : 'bg-cyan-400')}
                            style={{ width: `${Math.min(100, f.avgScore)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 flex h-20 items-center justify-center text-sm text-slate-500">No abnormal conditions detected</div>
              )}
            </div>
          </div>

          {doctor.findings.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-4 font-medium">Room</th>
                    <th className="pb-2 pr-4 font-medium">Date / Time</th>
                    <th className="pb-2 pr-4 font-medium">Category</th>
                    <th className="pb-2 pr-4 font-medium text-right">Score</th>
                    <th className="pb-2 pr-4 font-medium">Severity</th>
                    <th className="pb-2 font-medium">Possible Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {doctor.findings.slice(0, 15).map((f) => (
                    <tr key={f.id} className="border-b border-slate-800/50">
                      <td className="py-2.5 pr-4 font-medium text-slate-200">{f.floor}</td>
                      <td className="py-2.5 pr-4 text-xs text-slate-400">{f.date} {String(f.hour).padStart(2, '0')}:00</td>
                      <td className="py-2.5 pr-4 text-slate-400">{f.category.replace('_', ' ')}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-white">{f.anomalyScore.toFixed(0)}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={f.severity === 'high' ? 'danger' : f.severity === 'medium' ? 'warning' : 'info'}>
                          {f.severity}
                        </Badge>
                      </td>
                      <td className="py-2.5 max-w-sm truncate text-xs text-slate-400">{f.possibleIssue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {doctor.findings.length > 15 && (
                <p className="mt-3 text-center text-xs text-slate-500">
                  Showing 15 of {doctor.findings.length} findings.
                </p>
              )}
            </div>
          )}
        </Panel>
      )}

      {selected === 'hvac-doctor' && <FaultModelPanel readings={readings} />}

      {selected === 'comfortiq' && (
        <Panel
          title="Thermal Comfort Prediction"
          subtitle="Rule-based comfort assessment using temperature, humidity, and heat index"
        >
          {!comfort.available ? (
            <UnavailableNotice
              missing={capabilities.find((c) => c.id === 'comfortiq')?.missingFeatures || []}
              note={comfort.note}
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(['comfortable', 'too_warm', 'too_cold', 'potential_discomfort'] as const).map((cls) => (
                  <div key={cls} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{cls.replace('_', ' ')}</p>
                    <p className={classNames(
                      'mt-1 text-xl font-bold',
                      cls === 'comfortable' ? 'text-emerald-400' :
                      cls === 'too_warm' ? 'text-rose-400' :
                      cls === 'too_cold' ? 'text-cyan-400' : 'text-amber-400',
                    )}>{formatNumber(comfort.classificationCounts[cls] || 0)}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Rooms Needing Attention</span>
                <div className="mt-3 space-y-2">
                  {comfort.worstRooms.map((r) => (
                    <div key={r.floor} className="flex items-center justify-between text-sm">
                      <span className="text-slate-300">{r.floor}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-xs text-slate-500">{r.dominantIssue}</span>
                        <Badge variant={r.avgScore === null ? 'neutral' : r.avgScore >= 80 ? 'success' : r.avgScore >= 60 ? 'warning' : 'danger'}>
                          {r.avgScore !== null ? r.avgScore.toFixed(0) : '—'}
                        </Badge>
                      </span>
                    </div>
                  ))}
                  {comfort.worstRooms.length === 0 && (
                    <p className="text-sm text-slate-500">All rooms within comfort band.</p>
                  )}
                </div>
              </div>

              <p className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                <Info size={13} className="mt-0.5 flex-shrink-0" />
                {comfort.note}
              </p>
            </div>
          )}
        </Panel>
      )}

      {selected === 'comfortiq' && comfort.available && <ComfortModelPanel readings={readings} />}

      {selected === 'energyleak' && (
        <Panel
          title="Energy Prediction & Optimization"
          subtitle="Linear regression model with out-of-sample evaluation and over-consumption analysis"
          actions={
            <button onClick={() => onNavigate?.('forecast')} className="flex items-center gap-1 text-sm font-medium text-cyan-400 hover:text-cyan-300">
              Full forecast <TrendingUp size={14} />
            </button>
          }
        >
          {!energy.available ? (
            <UnavailableNotice note={energy.note} />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <MetricBox label="MAE" value={energy.metrics.mae.toFixed(1)} unit="kWh" />
                <MetricBox label="RMSE" value={energy.metrics.rmse.toFixed(1)} unit="kWh" />
                <MetricBox label="R²" value={energy.metrics.r2.toFixed(2)} />
                <MetricBox label="MAPE" value={`${energy.metrics.mape.toFixed(1)}%`} />
                <MetricBox label="Accuracy" value={`${energy.metrics.accuracy.toFixed(1)}%`} accent="text-emerald-400" />
              </div>

              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Actual vs Predicted (recent days)</span>
                <div className="mt-2">
                  <LineChart
                    data={energy.predictions.map((p) => ({ label: p.date.slice(5), value: p.actualKwh }))}
                    height={220}
                    color="#22d3ee"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Baseline Avg</p>
                  <p className="mt-1 text-lg font-bold text-white">{formatKwh(energy.baselineAvg)}</p>
                  <p className="text-xs text-slate-500">per day</p>
                </div>
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Over-Consumption</p>
                  <p className="mt-1 text-lg font-bold text-rose-400">{formatKwh(energy.totalOverconsumption)}</p>
                  <p className="text-xs text-slate-500">above predicted baseline</p>
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Est. Savings</p>
                  <p className="mt-1 text-lg font-bold text-emerald-400">{formatKwh(energy.estimatedSavingsKwh)}</p>
                  <p className="text-xs text-slate-500">estimated, not confirmed</p>
                </div>
              </div>

              {energy.wastageRooms.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Rooms with Over-Consumption</span>
                  <div className="mt-3 space-y-2">
                    {energy.wastageRooms.slice(0, 5).map((w) => (
                      <div key={w.floor} className="flex items-center justify-between text-sm">
                        <span className="text-slate-300">{w.floor}</span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs text-rose-400">{formatKwh(w.overconsumption)}</span>
                          <Badge variant="warning">{w.pct.toFixed(1)}% over</Badge>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Wrench size={15} className="text-cyan-400" />
                  <span className="text-sm font-semibold text-slate-200">Optimization Recommendations</span>
                </div>
                <ul className="space-y-1.5">
                  {energy.recommendations.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                      <span className="mt-1 h-1 w-1 flex-shrink-0 rounded-full bg-cyan-400" />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-[11px] text-slate-500">{energy.note}</p>
            </div>
          )}
        </Panel>
      )}

      {selected === 'energyleak' && energy.available && <EnergyModelPanel readings={readings} />}

      {selected === 'ventilationiq' && (
        <Panel
          title="Indoor Air Quality & Ventilation"
          subtitle="CO₂-based ventilation analysis"
        >
          {!ventilation.available ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/30 p-4">
                <Wind size={20} className="text-slate-500" />
                <div>
                  <p className="text-sm font-medium text-slate-300">CO₂ data unavailable in the selected dataset</p>
                  <p className="mt-0.5 text-xs text-slate-500">No CO₂ values are generated or assumed.</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Required to Enable VentilationIQ</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-xs text-rose-300">co2</span>
                  <span className="rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 font-mono text-xs text-slate-400">co₂</span>
                  <span className="rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 font-mono text-xs text-slate-400">carbon_dioxide</span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Info size={14} className="text-cyan-400" />
                  <span className="text-sm font-semibold text-slate-200">Guidance</span>
                </div>
                <ul className="space-y-1.5">
                  {ventilation.recommendations.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                      <span className="mt-1 h-1 w-1 flex-shrink-0 rounded-full bg-cyan-400" />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-[11px] text-slate-500">{ventilation.note}</p>
            </div>
          ) : (
            <Co2Panel ventilation={ventilation} />
          )}
        </Panel>
      )}

      {selected === 'cross-module' && (
        <Panel
          title="Cross-Module Intelligence"
          subtitle="Combined findings across multiple modules, prioritized by severity"
          actions={<span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{insights.length} insights</span>}
        >
          {insights.length > 0 ? (
            <div className="space-y-3">
              {insights.map((insight) => (
                <InsightCard key={insight.id} insight={insight} />
              ))}
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center text-sm text-slate-500">
              No cross-module insights detected for the current dataset.
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

// ---- Sub-components ----

function InsightCard({ insight }: { insight: CrossModuleInsight }) {
  return (
    <div className={classNames(
      'rounded-xl border p-4',
      insight.severity === 'high' ? 'border-rose-500/30 bg-rose-500/5' :
      insight.severity === 'medium' ? 'border-amber-500/30 bg-amber-500/5' :
      'border-slate-700 bg-slate-800/30',
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          {insight.severity === 'high' ? <AlertTriangle size={16} className="mt-0.5 text-rose-400" /> :
           insight.severity === 'medium' ? <Activity size={16} className="mt-0.5 text-amber-400" /> :
           <Info size={16} className="mt-0.5 text-slate-400" />}
          <div>
            <h4 className="text-sm font-semibold text-white">{insight.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{insight.description}</p>
          </div>
        </div>
        <Badge variant={insight.severity === 'high' ? 'danger' : insight.severity === 'medium' ? 'warning' : 'info'}>
          {insight.severity}
        </Badge>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-slate-800/60 pt-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Modules:</span>
        {insight.modules.map((m) => (
          <span key={m} className="rounded bg-slate-800/60 px-1.5 py-0.5 text-[10px] text-slate-300">{m}</span>
        ))}
      </div>
      <div className="mt-2 flex items-start gap-2 text-xs text-slate-300">
        <Wrench size={12} className="mt-0.5 flex-shrink-0 text-cyan-400" />
        <span>{insight.recommendation}</span>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-200">{value}</span>
    </div>
  );
}

function MetricBox({ label, value, unit, accent = 'text-white' }: { label: string; value: string; unit?: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={classNames('mt-1 text-lg font-bold', accent)}>{value}<span className="ml-0.5 text-xs font-normal text-slate-500">{unit}</span></p>
    </div>
  );
}

function UnavailableNotice({ missing, note }: { missing?: string[]; note: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/30 p-4">
        <X size={20} className="text-slate-500" />
        <div>
          <p className="text-sm font-medium text-slate-300">Module unavailable for this dataset</p>
          {missing && missing.length > 0 && (
            <p className="mt-0.5 text-xs text-slate-500">Missing: {missing.join(', ')}</p>
          )}
        </div>
      </div>
      <p className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
        <Info size={13} className="mt-0.5 flex-shrink-0" />
        {note}
      </p>
    </div>
  );
}
