import { useMemo } from 'react';
import { Gauge, TrendingUp, AlertTriangle, Users, Thermometer, Database, Info } from 'lucide-react';
import type { ViewId } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { useSettings } from '@/hooks/useSettings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { ScoreRing } from '@/components/ScoreRing';
import { computePerformanceScore } from '@/lib/performance';
import { classNames } from '@/lib/format';

const FACTOR_ICONS = [TrendingUp, AlertTriangle, Users, Thermometer, Database];
const FACTOR_COLORS = ['text-cyan-400', 'text-rose-400', 'text-emerald-400', 'text-amber-400', 'text-blue-400'];

export function PerformanceScore({ data }: { data: AnalyticsDataset; onNavigate?: (v: ViewId) => void }) {
  const { settings } = useSettings();
  const score = useMemo(() => computePerformanceScore(data.readings, settings), [data.readings, settings]);

  const categoryColor = score.category === 'Excellent' ? 'success' : score.category === 'Good' ? 'info' : score.category === 'Fair' ? 'warning' : 'danger';

  return (
    <div className="space-y-5">
      {/* Overall score */}
      <Panel title="Building Performance Score" subtitle="Weighted assessment across 5 key factors">
        <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-center lg:gap-10">
          <div className="flex-shrink-0">
            <ScoreRing score={score.overall} size={160} label={score.category} />
          </div>
          <div className="flex-1">
            <div className="mb-3 flex items-center gap-2">
              <Badge variant={categoryColor as 'success' | 'info' | 'warning' | 'danger'}>{score.category}</Badge>
              <span className="text-sm text-slate-400">Overall Score: <span className="font-bold text-white">{score.overall.toFixed(1)}/100</span></span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-400">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-slate-300"><Info size={13} /> Formula</div>
              {score.formula}
            </div>
            <div className="mt-4 space-y-2.5">
              {score.factors.map((f, i) => {
                const Icon = FACTOR_ICONS[i] || Gauge;
                return (
                  <div key={f.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-300"><Icon size={14} className={FACTOR_COLORS[i]} /> {f.name} <span className="text-xs text-slate-500">({(f.weight * 100).toFixed(0)}%)</span></span>
                      <span className="font-bold text-white">{f.score.toFixed(1)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className={classNames('h-full rounded-full transition-all', f.score >= 80 ? 'bg-emerald-400' : f.score >= 60 ? 'bg-amber-400' : 'bg-rose-400')} style={{ width: `${f.score}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>

      {/* Factor breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {score.factors.map((f, i) => {
          const Icon = FACTOR_ICONS[i] || Gauge;
          return (
            <Panel key={f.name} title={f.name} subtitle={`Weight: ${(f.weight * 100).toFixed(0)}% · Contribution: ${f.contribution.toFixed(1)}`}>
              <div className="flex items-start gap-3">
                <div className={classNames('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-slate-800', FACTOR_COLORS[i])}><Icon size={18} /></div>
                <div className="flex-1">
                  <div className="mb-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-white">{f.score.toFixed(1)}</span>
                    <span className="text-xs text-slate-500">/ 100</span>
                  </div>
                  <p className="text-sm text-slate-400">{f.description}</p>
                  <div className="mt-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-3 py-2 text-xs text-cyan-300">
                    <span className="font-medium">Improvement: </span>{f.improvement}
                  </div>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
