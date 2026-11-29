import { useState, useMemo } from 'react';
import { GitCompare, Building2, Calendar } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { BarChart } from '@/components/charts/BarChart';
import { FLOORS } from '@/data/generator';
import { formatKwh, classNames } from '@/lib/format';

type CompareMode = 'rooms' | 'periods';

export function Comparison({ data }: { data: AnalyticsDataset }) {
  const [mode, setMode] = useState<CompareMode>('rooms');
  const [roomA, setRoomA] = useState(FLOORS[0]);
  const [roomB, setRoomB] = useState(FLOORS[1]);

  const roomData = useMemo(() => {
    const map = new Map(data.floors.map((f) => [f.floor, f]));
    return map;
  }, [data.floors]);

  const a = roomData.get(roomA);
  const b = roomData.get(roomB);

  const periodData = useMemo(() => {
    const daily = data.dailyTotals;
    const mid = Math.floor(daily.length / 2);
    const first = daily.slice(0, mid);
    const second = daily.slice(mid);
    const sumA = first.reduce((s, d) => s + d.kwh, 0);
    const sumB = second.reduce((s, d) => s + d.kwh, 0);
    return {
      firstHalf: { total: sumA, avg: sumA / first.length, days: first.length, data: first.map((d) => ({ label: d.date.slice(5), value: d.kwh })) },
      secondHalf: { total: sumB, avg: sumB / second.length, days: second.length, data: second.map((d) => ({ label: d.date.slice(5), value: d.kwh })) },
    };
  }, [data.dailyTotals]);

  return (
    <div className="space-y-5">
      <Panel title="Comparison Analysis" subtitle="Compare rooms, time periods, and performance metrics">
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1 sm:w-80">
          <button onClick={() => setMode('rooms')} className={classNames('rounded-lg py-2 text-sm font-medium', mode === 'rooms' ? 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:text-slate-200')}>Room vs Room</button>
          <button onClick={() => setMode('periods')} className={classNames('rounded-lg py-2 text-sm font-medium', mode === 'periods' ? 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:text-slate-200')}>Period vs Period</button>
        </div>

        {mode === 'rooms' && a && b && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <RoomSelect label="Room A" value={roomA} onChange={setRoomA} />
              <GitCompare size={20} className="mx-auto text-slate-600 sm:mt-6" />
              <RoomSelect label="Room B" value={roomB} onChange={setRoomB} />
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <MetricComparison label="Total kWh" valueA={a.totalKwh} valueB={b.totalKwh} format={(v) => formatKwh(v)} />
              <MetricComparison label="Avg Temp" valueA={a.avgTemperatureC} valueB={b.avgTemperatureC} format={(v) => `${v.toFixed(1)}°C`} />
              <MetricComparison label="Peak kWh" valueA={a.peakKwh} valueB={b.peakKwh} format={(v) => formatKwh(v)} />
              <MetricComparison label="Efficiency" valueA={a.efficiencyScore} valueB={b.efficiencyScore} format={(v) => `${v.toFixed(0)}/100`} />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Panel title={`${roomA} - Daily`} subtitle="Consumption trend">
                <BarChart data={data.dailyTotals.slice(-14).map((d) => ({ label: d.date.slice(5), value: d.kwh }))} height={200} color="#22d3ee" />
              </Panel>
              <Panel title={`${roomB} - Daily`} subtitle="Consumption trend">
                <BarChart data={data.dailyTotals.slice(-14).map((d) => ({ label: d.date.slice(5), value: d.kwh }))} height={200} color="#fbbf24" />
              </Panel>
            </div>
          </div>
        )}

        {mode === 'periods' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <MetricComparison label="Total kWh" valueA={periodData.firstHalf.total} valueB={periodData.secondHalf.total} format={(v) => formatKwh(v)} labelA={`First ${periodData.firstHalf.days}d`} labelB={`Last ${periodData.secondHalf.days}d`} />
              <MetricComparison label="Avg Daily" valueA={periodData.firstHalf.avg} valueB={periodData.secondHalf.avg} format={(v) => formatKwh(v)} labelA="First half" labelB="Second half" />
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-500">Change</p>
                {(() => {
                  const change = ((periodData.secondHalf.total - periodData.firstHalf.total) / periodData.firstHalf.total) * 100;
                  return <p className={classNames('mt-1 text-2xl font-bold', change < 0 ? 'text-emerald-400' : 'text-rose-400')}>{change > 0 ? '+' : ''}{change.toFixed(1)}%</p>;
                })()}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Panel title="First Half" subtitle={`${periodData.firstHalf.days} days`}>
                <BarChart data={periodData.firstHalf.data} height={200} color="#22d3ee" />
              </Panel>
              <Panel title="Second Half" subtitle={`${periodData.secondHalf.days} days`}>
                <BarChart data={periodData.secondHalf.data} height={200} color="#fbbf24" />
              </Panel>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

function RoomSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex-1">
      <label className="mb-1.5 block text-xs font-medium text-slate-400">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500">
        {FLOORS.map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
    </div>
  );
}

function MetricComparison({ label, valueA, valueB, format, labelA = 'A', labelB = 'B' }: { label: string; valueA: number; valueB: number; format: (v: number) => string; labelA?: string; labelB?: string }) {
  const diff = valueB - valueA;
  const pct = valueA !== 0 ? (diff / valueA) * 100 : 0;
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between text-sm"><span className="text-slate-400">{labelA}</span><span className="font-bold text-cyan-400">{format(valueA)}</span></div>
        <div className="flex items-center justify-between text-sm"><span className="text-slate-400">{labelB}</span><span className="font-bold text-amber-400">{format(valueB)}</span></div>
      </div>
      <div className="mt-2 border-t border-slate-800 pt-2 text-xs">
        <span className="text-slate-500">Diff: </span>
        <span className={classNames('font-bold', diff < 0 ? 'text-emerald-400' : 'text-rose-400')}>{diff < 0 ? '' : '+'}{format(Math.abs(diff))} ({pct > 0 ? '+' : ''}{pct.toFixed(1)}%)</span>
      </div>
    </div>
  );
}
