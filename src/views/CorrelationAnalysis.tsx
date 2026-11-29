import { useMemo } from 'react';
import { BarChart3, TrendingUp, TrendingDown, Info } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { computeCorrelations } from '@/lib/performance';
import { classNames } from '@/lib/format';

export function CorrelationAnalysis({ data }: { data: AnalyticsDataset }) {
  const correlations = useMemo(() => computeCorrelations(data.readings), [data.readings]);

  const strengthVariant = (s: string): 'success' | 'info' | 'warning' | 'neutral' =>
    s === 'Strong' ? 'success' : s === 'Moderate' ? 'info' : s === 'Weak' ? 'warning' : 'neutral';

  const matrix = useMemo(() => {
    const vars = ['Energy', 'Temperature', 'Occupancy', 'Hour', 'Outdoor', 'Humidity'];
    const map = new Map<string, number>();
    for (const c of correlations) {
      map.set(`${c.varA}-${c.varB}`, c.correlation);
      map.set(`${c.varB}-${c.varA}`, c.correlation);
    }
    return { vars, map };
  }, [correlations]);

  const cellColor = (v: number) => {
    if (Number.isNaN(v)) return 'bg-slate-800/40';
    const intensity = Math.min(1, Math.abs(v));
    if (v > 0) return `bg-emerald-500/${Math.round(intensity * 60)}`;
    return `bg-rose-500/${Math.round(intensity * 60)}`;
  };

  return (
    <div className="space-y-5">
      <Panel title="Correlation Analysis" subtitle="Pearson correlation coefficients between HVAC variables">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-400">
          <Info size={14} className="text-cyan-400" />
          Correlation ranges from -1 (perfect negative) to +1 (perfect positive). Values near 0 indicate no linear relationship.
        </div>

        {/* Correlation matrix heatmap */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="p-2"></th>
                {matrix.vars.map((v) => <th key={v} className="p-2 text-center text-xs font-medium text-slate-400">{v}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.vars.map((rowVar) => (
                <tr key={rowVar}>
                  <td className="p-2 text-xs font-medium text-slate-300">{rowVar}</td>
                  {matrix.vars.map((colVar) => {
                    const val = rowVar === colVar ? 1 : (matrix.map.get(`${rowVar}-${colVar}`) ?? NaN);
                    return (
                      <td key={colVar} className="p-1">
                        <div className={classNames('flex h-12 items-center justify-center rounded-md text-xs font-bold', cellColor(val), Number.isNaN(val) ? 'text-slate-600' : 'text-white')}>
                          {Number.isNaN(val) ? '—' : val.toFixed(2)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500/60" /> Positive</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500/60" /> Negative</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-800/40" /> No data</span>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {correlations.map((c, i) => {
          const isPos = c.direction === 'positive';
          return (
            <Panel key={i} title={`${c.varA} ↔ ${c.varB}`} subtitle={`${c.strength} ${c.direction} correlation`}>
              <div className="flex items-start gap-4">
                <div className={classNames('flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl', isPos ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400')}>
                  {isPos ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
                </div>
                <div className="flex-1">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-2xl font-bold text-white">{c.correlation.toFixed(3)}</span>
                    <Badge variant={strengthVariant(c.strength)}>{c.strength}</Badge>
                  </div>
                  {/* Correlation bar */}
                  <div className="relative mb-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div className="absolute left-1/2 top-0 h-full w-px bg-slate-600" />
                    <div
                      className={classNames('absolute top-0 h-full rounded-full', isPos ? 'bg-emerald-400' : 'bg-rose-400')}
                      style={{ width: `${Math.abs(c.correlation) * 50}%`, left: isPos ? '50%' : `${50 - Math.abs(c.correlation) * 50}%` }}
                    />
                  </div>
                  <p className="text-sm text-slate-400">{c.explanation}</p>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
