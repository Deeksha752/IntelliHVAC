import type { ReactNode } from 'react';
import { classNames } from '@/lib/format';

interface KpiCardProps {
  label: string;
  value: string;
  unit?: string;
  trend?: { value: string; direction: 'up' | 'down' | 'neutral' };
  icon: ReactNode;
  accent: 'cyan' | 'amber' | 'emerald' | 'rose' | 'slate' | 'blue';
  sublabel?: string;
}

const ACCENT_STYLES: Record<string, { bg: string; text: string; ring: string }> = {
  cyan: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', ring: 'ring-cyan-500/20' },
  amber: { bg: 'bg-amber-500/10', text: 'text-amber-400', ring: 'ring-amber-500/20' },
  emerald: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', ring: 'ring-emerald-500/20' },
  rose: { bg: 'bg-rose-500/10', text: 'text-rose-400', ring: 'ring-rose-500/20' },
  slate: { bg: 'bg-slate-700/40', text: 'text-slate-300', ring: 'ring-slate-600/30' },
  blue: { bg: 'bg-blue-500/10', text: 'text-blue-400', ring: 'ring-blue-500/20' },
};

const TREND_STYLES = {
  up: 'text-emerald-400 bg-emerald-500/10',
  down: 'text-rose-400 bg-rose-500/10',
  neutral: 'text-slate-400 bg-slate-700/40',
};

export function KpiCard({ label, value, unit, trend, icon, accent, sublabel }: KpiCardProps) {
  const s = ACCENT_STYLES[accent];
  return (
    <div className="card-enter rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm transition-all hover:border-slate-700/80 hover:bg-slate-900/60">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-slate-400">{label}</p>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold tracking-tight text-white">{value}</span>
            {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
          </div>
          {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
        </div>
        <div className={classNames('flex h-11 w-11 items-center justify-center rounded-xl ring-4', s.bg, s.text, s.ring)}>
          {icon}
        </div>
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-2">
          <span className={classNames('rounded-md px-2 py-0.5 text-xs font-semibold', TREND_STYLES[trend.direction])}>
            {trend.direction === 'up' && '↑ '}
            {trend.direction === 'down' && '↓ '}
            {trend.value}
          </span>
          <span className="text-xs text-slate-500">vs previous period</span>
        </div>
      )}
    </div>
  );
}
