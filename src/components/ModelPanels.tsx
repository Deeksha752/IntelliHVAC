import { useMemo } from 'react';
import { Info } from 'lucide-react';
import type {
  HvacReading, ClassMetrics, ShapImportance, ShapExplanation, VentilationIQResult,
} from '@/types';
import { useSettings } from '@/hooks/useSettings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { classNames, formatNumber } from '@/lib/format';
import {
  evaluateFaultModel, evaluateEnergyModel, evaluateComfortModel,
} from '@/lib/mlModels';

// ---------- shared building blocks ----------

function Tile({ label, value, unit, accent = 'text-white' }: { label: string; value: string; unit?: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={classNames('mt-1 text-lg font-bold', accent)}>
        {value}<span className="ml-0.5 text-xs font-normal text-slate-500">{unit}</span>
      </p>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
      <Info size={13} className="mt-0.5 flex-shrink-0" />
      <span>{children}</span>
    </p>
  );
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function ConfusionMatrix({ m }: { m: ClassMetrics }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Confusion Matrix (hold-out)</span>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="pb-2 pr-3 font-medium">Actual \ Predicted</th>
              {m.classes.map((c) => <th key={c} className="pb-2 pr-3 text-right font-medium">{c.replace('_', ' ')}</th>)}
            </tr>
          </thead>
          <tbody>
            {m.confusion.map((row, i) => (
              <tr key={m.classes[i]} className="border-t border-slate-800/60">
                <td className="py-2 pr-3 text-slate-300">{m.classes[i].replace('_', ' ')}</td>
                {row.map((v, j) => (
                  <td key={j} className="py-2 pr-3 text-right">
                    <span className={classNames(
                      'inline-block min-w-[2.5rem] rounded-md px-2 py-0.5 font-semibold',
                      i === j ? 'bg-emerald-500/10 text-emerald-300' : v > 0 ? 'bg-rose-500/10 text-rose-300' : 'text-slate-600',
                    )}>{formatNumber(v)}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PerClassTable({ m }: { m: ClassMetrics }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Per-class Metrics</span>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="pb-2 pr-3 font-medium">Class</th>
              <th className="pb-2 pr-3 text-right font-medium">Precision</th>
              <th className="pb-2 pr-3 text-right font-medium">Recall</th>
              <th className="pb-2 pr-3 text-right font-medium">F1</th>
              <th className="pb-2 text-right font-medium">Support</th>
            </tr>
          </thead>
          <tbody>
            {m.classes.map((c, i) => (
              <tr key={c} className="border-t border-slate-800/60">
                <td className="py-2 pr-3 text-slate-300">{c.replace('_', ' ')}</td>
                <td className="py-2 pr-3 text-right text-slate-200">{pct(m.precision[i])}</td>
                <td className="py-2 pr-3 text-right text-slate-200">{pct(m.recall[i])}</td>
                <td className="py-2 pr-3 text-right font-semibold text-white">{pct(m.f1[i])}</td>
                <td className="py-2 text-right text-slate-400">{formatNumber(m.support[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ShapBars({ items, unit }: { items: ShapImportance[]; unit: string }) {
  const max = Math.max(...items.map((i) => i.meanAbs), 1e-9);
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">SHAP Feature Importance (mean |SHAP|, {unit})</span>
      <div className="mt-3 space-y-2.5">
        {items.map((it) => (
          <div key={it.feature} className="flex items-center gap-3">
            <span className="w-44 flex-shrink-0 text-sm text-slate-300">{it.feature}</span>
            <div className="flex-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-cyan-400" style={{ width: `${(it.meanAbs / max) * 100}%` }} />
              </div>
            </div>
            <span className="w-16 text-right text-xs text-slate-400">{it.meanAbs.toFixed(2)}</span>
            <span className="w-16 text-right text-[11px] text-slate-500">{it.direction === 'increases' ? '↑ raises' : '↓ lowers'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ShapExamples({ items, title }: { items: ShapExplanation[]; title: string }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{title}</span>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        {items.map((ex, i) => (
          <div key={i} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <p className="text-sm font-medium text-slate-200">{ex.label}</p>
            <p className="text-xs text-cyan-400">{ex.outputLabel}</p>
            <p className="mt-1 text-[11px] text-slate-500">Base value {ex.base.toFixed(2)} {ex.unit}</p>
            <div className="mt-2 space-y-1">
              {ex.contributions.slice(0, 5).map((c) => (
                <div key={c.feature} className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{c.feature} <span className="text-slate-600">({c.value.toFixed(1)})</span></span>
                  <span className={c.shap >= 0 ? 'font-semibold text-amber-400' : 'font-semibold text-cyan-400'}>
                    {c.shap >= 0 ? '+' : ''}{c.shap.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- HVAC Monitor: fault classification ----------

export function FaultModelPanel({ readings }: { readings: HvacReading[] }) {
  const r = useMemo(() => evaluateFaultModel(readings), [readings]);
  return (
    <Panel
      title="Fault Classification Model"
      subtitle="Logistic regression · time-ordered 70/30 split · precision, recall, F1 and SHAP explanations"
    >
      {!r.available || !r.metrics ? (
        <Note>{r.reason}</Note>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Tile label="Accuracy" value={pct(r.metrics.accuracy)} />
            <Tile label="Precision (abnormal)" value={pct(r.metrics.precision[1])} />
            <Tile label="Recall (abnormal)" value={pct(r.metrics.recall[1])} />
            <Tile label="F1 (abnormal)" value={pct(r.metrics.f1[1])} accent="text-emerald-400" />
            <Tile label="Test / Train rows" value={`${formatNumber(r.nTest)} / ${formatNumber(r.nTrain)}`} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ConfusionMatrix m={r.metrics} />
            <PerClassTable m={r.metrics} />
          </div>
          <ShapBars items={r.importance} unit="log-odds" />
          <ShapExamples items={r.examples} title="Why the model flagged these readings (SHAP, log-odds)" />
          <Note>
            {r.labelSource} Faults are rare ({r.positivesTest} in the test set), so accuracy is inflated by normal readings; rely on precision, recall and F1 for the abnormal class.
          </Note>
        </div>
      )}
    </Panel>
  );
}

// ---------- EnergyLeak: regression ----------

export function EnergyModelPanel({ readings }: { readings: HvacReading[] }) {
  const r = useMemo(() => evaluateEnergyModel(readings), [readings]);
  return (
    <Panel
      title="Multivariate Energy Model"
      subtitle="Ridge regression on occupancy, weather, indoor conditions, time of day and room · 80/20 time-ordered split"
    >
      {!r.available || !r.metrics ? (
        <Note>{r.reason}</Note>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Tile label="MAE" value={r.metrics.mae.toFixed(1)} unit="kWh" />
            <Tile label="RMSE" value={r.metrics.rmse.toFixed(1)} unit="kWh" />
            <Tile label="R²" value={r.metrics.r2.toFixed(2)} accent="text-emerald-400" />
            <Tile label="MAPE" value={`${r.metrics.mape.toFixed(1)}%`} />
            <Tile label="Test / Train rows" value={`${formatNumber(r.nTest)} / ${formatNumber(r.nTrain)}`} />
          </div>
          <ShapBars items={r.importance} unit="kWh" />
          <ShapExamples items={r.examples} title="Highest-consumption hours in the hold-out set (SHAP, kWh)" />
          <Note>
            Hourly per-reading model trained on normal readings only (flagged faults excluded). SHAP values are exact for linear models; amber values push predicted consumption up, cyan values push it down.
          </Note>
        </div>
      )}
    </Panel>
  );
}

// ---------- ComfortIQ: vote-based comfort prediction ----------

export function ComfortModelPanel({ readings }: { readings: HvacReading[] }) {
  const { settings } = useSettings();
  const r = useMemo(() => evaluateComfortModel(readings, settings), [readings, settings]);
  return (
    <Panel
      title="Comfort Prediction Model"
      subtitle="Predicts occupant thermal-sensation votes from temperature, humidity and air speed · time-ordered 70/30 split"
    >
      {!r.available || !r.metrics ? (
        <Note>{r.reason}</Note>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Tile label="Accuracy" value={pct(r.metrics.accuracy)} accent="text-emerald-400" />
            <Tile label="Macro precision" value={pct(r.metrics.macroPrecision)} />
            <Tile label="Macro recall" value={pct(r.metrics.macroRecall)} />
            <Tile label="Macro F1" value={pct(r.metrics.macroF1)} />
            <Tile label="Vote MAE" value={r.voteMae.toFixed(2)} unit="votes" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <Badge variant="info">Features: {r.features.join(', ')}</Badge>
            <Badge variant="neutral">Rule-based thresholds on same test rows: {pct(r.baselineAccuracy)} accuracy</Badge>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ConfusionMatrix m={r.metrics} />
            <PerClassTable m={r.metrics} />
          </div>
          <ShapBars items={r.importance} unit="votes" />
          <ShapExamples items={r.examples} title="Strongest comfort predictions (SHAP, vote units)" />
          <Note>
            {r.simulatedVotes
              ? 'Votes in the built-in dataset are simulated (generated from temperature, humidity and air speed plus noise), so this demonstrates the pipeline. Upload a CSV with a comfort_vote column (-3 to +3) for real evaluation. '
              : 'Evaluated against the comfort_vote column in the uploaded dataset. '}
            Categories: vote ≥ +1.5 too warm, ≤ -1.5 too cold, otherwise comfortable.
          </Note>
        </div>
      )}
    </Panel>
  );
}

// ---------- VentilationIQ: CO2 analysis and forecast ----------

export function Co2Panel({ ventilation }: { ventilation: VentilationIQResult }) {
  const f = ventilation.forecast;
  const statusAccent = ventilation.ventilationStatus === 'Adequate' ? 'text-emerald-400'
    : ventilation.ventilationStatus === 'Marginal' ? 'text-amber-400' : 'text-rose-400';
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Avg CO₂" value={(ventilation.avgCO2 ?? 0).toFixed(0)} unit="ppm" />
        <Tile label="Peak CO₂" value={(ventilation.peakCO2 ?? 0).toFixed(0)} unit="ppm" />
        <Tile label="Readings > 1,000 ppm" value={`${(ventilation.exceedPct ?? 0).toFixed(1)}%`} />
        <Tile label="Ventilation status" value={ventilation.ventilationStatus} accent={statusAccent} />
      </div>

      {ventilation.warning && <Note>{ventilation.warning}</Note>}

      {ventilation.byRoom && ventilation.byRoom.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">CO₂ by Room</span>
          <div className="mt-3 space-y-2">
            {ventilation.byRoom.slice(0, 6).map((r) => (
              <div key={r.floor} className="flex items-center justify-between text-sm">
                <span className="text-slate-300">{r.floor}</span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">avg {r.avg.toFixed(0)} · peak {r.peak.toFixed(0)} ppm</span>
                  <Badge variant={r.pctAbove1000 >= 20 ? 'danger' : r.pctAbove1000 >= 5 ? 'warning' : 'success'}>
                    {r.pctAbove1000.toFixed(1)}% above 1,000
                  </Badge>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {f && f.available ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">24-hour CO₂ Forecast (building average)</span>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile label="MAE" value={f.mae.toFixed(0)} unit="ppm" />
            <Tile label="RMSE" value={f.rmse.toFixed(0)} unit="ppm" />
            <Tile label="Forecast hours > 1,000" value={`${f.futureAbove1000} / 24`} />
          </div>
          <div className="mt-3">
            <LineChart
              data={f.future.map((p) => ({ label: p.label.slice(6), value: p.predicted }))}
              height={220}
              color="#34d399"
              yFormat={(n) => `${n.toFixed(0)} ppm`}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            MAE and RMSE come from a {f.backtestHours}-hour hold-out back-test. Expected range is about ±{(1.28 * f.rmse).toFixed(0)} ppm (80% band).
          </p>
        </div>
      ) : (
        f && <Note>{f.reason}</Note>
      )}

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
  );
}
