import { useState, useMemo } from 'react';
import { Save, RotateCcw, Sliders, Zap, TrendingUp, DollarSign, Leaf } from 'lucide-react';
import type { ViewId, AnalysisRecord } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { KpiCard } from '@/components/KpiCard';
import { getCleanReadings, getDailyTotals, forecastEnergy } from '@/lib/analytics';
import { saveAnalysis } from '@/lib/db';
import { formatKwh, formatNumber, classNames } from '@/lib/format';

interface WhatIfProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

interface Scenario {
  name: string;
  tempSetpoint: number;
  occupancyReduction: number; // %
  scheduleOptimization: number; // %
  equipmentEfficiency: number; // %
}

const DEFAULT_SCENARIO: Scenario = {
  name: 'Baseline',
  tempSetpoint: 24,
  occupancyReduction: 0,
  scheduleOptimization: 0,
  equipmentEfficiency: 0,
};

export function WhatIfSimulator({ data }: WhatIfProps) {
  const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO);
  const [saved, setSaved] = useState(false);

  const baseline = useMemo(() => {
    const clean = getCleanReadings(data.readings);
    const daily = getDailyTotals(clean);
    const total = daily.reduce((a, b) => a + b.kwh, 0);
    const avg = total / Math.max(1, daily.length);
    return { total, avg, count: daily.length };
  }, [data.readings]);

  const forecast = useMemo(() => forecastEnergy(data.readings, 7), [data.readings]);

  const simulated = useMemo(() => {
    const tempImpact = (scenario.tempSetpoint - 24) * 0.03; // 3% per degree
    const occImpact = -scenario.occupancyReduction / 100 * 0.15;
    const schedImpact = -scenario.scheduleOptimization / 100 * 0.20;
    const equipImpact = -scenario.equipmentEfficiency / 100 * 0.10;
    const totalReduction = tempImpact + occImpact + schedImpact + equipImpact;
    const newAvg = baseline.avg * (1 + totalReduction);
    const newTotal = newAvg * baseline.count;
    const savings = baseline.total - newTotal;
    const costSavings = savings * 0.12; // $0.12/kWh
    const co2 = savings * 0.42;
    return { totalReduction, newAvg, newTotal, savings, costSavings, co2 };
  }, [scenario, baseline]);

  const handleSave = async () => {
    const rec: AnalysisRecord = {
      id: `whatif-${Date.now()}`,
      name: `What-if: ${scenario.name}`,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      datasetName: 'Current dataset',
      datasetRecordCount: data.readings.length,
      timeRange: '30 days',
      dataQualityScore: data.quality.overallScore,
      missingRecords: data.quality.missingValueCount,
      duplicateRecords: data.quality.duplicateCount,
      invalidRecords: data.quality.inconsistentCount,
      anomalyCount: data.anomalies.length,
      sensorFaultCount: 0,
      forecastModel: 'What-if Simulator',
      forecastAccuracy: forecast.accuracy,
      keyFindings: [
        `Temp setpoint: ${scenario.tempSetpoint}°C`,
        `Occupancy reduction: ${scenario.occupancyReduction}%`,
        `Schedule optimization: ${scenario.scheduleOptimization}%`,
        `Equipment efficiency: ${scenario.equipmentEfficiency}%`,
        `Estimated savings: ${formatKwh(simulated.savings)}`,
      ],
      recommendations: [
        simulated.totalReduction < 0 ? 'Scenario reduces consumption — consider implementing.' : 'Scenario increases consumption.',
      ],
    };
    await saveAnalysis(rec);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const reset = () => setScenario(DEFAULT_SCENARIO);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Baseline Consumption" value={formatKwh(baseline.total)} icon={<Zap size={20} />} accent="amber" sublabel={`${formatKwh(baseline.avg)}/day avg`} />
        <KpiCard label="Simulated Consumption" value={formatKwh(simulated.newTotal)} icon={<TrendingUp size={20} />} accent={simulated.totalReduction < 0 ? 'emerald' : 'rose'} sublabel={`${formatKwh(simulated.newAvg)}/day avg`} />
        <KpiCard label="Estimated Savings" value={formatKwh(Math.abs(simulated.savings))} icon={<DollarSign size={20} />} accent="emerald" sublabel={`$${simulated.costSavings.toFixed(0)} cost savings`} />
        <KpiCard label="CO₂ Reduction" value={`${(simulated.co2 / 1000).toFixed(2)} tons`} icon={<Leaf size={20} />} accent="cyan" sublabel="From efficiency gains" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Controls */}
        <Panel title="Scenario Parameters" subtitle="Adjust variables to simulate outcomes" className="lg:col-span-1">
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-300">Scenario Name</label>
              <input value={scenario.name} onChange={(e) => setScenario({ ...scenario, name: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500" />
            </div>

            <SliderControl label="Temperature Setpoint" value={scenario.tempSetpoint} min={18} max={30} step={0.5} unit="°C" onChange={(v) => setScenario({ ...scenario, tempSetpoint: v })} />
            <SliderControl label="Occupancy-based Control" value={scenario.occupancyReduction} min={0} max={100} step={5} unit="%" onChange={(v) => setScenario({ ...scenario, occupancyReduction: v })} />
            <SliderControl label="Schedule Optimization" value={scenario.scheduleOptimization} min={0} max={100} step={5} unit="%" onChange={(v) => setScenario({ ...scenario, scheduleOptimization: v })} />
            <SliderControl label="Equipment Efficiency Upgrade" value={scenario.equipmentEfficiency} min={0} max={100} step={5} unit="%" onChange={(v) => setScenario({ ...scenario, equipmentEfficiency: v })} />

            <div className="flex gap-2 pt-2">
              <button onClick={handleSave} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500/15 px-4 py-2 text-sm font-medium text-cyan-400 ring-1 ring-cyan-500/20 hover:bg-cyan-500/25">
                <Save size={15} /> {saved ? 'Saved!' : 'Save Scenario'}
              </button>
              <button onClick={reset} className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">
                <RotateCcw size={15} /> Reset
              </button>
            </div>
          </div>
        </Panel>

        {/* Results */}
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Simulation Results" subtitle="Projected impact on energy consumption">
            <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div>
                <p className="text-xs text-slate-500">Overall Change</p>
                <p className={classNames('text-2xl font-bold', simulated.totalReduction < 0 ? 'text-emerald-400' : 'text-rose-400')}>
                  {simulated.totalReduction > 0 ? '+' : ''}{(simulated.totalReduction * 100).toFixed(1)}%
                </p>
              </div>
              <Badge variant={simulated.totalReduction < -5 ? 'success' : simulated.totalReduction < 0 ? 'info' : 'warning'}>
                {simulated.totalReduction < -10 ? 'Excellent' : simulated.totalReduction < 0 ? 'Good' : 'Increased usage'}
              </Badge>
            </div>

            {/* Comparison bar */}
            <div className="space-y-4">
              <ComparisonBar label="Baseline" value={baseline.total} max={baseline.total * 1.2} color="bg-amber-400" />
              <ComparisonBar label="Simulated" value={simulated.newTotal} max={baseline.total * 1.2} color={simulated.totalReduction < 0 ? 'bg-emerald-400' : 'bg-rose-400'} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ImpactStat label="Temp Impact" value={`${((scenario.tempSetpoint - 24) * 3).toFixed(0)}%`} positive={scenario.tempSetpoint <= 24} />
              <ImpactStat label="Occupancy" value={`-${(scenario.occupancyReduction * 0.15).toFixed(0)}%`} positive />
              <ImpactStat label="Schedule" value={`-${(scenario.scheduleOptimization * 0.2).toFixed(0)}%`} positive />
              <ImpactStat label="Equipment" value={`-${(scenario.equipmentEfficiency * 0.1).toFixed(0)}%`} positive />
            </div>
          </Panel>

          <Panel title="7-Day Forecast Under Scenario" subtitle="Projected daily consumption">
            <div className="space-y-2">
              {forecast.points.map((p, i) => {
                const adjusted = p.predictedKwh * (1 + simulated.totalReduction);
                return (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2.5">
                    <span className="text-sm text-slate-300">Day {i + 1}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-slate-500">Original: {formatKwh(p.predictedKwh)}</span>
                      <span className="text-sm font-bold text-white">{formatKwh(adjusted)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function SliderControl({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-sm font-medium text-slate-300">{label}</label>
        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold text-cyan-400">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-full accent-cyan-500" />
    </div>
  );
}

function ComparisonBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = (value / max) * 100;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="text-slate-400">{label}</span>
        <span className="font-bold text-white">{formatKwh(value)}</span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={classNames('h-full rounded-full transition-all duration-500', color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ImpactStat({ label, value, positive }: { label: string; value: string; positive: boolean }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-center">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={classNames('mt-1 text-sm font-bold', positive ? 'text-emerald-400' : 'text-rose-400')}>{value}</p>
    </div>
  );
}
