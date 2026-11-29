import type { ReactNode } from 'react';
import { classNames } from '@/lib/format';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const VARIANTS: Record<BadgeVariant, string> = {
  success: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20',
  warning: 'bg-amber-500/10 text-amber-400 ring-amber-500/20',
  danger: 'bg-rose-500/10 text-rose-400 ring-rose-500/20',
  info: 'bg-cyan-500/10 text-cyan-400 ring-cyan-500/20',
  neutral: 'bg-slate-700/40 text-slate-400 ring-slate-600/30',
};

export function Badge({ variant = 'neutral', children }: { variant?: BadgeVariant; children: ReactNode }) {
  return (
    <span className={classNames('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', VARIANTS[variant])}>
      {children}
    </span>
  );
}
