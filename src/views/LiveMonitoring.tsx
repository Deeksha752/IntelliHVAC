import { useState, useMemo, useEffect, useRef } from 'react';
import { Radio, Thermometer, Activity, Gauge, Zap, Droplets, Users, RefreshCw, AlertTriangle } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { ViewId } from '@/types';
import { TabBar } from '@/components/TabBar';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { LineChart } from '@/components/charts/LineChart';
import { FLOORS } from '@/data/generator';
import { getCleanReadings } from '@/lib/analytics';
import { formatKwh, formatNumber, classNames } from '@/lib/format';
import { SensorMonitoring } from '@/views/SensorMonitoring';

interface LiveMonitoringProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
  initialTab?: string;
}

const TABS = [
  { id: 'overview', label: 'Live Overview' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'health', label: 'Sensor Health' },
];

export function LiveMonitoring({ data, onNavigate, initialTab }: LiveMonitoringProps) {
  const [tab, setTab] = useState(initialTab || 'overview');

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-xs text-amber-400">
        <Radio size={14} className="flex-shrink-0" />
        <span>Live data is <span className="font-semibold">SIMULATED</span> from dataset replay — no physical HVAC hardware is connected.</span>
      </div>

      <TabBar tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'overview' && <LiveOverview data={data} />}
      {tab === 'sensors' && <SensorMonitoring data={data} onNavigate={onNavigate} />}
      {tab === 'health' && <SensorMonitoring data={data} onNavigate={onNavigate} />}
    </div>
  );
}

function LiveOverview({ data }: { data: AnalyticsDataset }) {
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { readings } = data;
  const dates = useMemo(() => [...new Set(readings.map((r) => r.date))].sort(), [readings]);
  const today = dates[dates.length - 1] || '';
  const liveHour = (tick % 24);

  useEffect(() => {
    if (paused) return;
    timerRef.current = setInterval(() => setTick((t) => t + 1), 5000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [paused]);

  const dayReadings = useMemo(
    () => getCleanReadings(readings).filter((r) => r.date === today),
    [readings, today]
  );

  const hourlyEnergy = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of dayReadings) {
      byHour[r.hour] += r.electricityKwh;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value: counts[h] > 0 ? sum / counts[h] : 0 }));
  }, [dayReadings]);

  const hourlyTemp = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of dayReadings) {
      byHour[r.hour] += r.temperatureC;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value: counts[h] > 0 ? sum / counts[h] : 0 }));
  }, [dayReadings]);

  const hourlyHumidity = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of dayReadings) {
      byHour[r.hour] += r.humidityPct;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value: counts[h] > 0 ? sum / counts[h] : 0 }));
  }, [dayReadings]);

  const roomSnapshot = useMemo(() => {
    return FLOORS.map((floor) => {
      const rs = dayReadings.filter((r) => r.floor === floor && r.hour === liveHour);
      const kwh = rs.reduce((a, b) => a + b.electricityKwh, 0);
      const temp = rs.length ? rs.reduce((a, b) => a + b.temperatureC, 0) / rs.length : 0;
      const hum = rs.length ? rs.reduce((a, b) => a + b.humidityPct, 0) / rs.length : 0;
      const occ = rs.length ? rs.reduce((a, b) => a + b.occupancy, 0) / rs.length : 0;
      return { floor, kwh, temp, hum, occ, active: rs.length > 0 };
    });
  }, [dayReadings, liveHour]);

  const totalToday = dayReadings.reduce((a, b) => a + b.electricityKwh, 0);
  const avgTemp = roomSnapshot.filter((r) => r.active).reduce((a, b) => a + b.temp, 0) / Math.max(1, roomSnapshot.filter((r) => r.active).length);
  const avgHumidity = roomSnapshot.filter((r) => r.active).reduce((a, b) => a + b.hum, 0) / Math.max(1, roomSnapshot.filter((r) => r.active).length);
  const activeRooms = roomSnapshot.filter((r) => r.active).length;

  if (dayReadings.length === 0) {
    return (
      <Panel title="Live Overview">
        <div className="flex h-32 items-center justify-center text-sm text-slate-400">
          No readings available for the latest date in the dataset.
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
          </span>
          <div>
            <div className="text-sm font-semibold text-emerald-400">Live Operational Feed</div>
            <div className="text-xs text-slate-400">
              {today} · hour {String(liveHour).padStart(2, '0')}:00 · {activeRooms} rooms reporting
            </div>
          </div>
        </div>
        <button
          onClick={() => setPaused((p) => !p)}
          className={classNames(
            'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
            paused ? 'border-amber-500/40 bg-amber-500/10 text-amber-400' : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
          )}
        >
          <RefreshCw size={13} className={paused ? '' : 'animate-spin'} style={{ animationDuration: '3s' }} />
          {paused ? 'Resume' : 'Auto-refresh 5s'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total Energy Today" value={formatNumber(totalToday)} unit="kWh" icon={<Zap size={20} />} accent="amber" sublabel={`${dayReadings.length} readings`} />
        <KpiCard label="Avg Temperature" value={`${avgTemp.toFixed(1)}`} unit="°C" icon={<Thermometer size={20} />} accent="rose" sublabel="Across active rooms" />
        <KpiCard label="Avg Humidity" value={`${avgHumidity.toFixed(0)}`} unit="%" icon={<Droplets size={20} />} accent="cyan" sublabel="Across active rooms" />
        <KpiCard label="Active Rooms" value={formatNumber(activeRooms)} icon={<Activity size={20} />} accent="emerald" sublabel={`of ${FLOORS.length} total`} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Energy Consumption" subtitle="Hourly average across all rooms">
          <LineChart data={hourlyEnergy} height={200} color="#fbbf24" />
        </Panel>
        <Panel title="Temperature" subtitle="Hourly average across all rooms">
          <LineChart data={hourlyTemp} height={200} color="#f87171" />
        </Panel>
        <Panel title="Humidity" subtitle="Hourly average across all rooms">
          <LineChart data={hourlyHumidity} height={200} color="#22d3ee" />
        </Panel>
      </div>

      <Panel title="Room Live Snapshot" subtitle={`Current readings at hour ${String(liveHour).padStart(2, '0')}:00`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-4 font-medium">Room</th>
                <th className="pb-2 pr-4 font-medium text-right">Energy (kWh)</th>
                <th className="pb-2 pr-4 font-medium text-right">Temp (°C)</th>
                <th className="pb-2 pr-4 font-medium text-right">Humidity (%)</th>
                <th className="pb-2 pr-4 font-medium text-right">Occupancy</th>
                <th className="pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {roomSnapshot.map((r) => (
                <tr key={r.floor} className="border-b border-slate-800/50">
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{r.floor}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.active ? formatKwh(r.kwh) : '—'}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.active ? r.temp.toFixed(1) : '—'}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.active ? r.hum.toFixed(0) : '—'}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.active ? r.occ.toFixed(0) : '—'}</td>
                  <td className="py-2.5">
                    {r.active ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-emerald-400">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                        <span className="h-2 w-2 rounded-full bg-slate-600" /> Idle
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
