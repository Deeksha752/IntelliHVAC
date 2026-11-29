import {
  LayoutDashboard, TrendingUp, AlertTriangle, Database, Wind, Thermometer,
  Lightbulb, LineChart, Building2, Activity, Zap, BarChart3, Gauge,
  GitCompare, FileText, History, Bell, Settings as SettingsIcon, ArrowRight,
  Sparkles, ShieldCheck, Cpu, Target, Leaf,
} from 'lucide-react';
import type { ViewId } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { User } from '@/hooks/useAuth';
import { LogoMark } from '@/components/Logo';
import { formatKwh, formatNumber, formatDate } from '@/lib/format';

interface HomeProps {
  user: User;
  data: AnalyticsDataset;
  onNavigate: (v: ViewId) => void;
}

interface QuickCard {
  id: ViewId;
  title: string;
  description: string;
  icon: typeof LayoutDashboard;
  accent: string;
  ring: string;
}

const QUICK_CARDS: QuickCard[] = [
  { id: 'overview', title: 'Dashboard Overview', description: 'Complete system summary with KPIs, charts, and forecast', icon: LayoutDashboard, accent: 'text-cyan-400 bg-cyan-500/10', ring: 'ring-cyan-500/20' },
  { id: 'energy-trends', title: 'Energy Trends', description: 'Live and historical consumption analysis with wastage detection', icon: TrendingUp, accent: 'text-emerald-400 bg-emerald-500/10', ring: 'ring-emerald-500/20' },
  { id: 'anomalies', title: 'Anomaly Detection', description: 'Z-score fault detection with severity classification', icon: AlertTriangle, accent: 'text-rose-400 bg-rose-500/10', ring: 'ring-rose-500/20' },
  { id: 'forecast', title: 'Energy Forecasting', description: 'Exponential smoothing predictions with confidence bounds', icon: LineChart, accent: 'text-blue-400 bg-blue-500/10', ring: 'ring-blue-500/20' },
  { id: 'data-quality', title: 'Data Quality', description: 'Assess, clean, and export validated sensor data', icon: Database, accent: 'text-amber-400 bg-amber-500/10', ring: 'ring-amber-500/20' },
  { id: 'sensor-monitoring', title: 'Sensor Monitoring', description: 'Temperature sensor health and error detection', icon: Thermometer, accent: 'text-sky-400 bg-sky-500/10', ring: 'ring-sky-500/20' },
  { id: 'floor-analysis', title: 'Room Analysis', description: 'Room-wise breakdown with occupancy wastage analysis', icon: Building2, accent: 'text-violet-400 bg-violet-500/10', ring: 'ring-violet-500/20' },
  { id: 'recommendations', title: 'Recommendations', description: 'Data-driven actions to reduce energy waste', icon: Lightbulb, accent: 'text-yellow-400 bg-yellow-500/10', ring: 'ring-yellow-500/20' },
];

const TOOLS: QuickCard[] = [
  { id: 'alerts', title: 'Alert Center', description: 'Active alerts and notifications', icon: Bell, accent: 'text-rose-400 bg-rose-500/10', ring: 'ring-rose-500/20' },
  { id: 'performance-score', title: 'Performance Score', description: 'Weighted building efficiency rating', icon: Gauge, accent: 'text-cyan-400 bg-cyan-500/10', ring: 'ring-cyan-500/20' },
  { id: 'correlation', title: 'Correlation Analysis', description: 'Pearson correlation between variables', icon: BarChart3, accent: 'text-emerald-400 bg-emerald-500/10', ring: 'ring-emerald-500/20' },
  { id: 'what-if', title: 'What-if Simulator', description: 'Simulate scenarios and savings', icon: Cpu, accent: 'text-blue-400 bg-blue-500/10', ring: 'ring-blue-500/20' },
  { id: 'comparison', title: 'Comparison', description: 'Compare rooms, periods, and metrics', icon: GitCompare, accent: 'text-violet-400 bg-violet-500/10', ring: 'ring-violet-500/20' },
  { id: 'dataset-library', title: 'Dataset Library', description: 'Upload and manage CSV datasets', icon: Database, accent: 'text-amber-400 bg-amber-500/10', ring: 'ring-amber-500/20' },
  { id: 'analysis-history', title: 'Analysis History', description: 'Saved analyses and reports', icon: History, accent: 'text-slate-300 bg-slate-700/40', ring: 'ring-slate-600/30' },
  { id: 'report', title: 'Report Export', description: 'Generate and export PDF reports', icon: FileText, accent: 'text-sky-400 bg-sky-500/10', ring: 'ring-sky-500/20' },
];

export function Home({ user, data, onNavigate }: HomeProps) {
  const { quality, anomalies, forecast, dailyTotals, floors } = data;
  const totalKwh = dailyTotals.reduce((a, b) => a + b.kwh, 0);
  const avgDaily = totalKwh / Math.max(1, dailyTotals.length);
  const highAnomalies = anomalies.filter((a) => a.severity === 'high').length;
  const estimatedSavings = totalKwh * 0.15;
  const co2Saved = estimatedSavings * 0.42;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user.name.split(' ')[0];

  return (
    <div className="min-h-screen bg-[#0a0f1a]">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#0c121f]/95 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <LogoMark size={36} iconOnly />
          <span className="hidden text-sm font-bold text-white sm:block">IntelliHVAC</span>
        </div>
        <button
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white transition-all hover:from-cyan-400 hover:to-blue-500"
        >
          Open Dashboard <ArrowRight size={15} />
        </button>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Hero welcome */}
        <div className="card-enter relative overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/60 via-[#0c121f]/80 to-cyan-950/30 p-6 sm:p-8">
          <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-cyan-600/10 blur-3xl" />
          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex-1">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-400 live-dot" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">System Online · {floors.length} rooms monitored</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {greeting}, {firstName}
              </h1>
              <p className="mt-2 max-w-xl text-sm text-slate-400 sm:text-base">
                Your HVAC system is being monitored in real time. Here's a snapshot of today's
                building energy performance.
              </p>
              {user.demo && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3 py-1.5 text-xs font-medium text-cyan-400">
                  <Sparkles size={13} /> Demo mode — all features unlocked
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:w-80">
              <HeroStat icon={<Zap size={18} />} label="Total Energy" value={formatKwh(totalKwh)} sub="30 days" accent="text-amber-400" />
              <HeroStat icon={<Activity size={18} />} label="Data Quality" value={`${quality.overallScore.toFixed(0)}%`} sub={`${quality.completeRecords} clean`} accent="text-cyan-400" />
              <HeroStat icon={<AlertTriangle size={18} />} label="Anomalies" value={formatNumber(anomalies.length)} sub={`${highAnomalies} high severity`} accent="text-rose-400" />
              <HeroStat icon={<LineChart size={18} />} label="Forecast Acc." value={`${forecast.accuracy.toFixed(1)}%`} sub={forecast.trend} accent="text-emerald-400" />
            </div>
          </div>
        </div>

        {/* Quick access — main dashboard modules */}
        <section className="mt-8">
          <SectionHeader title="Dashboard Modules" subtitle="Core analytics and monitoring tools" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_CARDS.map((c) => (
              <HomeCard key={c.id} card={c} onClick={() => onNavigate(c.id)} />
            ))}
          </div>
        </section>

        {/* Advanced tools */}
        <section className="mt-8">
          <SectionHeader title="Advanced Tools" subtitle="Data science, reporting, and configuration" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TOOLS.map((c) => (
              <HomeCard key={c.id} card={c} onClick={() => onNavigate(c.id)} />
            ))}
            <HomeCard
              card={{ id: 'settings', title: 'Settings', description: 'Configure detection thresholds', icon: SettingsIcon, accent: 'text-slate-300 bg-slate-700/40', ring: 'ring-slate-600/30' }}
              onClick={() => onNavigate('settings')}
            />
          </div>
        </section>

        {/* Impact summary */}
        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <ImpactCard icon={<Leaf size={20} />} label="Est. Energy Savings" value={formatKwh(estimatedSavings)} sub="15% reduction potential" accent="emerald" />
          <ImpactCard icon={<Target size={20} />} label="Peak Demand Reduction" value={`${(15 + Math.abs((forecast.accuracy - 90) * 0.3)).toFixed(0)}%`} sub="With optimization" accent="cyan" />
          <ImpactCard icon={<Activity size={20} />} label="CO₂ Reduction" value={`${(co2Saved / 1000).toFixed(1)} tons`} sub="Projected annually" accent="amber" />
        </section>

        <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800/60 pt-6 text-xs text-slate-600 sm:flex-row">
          <span>© 2026 IntelliHVAC · Smart HVAC Analytics Platform</span>
          <span>Last data refresh: {formatDate(dailyTotals[dailyTotals.length - 1]?.date || '2025-11-19')}</span>
        </footer>
      </main>
    </div>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      <p className="text-sm text-slate-500">{subtitle}</p>
    </div>
  );
}

function HomeCard({ card, onClick }: { card: QuickCard; onClick: () => void }) {
  const Icon = card.icon;
  return (
    <button
      onClick={onClick}
      className="card-enter group flex flex-col items-start rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 text-left transition-all hover:border-slate-700 hover:bg-slate-900/70 hover:shadow-lg"
    >
      <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl ring-4 ${card.accent} ${card.ring}`}>
        <Icon size={20} />
      </div>
      <h3 className="text-sm font-bold text-white">{card.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{card.description}</p>
      <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
        Open <ArrowRight size={13} />
      </span>
    </button>
  );
}

function HeroStat({ icon, label, value, sub, accent }: { icon: React.ReactNode; label: string; value: string; sub: string; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <div className={`mb-1.5 flex items-center gap-1.5 ${accent}`}>{icon}<span className="text-[11px] font-medium text-slate-400">{label}</span></div>
      <p className="text-lg font-bold text-white">{value}</p>
      <p className="text-[10px] text-slate-500">{sub}</p>
    </div>
  );
}

function ImpactCard({ icon, label, value, sub, accent }: { icon: React.ReactNode; label: string; value: string; sub: string; accent: 'emerald' | 'cyan' | 'amber' }) {
  const colors = { emerald: 'text-emerald-400 bg-emerald-500/10 ring-emerald-500/20', cyan: 'text-cyan-400 bg-cyan-500/10 ring-cyan-500/20', amber: 'text-amber-400 bg-amber-500/10 ring-amber-500/20' };
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
      <div className={`flex h-12 w-12 items-center justify-center rounded-xl ring-4 ${colors[accent]}`}>{icon}</div>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-xl font-bold text-white">{value}</p>
        <p className="text-xs text-slate-500">{sub}</p>
      </div>
    </div>
  );
}
