import { useState, useMemo } from 'react';
import {
  Lightbulb, Zap, Thermometer, Users, Calendar, Database, AlertTriangle,
  ArrowRight, TrendingDown, Wrench,
} from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { ViewId, Recommendation } from '@/types';
import { generateRecommendations } from '@/lib/analytics';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { formatKwh, formatNumber, classNames } from '@/lib/format';

interface RecommendationsProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

const CATEGORY_META: Record<Recommendation['category'], { icon: typeof Zap; label: string; color: string }> = {
  wastage: { icon: Zap, label: 'Energy Wastage', color: 'text-amber-400' },
  sensor: { icon: Thermometer, label: 'Sensor Error', color: 'text-rose-400' },
  data_quality: { icon: Database, label: 'Data Quality', color: 'text-cyan-400' },
  occupancy: { icon: Users, label: 'Occupancy', color: 'text-emerald-400' },
  scheduling: { icon: Calendar, label: 'Scheduling', color: 'text-blue-400' },
};

export function Recommendations({ data, onNavigate }: RecommendationsProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const recs = useMemo(() => generateRecommendations(data.readings), [data.readings]);
  const filtered = categoryFilter === 'all' ? recs : recs.filter((r) => r.category === categoryFilter);

  const highCount = recs.filter((r) => r.severity === 'high').length;
  const totalSavings = recs.reduce((a, b) => a + (b.estimatedSavingKwh || 0), 0);
  const categories = Object.keys(CATEGORY_META) as Recommendation['category'][];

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
          label="Active Recommendations"
          value={formatNumber(recs.length)}
          icon={<Lightbulb size={20} />}
          accent="cyan"
          sublabel="Data-driven action items"
        />
        <KpiCard
          label="High Priority"
          value={formatNumber(highCount)}
          icon={<AlertTriangle size={20} />}
          accent="rose"
          sublabel="Require immediate action"
        />
        <KpiCard
          label="Estimated Energy Savings"
          value={formatKwh(totalSavings)}
          icon={<TrendingDown size={20} />}
          accent="emerald"
          sublabel="If all recommendations applied"
        />
        <KpiCard
          label="Categories Covered"
          value={formatNumber(categories.length)}
          icon={<Wrench size={20} />}
          accent="amber"
          sublabel="Wastage, sensors, occupancy, scheduling"
        />
      </div>

      {/* Category filter */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setCategoryFilter('all')}
          className={classNames(
            'rounded-lg border px-4 py-2 text-sm font-medium transition-all',
            categoryFilter === 'all' ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-400' : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          )}
        >
          All ({recs.length})
        </button>
        {categories.map((cat) => {
          const count = recs.filter((r) => r.category === cat).length;
          if (count === 0) return null;
          const meta = CATEGORY_META[cat];
          return (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={classNames(
                'flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-all',
                categoryFilter === cat ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-400' : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              )}
            >
              <meta.icon size={15} className={meta.color} />
              {meta.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Recommendation cards */}
      <div className="space-y-4">
        {filtered.length > 0 ? (
          filtered.map((rec) => {
            const meta = CATEGORY_META[rec.category];
            const Icon = meta.icon;
            return (
              <Panel key={rec.id} title={rec.title}>
                <div className="flex flex-col gap-4 lg:flex-row">
                  <div className="flex items-start gap-3 lg:w-2/3">
                    <div className={classNames(
                      'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg',
                      rec.severity === 'high' ? 'bg-rose-500/10 text-rose-400' :
                      rec.severity === 'medium' ? 'bg-amber-500/10 text-amber-400' :
                      'bg-cyan-500/10 text-cyan-400'
                    )}>
                      <Icon size={20} />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={rec.severity === 'high' ? 'danger' : rec.severity === 'medium' ? 'warning' : 'info'}>
                          {rec.severity} priority
                        </Badge>
                        <Badge variant="neutral">{meta.label}</Badge>
                        <span className="text-xs text-slate-500">Room: <span className="font-medium text-slate-300">{rec.affectedRoom}</span></span>
                      </div>
                      <p className="text-sm text-slate-300">{rec.issue}</p>
                      <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                        <p className="text-xs font-medium text-slate-500">Supporting data</p>
                        <p className="mt-0.5 text-sm text-slate-300">{rec.supportingData}</p>
                      </div>
                      <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2">
                        <Wrench size={14} className="mt-0.5 flex-shrink-0 text-emerald-400" />
                        <div>
                          <p className="text-xs font-medium text-emerald-400">Suggested action</p>
                          <p className="mt-0.5 text-sm text-slate-300">{rec.suggestedAction}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:w-1/3">
                    {rec.estimatedSavingKwh ? (
                      <>
                        <p className="text-xs text-slate-500">Estimated Saving</p>
                        <p className="mt-1 text-2xl font-bold text-emerald-400">{formatKwh(rec.estimatedSavingKwh)}</p>
                        <p className="mt-1 text-xs text-slate-500">per analysis period</p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs text-slate-500">Impact</p>
                        <p className="mt-1 text-lg font-bold text-slate-300">
                          {rec.severity === 'high' ? 'High' : rec.severity === 'medium' ? 'Medium' : 'Low'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">operational improvement</p>
                      </>
                    )}
                  </div>
                </div>
              </Panel>
            );
          })
        ) : (
          <Panel title="No Recommendations">
            <div className="flex h-32 items-center justify-center text-sm text-slate-400">
              No recommendations match the selected category
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
