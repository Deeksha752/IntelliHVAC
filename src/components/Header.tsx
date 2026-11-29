import { useState, useEffect } from 'react';
import { Menu, X, Bell, Calendar, Activity, LogOut, Home as HomeIcon } from 'lucide-react';
import type { ViewId } from '@/types';
import type { User } from '@/hooks/useAuth';
import { LogoMark } from '@/components/Logo';
import { BuildingSelector } from '@/components/BuildingSelector';
import { NAV_SECTIONS } from './Sidebar';
import { classNames } from '@/lib/format';

interface MobileNavProps {
  active: ViewId | 'home';
  onNavigate: (v: ViewId) => void;
  onGoHome: () => void;
  alertCount: number;
  anomalyCount: number;
}

export function MobileNav({ active, onNavigate, onGoHome, alertCount, anomalyCount }: MobileNavProps) {
  const [open, setOpen] = useState(false);

  const navItems = NAV_SECTIONS.flatMap((s) => s.items);

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-800/80 bg-[#0c121f] px-4 lg:hidden">
        <div className="flex items-center gap-2">
          <LogoMark size={28} iconOnly />
          <span className="text-sm font-bold text-white">IntelliHVAC</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onGoHome} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"><HomeIcon size={18} /></button>
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"><Menu size={20} /></button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-[#0c121f] shadow-xl border-r border-slate-800">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <span className="text-sm font-bold text-white">Navigation</span>
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"><X size={18} /></button>
            </div>
            <nav className="space-y-1 p-3">
              <button onClick={() => { onGoHome(); setOpen(false); }} className={classNames('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', active === 'home' ? 'bg-cyan-500/10 text-cyan-400' : 'text-slate-400 hover:bg-slate-800/50')}>
                <HomeIcon size={17} /><span className="text-sm font-medium">Home</span>
              </button>
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => { onNavigate(item.id); setOpen(false); }}
                  className={classNames('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', active === item.id ? 'bg-cyan-500/10 text-cyan-400' : 'text-slate-400 hover:bg-slate-800/50')}
                >
                  <item.icon size={17} />
                  <span className="flex-1 text-sm font-medium">{item.label}</span>
                  {item.badge === 'anomaly' && anomalyCount > 0 && <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">{anomalyCount}</span>}
                  {item.badge === 'alert' && alertCount > 0 && <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">{alertCount}</span>}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

interface HeaderProps {
  title: string;
  subtitle: string;
  user: User;
  alertCount: number;
  onNavigate: (v: ViewId) => void;
  onLogout: () => void;
}

export function Header({ title, subtitle, user, alertCount, onNavigate, onLogout }: HeaderProps) {
  const [liveTime, setLiveTime] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const update = () => setLiveTime(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex flex-col gap-3 border-b border-slate-800/80 bg-[#0c121f]/95 px-6 py-4 backdrop-blur lg:flex-row lg:items-center lg:justify-between">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-white">{title}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
      </div>
      <div className="flex items-center gap-3">
        <BuildingSelector compact />
        <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 sm:flex">
          <Activity size={15} className="text-emerald-400 live-dot" />
          <span className="text-sm font-medium text-slate-300">Live</span>
          <span className="text-sm text-slate-500 tabular-nums">{liveTime}</span>
        </div>
        <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 sm:flex">
          <Calendar size={15} className="text-slate-500" />
          <span className="text-sm text-slate-400">{today}</span>
        </div>
        <button onClick={() => onNavigate('alerts')} className="relative rounded-lg border border-slate-800 bg-slate-900/60 p-2 text-slate-400 hover:bg-slate-800">
          <Bell size={18} />
          {alertCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">{alertCount}</span>}
        </button>
        <div className="relative">
          <button onClick={() => setMenuOpen((o) => !o)} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 py-1.5 pl-1.5 pr-3 hover:bg-slate-800">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-cyan-500 to-blue-600 text-xs font-bold text-white">{initials}</div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-slate-200">{user.name}</p>
              <p className="text-[10px] text-slate-500">{user.role}</p>
            </div>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-slate-800 bg-slate-900 p-2 shadow-xl">
                <div className="border-b border-slate-800 px-3 py-2">
                  <p className="text-sm font-semibold text-white">{user.name}</p>
                  <p className="text-xs text-slate-500">{user.email}</p>
                </div>
                <button onClick={() => { onLogout(); setMenuOpen(false); }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-rose-400">
                  <LogOut size={15} /> Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
