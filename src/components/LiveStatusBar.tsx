import { useEffect, useState } from 'react';
import { Activity, Wifi, Cpu, Zap, Thermometer } from 'lucide-react';
import { FLOORS } from '@/data/generator';

interface LiveStatusBarProps {
  totalKwh: number;
  avgTemp: number;
  dataScore: number;
}

export function LiveStatusBar({ totalKwh, avgTemp, dataScore }: LiveStatusBarProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 3000);
    return () => clearInterval(interval);
  }, []);

  const liveLoad = 280 + Math.sin(tick * 0.5) * 40 + (tick % 3) * 5;
  const liveTemp = avgTemp + Math.sin(tick * 0.3) * 0.4;
  const connectedSensors = FLOORS.length * 4;

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-800/80 bg-gradient-to-r from-slate-900/60 to-[#0c121f]/60 px-5 py-3 backdrop-blur-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 live-dot" />
        <span className="text-xs font-semibold text-emerald-400">SYSTEM ONLINE</span>
      </div>

      <div className="hidden h-5 w-px bg-slate-700 sm:block" />

      <div className="flex items-center gap-1.5 text-xs">
        <Cpu size={14} className="text-cyan-400" />
        <span className="text-slate-400">Sensors:</span>
        <span className="font-semibold text-slate-200">{connectedSensors} active</span>
      </div>

      <div className="hidden h-5 w-px bg-slate-700 sm:block" />

      <div className="flex items-center gap-1.5 text-xs">
        <Zap size={14} className="text-amber-400" />
        <span className="text-slate-400">Live load:</span>
        <span className="font-semibold text-amber-400 tabular-nums">{liveLoad.toFixed(0)} kW</span>
      </div>

      <div className="hidden h-5 w-px bg-slate-700 md:block" />

      <div className="flex items-center gap-1.5 text-xs">
        <Thermometer size={14} className="text-cyan-400" />
        <span className="text-slate-400">Avg temp:</span>
        <span className="font-semibold text-cyan-400 tabular-nums">{liveTemp.toFixed(1)}°C</span>
      </div>

      <div className="hidden h-5 w-px bg-slate-700 md:block" />

      <div className="flex items-center gap-1.5 text-xs">
        <Wifi size={14} className="text-emerald-400" />
        <span className="text-slate-400">Data quality:</span>
        <span className="font-semibold text-emerald-400">{dataScore.toFixed(0)}%</span>
      </div>

      <div className="ml-auto hidden items-center gap-1.5 text-xs lg:flex">
        <Activity size={14} className="text-slate-500" />
        <span className="text-slate-500">Updated {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
    </div>
  );
}
