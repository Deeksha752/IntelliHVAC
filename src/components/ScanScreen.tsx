import { useEffect, useState } from 'react';
import { Wind, Radar, CheckCircle2, Cpu, Radio, Building2 } from 'lucide-react';
import { FLOORS } from '@/data/generator';

interface ScanScreenProps {
  onComplete: () => void;
}

interface RoomScan {
  name: string;
  status: 'pending' | 'scanning' | 'connected';
  sensors: number;
}

export function ScanScreen({ onComplete }: ScanScreenProps) {
  const [phase, setPhase] = useState<'init' | 'scanning' | 'analyzing' | 'done'>('init');
  const [rooms, setRooms] = useState<RoomScan[]>(
    FLOORS.map((f) => ({ name: f, status: 'pending', sensors: 0 }))
  );
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];

    timers.push(setTimeout(() => setPhase('scanning'), 600));

    FLOORS.forEach((room, i) => {
      timers.push(
        setTimeout(() => {
          setRooms((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: 'scanning' } : r)));
        }, 900 + i * 500)
      );
      timers.push(
        setTimeout(() => {
          setRooms((prev) =>
            prev.map((r, idx) =>
              idx === i ? { ...r, status: 'connected', sensors: 3 + Math.floor(Math.random() * 3) } : r
            )
          );
        }, 900 + i * 500 + 350)
      );
    });

    const totalScanTime = 900 + FLOORS.length * 500 + 400;
    timers.push(setTimeout(() => setPhase('analyzing'), totalScanTime));
    timers.push(setTimeout(() => setPhase('done'), totalScanTime + 1200));
    timers.push(setTimeout(() => onComplete(), totalScanTime + 2400));

    const progressInterval = setInterval(() => {
      setProgress((p) => Math.min(100, p + 2.5));
    }, 60);
    timers.push(setTimeout(() => clearInterval(progressInterval), 5000) as unknown as ReturnType<typeof setTimeout>);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(progressInterval);
    };
  }, [onComplete]);

  const connectedCount = rooms.filter((r) => r.status === 'connected').length;
  const totalSensors = rooms.reduce((a, b) => a + b.sensors, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-950">
      <div className="absolute inset-0 overflow-hidden opacity-20">
        <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-cyan-500 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-blue-600 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-lg px-6">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="relative mb-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/30">
              <Wind size={40} className="text-white" />
            </div>
            {phase !== 'done' && (
              <div className="absolute inset-0 animate-ping rounded-2xl border-2 border-cyan-400 opacity-40" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">IntelliHVAC</h1>
          <p className="mt-1 text-sm text-slate-400">Smart HVAC Data Quality, Energy Prediction & Visualization</p>
        </div>

        <div className="rounded-2xl border border-slate-700/50 bg-slate-800/60 p-6 backdrop-blur-sm">
          {phase === 'init' && (
            <div className="flex items-center gap-3 text-slate-300">
              <Cpu size={18} className="animate-pulse text-cyan-400" />
              <span className="text-sm">Initializing HVAC sensor network...</span>
            </div>
          )}

          {(phase === 'scanning' || phase === 'analyzing') && (
            <>
              <div className="mb-4 flex items-center gap-2 text-cyan-400">
                <Radar size={18} className="animate-spin" style={{ animationDuration: '2s' }} />
                <span className="text-sm font-medium">
                  {phase === 'scanning' ? 'Detecting classroom HVAC sensors...' : 'Analyzing sensor data streams...'}
                </span>
              </div>

              <div className="space-y-2.5">
                {rooms.map((room) => (
                  <div
                    key={room.name}
                    className="flex items-center justify-between rounded-lg border border-slate-700/50 bg-slate-900/40 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Building2 size={16} className="text-slate-500" />
                      <span className="text-sm font-medium text-slate-200">{room.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {room.status === 'connected' && (
                        <span className="text-xs text-slate-400">{room.sensors} sensors</span>
                      )}
                      {room.status === 'pending' && (
                        <span className="text-xs text-slate-500">Waiting</span>
                      )}
                      {room.status === 'scanning' && (
                        <span className="flex items-center gap-1 text-xs text-amber-400">
                          <Radio size={12} className="animate-pulse" /> Scanning
                        </span>
                      )}
                      {room.status === 'connected' && (
                        <CheckCircle2 size={16} className="text-emerald-400" />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {phase === 'analyzing' && (
                <div className="mt-4 space-y-1.5 rounded-lg bg-slate-900/40 p-3">
                  <AnalysisStep text="Collecting 30 days of sensor history" delay={0} />
                  <AnalysisStep text="Running data quality assessment" delay={300} />
                  <AnalysisStep text="Detecting energy consumption anomalies" delay={600} />
                  <AnalysisStep text="Training next-day forecast model" delay={900} />
                </div>
              )}
            </>
          )}

          {phase === 'done' && (
            <div className="flex flex-col items-center py-2 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20">
                <CheckCircle2 size={32} className="text-emerald-400" />
              </div>
              <p className="text-base font-semibold text-white">All systems connected</p>
              <p className="mt-1 text-sm text-slate-400">
                {connectedCount} rooms detected · {totalSensors} HVAC sensors online
              </p>
              <p className="mt-2 text-xs text-cyan-400">Loading dashboard...</p>
            </div>
          )}

          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">System readiness</span>
              <span className="font-medium text-cyan-400">{progress.toFixed(0)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate-500">
          IntelliHVAC · Real-time building energy intelligence
        </p>
      </div>
    </div>
  );
}

function AnalysisStep({ text, delay }: { text: string; delay: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDone(true), delay + 400);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <div className="flex items-center gap-2 text-xs">
      {done ? (
        <CheckCircle2 size={13} className="text-emerald-400" />
      ) : (
        <div className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-400" style={{ animationDuration: '0.8s' }} />
      )}
      <span className={done ? 'text-slate-300' : 'text-slate-500'}>{text}</span>
    </div>
  );
}
