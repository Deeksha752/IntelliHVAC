import {
  LayoutDashboard, Database, TrendingUp, AlertTriangle, LineChart, Building2,
  Thermometer, Lightbulb, Bell, History, Gauge, Cpu, GitCompare, FileText,
  BarChart3, Settings as SettingsIcon, Home as HomeIcon, LogOut, Wind, Layers,
  User as UserIcon, Brain,
} from 'lucide-react';
import type { ViewId } from '@/types';
import { classNames } from '@/lib/format';
import { LogoMark } from '@/components/Logo';
import type { User } from '@/hooks/useAuth';

interface SidebarProps {
  active: ViewId | 'home';
  onNavigate: (v: ViewId | 'home') => void;
  dataScore: number;
  anomalyCount: number;
  alertCount: number;
  user: User;
  onLogout: () => void;
  onGoHome: () => void;
}

interface NavSection {
  label: string;
  items: { id: ViewId; label: string; icon: typeof LayoutDashboard; badge?: 'anomaly' | 'alert' }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'buildings', label: 'Buildings', icon: Layers },
    ],
  },
  {
    label: 'Monitoring',
    items: [
      { id: 'energy-trends', label: 'Energy Trends', icon: TrendingUp },
      { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle, badge: 'anomaly' },
      { id: 'intelligence', label: 'HVAC 360 Intelligence', icon: Brain },
      { id: 'floor-analysis', label: 'Room Analysis', icon: Building2 },
      { id: 'forecast', label: 'Forecasting', icon: LineChart },
      { id: 'data-quality', label: 'Data Quality', icon: Database },
      { id: 'recommendations', label: 'Recommendations', icon: Lightbulb },
    ],
  },
  {
    label: 'Data & Reports',
    items: [
      { id: 'dataset-library', label: 'Dataset Library', icon: Database },
      { id: 'analysis-history', label: 'Analysis History', icon: History },
      { id: 'report', label: 'Report Export', icon: FileText },
    ],
  },
];

export function Sidebar({ active, onNavigate, dataScore, anomalyCount, alertCount, user, onLogout, onGoHome }: SidebarProps) {
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-800/80 bg-[#0c121f] lg:flex">
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-4">
        <LogoMark size={32} iconOnly />
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight text-white">IntelliHVAC</h1>
          <p className="text-[10px] text-slate-500">Predictive Energy Platform</p>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-3">
        <button
          onClick={onGoHome}
          className={classNames(
            'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
            active === 'home' ? 'bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
          )}
        >
          <span className={classNames('flex h-8 w-8 items-center justify-center rounded-lg', active === 'home' ? 'bg-cyan-500 text-white' : 'bg-slate-800/80 text-slate-500 group-hover:bg-slate-700/80')}>
            <HomeIcon size={17} />
          </span>
          <span className="text-sm font-medium">Home</span>
        </button>

        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-600">{section.label}</p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className={classNames(
                      'group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all',
                      isActive ? 'bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    )}
                  >
                    <span className={classNames('flex h-7 w-7 items-center justify-center rounded-lg', isActive ? 'bg-cyan-500 text-white' : 'bg-slate-800/80 text-slate-500 group-hover:bg-slate-700/80 group-hover:text-slate-300')}>
                      <item.icon size={15} />
                    </span>
                    <span className="flex-1 text-sm font-medium">{item.label}</span>
                    {item.badge === 'anomaly' && anomalyCount > 0 && (
                      <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">{anomalyCount}</span>
                    )}
                    {item.badge === 'alert' && alertCount > 0 && (
                      <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">{alertCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800/80 p-3">
        <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/60 p-2.5">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-xs font-bold text-white">{initials}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-200">{user.name}</p>
            <p className="truncate text-[10px] text-slate-500">{user.role}</p>
          </div>
          <UserIcon size={14} className="flex-shrink-0 text-slate-500" />
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => onNavigate('settings')}
            className={classNames(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-medium transition-colors',
              active === 'settings' ? 'border-cyan-500/40 text-cyan-400' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            )}
          >
            <SettingsIcon size={14} /> Settings
          </button>
          <button
            onClick={onLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-400"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>
    </aside>
  );
}

export { NAV_SECTIONS };
