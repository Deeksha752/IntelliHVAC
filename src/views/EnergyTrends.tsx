import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Zap, TrendingUp, TrendingDown, Clock, Calendar, ArrowRight, ArrowLeft, ArrowRight as ArrowRightIcon,
  Activity, Radio, History, RefreshCw, AlertCircle, Gauge,
} from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { HvacReading, ViewId } from '@/types';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { LineChart } from '@/components/charts/LineChart';
import { BarChart } from '@/components/charts/BarChart';
import { Heatmap } from '@/components/charts/Heatmap';
import { FLOORS } from '@/data/generator';
import {
  getDailyTotals, getHourlyAverages, getHeatmapData, getFloorSummaries, getCleanReadings,
  analyzeWastage,
} from '@/lib/analytics';
import type { WastageFinding, RoomWastageSummary, PeakPeriod } from '@/types';
import { formatKwh, formatNumber, formatDate, formatDayName, classNames } from '@/lib/format';

interface EnergyTrendsProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
}

type Mode = 'live' | 'historical';
type ViewMode = 'daily' | 'weekly' | 'monthly';
type Range = '7' | '14' | '30';
type HistRange = 'single' | '7' | '30' | 'custom';

const DAY_MS = 24 * 60 * 60 * 1000;
const toISODate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => toISODate(new Date(iso).getTime() + n * DAY_MS);

export function EnergyTrends({ data, onNavigate }: EnergyTrendsProps) {
  const [mode, setMode] = useState<Mode>('live');

  // Data date bounds (from full readings set)
  const dateBounds = useMemo(() => {
    const dates = data.readings.map((r) => r.date).sort();
    return { min: dates[0], max: dates[dates.length - 1] };
  }, [data.readings]);

  // Today (latest available data date) — the "live" anchor
  const today = dateBounds.max;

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

      {/* Mode Toggle */}
      <ModeToggle mode={mode} setMode={setMode} bounds={dateBounds} />

      {mode === 'live' ? (
        <LiveMonitoring readings={data.readings} today={today} bounds={dateBounds} />
      ) : (
        <HistoricalAnalysis readings={data.readings} bounds={dateBounds} />
      )}
    </div>
  );
}

/* ----------------------------- Mode Toggle ----------------------------- */

function ModeToggle({ mode, setMode, bounds }: { mode: Mode; setMode: (m: Mode) => void; bounds: { min: string; max: string } }) {
  return (
    <Panel title="Data Mode" subtitle="Switch between real-time monitoring and historical analysis">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-2 gap-3 sm:max-w-md">
          <button
            onClick={() => setMode('live')}
            className={classNames(
              'group flex items-center gap-3 rounded-xl border p-4 transition-all',
              mode === 'live'
                ? 'border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_20px_-8px_rgba(16,185,129,0.6)]'
                : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
            )}
          >
            <div className={classNames(
              'flex h-10 w-10 items-center justify-center rounded-lg',
              mode === 'live' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
            )}>
              <Radio size={20} />
            </div>
            <div className="text-left">
              <div className={classNames('text-sm font-semibold', mode === 'live' ? 'text-emerald-400' : 'text-slate-200')}>
                Live Monitoring
              </div>
              <div className="text-xs text-slate-500">Auto-refresh · 5s</div>
            </div>
            {mode === 'live' && (
              <span className="ml-auto flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                LIVE
              </span>
            )}
          </button>

          <button
            onClick={() => setMode('historical')}
            className={classNames(
              'group flex items-center gap-3 rounded-xl border p-4 transition-all',
              mode === 'historical'
                ? 'border-cyan-500/60 bg-cyan-500/10 shadow-[0_0_20px_-8px_rgba(34,211,238,0.6)]'
                : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
            )}
          >
            <div className={classNames(
              'flex h-10 w-10 items-center justify-center rounded-lg',
              mode === 'historical' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-400'
            )}>
              <History size={20} />
            </div>
            <div className="text-left">
              <div className={classNames('text-sm font-semibold', mode === 'historical' ? 'text-cyan-400' : 'text-slate-200')}>
                Historical Data
              </div>
              <div className="text-xs text-slate-500">Calendar · date ranges</div>
            </div>
            {mode === 'historical' && (
              <span className="ml-auto text-xs font-medium text-cyan-400">SELECTED</span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-400">
          <Calendar size={14} className="text-cyan-400" />
          <span>Dataset range:</span>
          <span className="font-medium text-slate-200">{formatDate(bounds.min)} – {formatDate(bounds.max)}</span>
        </div>
      </div>
    </Panel>
  );
}

/* ----------------------------- Live Monitoring ----------------------------- */

interface LiveProps {
  readings: HvacReading[];
  today: string;
  bounds: { min: string; max: string };
}

function LiveMonitoring({ readings, today, bounds }: LiveProps) {
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const [liveHour, setLiveHour] = useState(14);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Day readings for the selected date
  const dayReadings = useMemo(
    () => getCleanReadings(readings).filter((r) => r.date === selectedDate),
    [readings, selectedDate]
  );

  // Simulated live hour advances with each tick
  useEffect(() => {
    setLiveHour((h) => (h >= 23 ? 0 : h + 1));
  }, [tick]);

  useEffect(() => {
    if (paused) return;
    timerRef.current = setInterval(() => setTick((t) => t + 1), 5000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [paused]);

  const canGoPrev = selectedDate > bounds.min;
  const canGoNext = selectedDate < bounds.max;

  const hourly = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of dayReadings) {
      byHour[r.hour] += r.electricityKwh;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => ({ hour: h, kwh: counts[h] > 0 ? sum / counts[h] : 0 }));
  }, [dayReadings]);

  const liveData = useMemo(() => {
    // Show hourly profile up to the current "live" hour, with a jitter to simulate live variation
    return hourly.map((h, i) => {
      if (i > liveHour) return { label: `${String(h.hour).padStart(2, '0')}:00`, value: 0, pending: true };
      const jitter = i === liveHour ? 0.9 + Math.sin(tick * 0.7) * 0.08 : 1;
      return { label: `${String(h.hour).padStart(2, '0')}:00`, value: Math.max(0, h.kwh * jitter) };
    }).filter((d) => d.value > 0 || (d as { pending?: boolean }).pending);
  }, [hourly, liveHour, tick]);

  const totalToday = dayReadings.reduce((a, b) => a + b.electricityKwh, 0);
  const peakHour = hourly.reduce((a, b) => (b.kwh > a.kwh ? b : a), hourly[0] || { hour: 0, kwh: 0 });
  const liveNowKwh = liveHour >= 0 && hourly[liveHour] ? hourly[liveHour].kwh * (0.9 + Math.sin(tick * 0.7) * 0.08) : 0;
  const activeRooms = useMemo(() => {
    const set = new Set(dayReadings.filter((r) => r.hour === liveHour).map((r) => r.floor));
    return set.size;
  }, [dayReadings, liveHour]);

  // Per-room live snapshot
  const roomLive = useMemo(() => {
    return FLOORS.map((floor) => {
      const rs = dayReadings.filter((r) => r.floor === floor && r.hour === liveHour);
      const kwh = rs.reduce((a, b) => a + b.electricityKwh, 0);
      const temp = rs.length ? rs.reduce((a, b) => a + b.temperatureC, 0) / rs.length : 0;
      const occ = rs.length ? rs.reduce((a, b) => a + b.occupancy, 0) / rs.length : 0;
      return { floor, kwh, temp, occ };
    });
  }, [dayReadings, liveHour]);

  const prevDate = canGoPrev ? addDays(selectedDate, -1) : selectedDate;
  const prevTotal = useMemo(
    () => getCleanReadings(readings).filter((r) => r.date === prevDate).reduce((a, b) => a + b.electricityKwh, 0),
    [readings, prevDate]
  );
  const dayDelta = prevTotal > 0 ? ((totalToday - prevTotal) / prevTotal) * 100 : 0;

  if (dayReadings.length === 0) {
    return <EmptyDateState selectedDate={selectedDate} onNavigate={onNavigateFallback} />;
  }

  return (
    <div className="space-y-5">
      {/* Live status bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
          </span>
          <div>
            <div className="text-sm font-semibold text-emerald-400">Live Sensor Feed Active</div>
            <div className="text-xs text-slate-400">
              Streaming {formatDate(selectedDate)} · current hour {String(liveHour).padStart(2, '0')}:00 · {activeRooms} rooms reporting
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPaused((p) => !p)}
            className={classNames(
              'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
              paused
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
            )}
          >
            <RefreshCw size={13} className={paused ? '' : 'animate-spin'} style={{ animationDuration: '3s' }} />
            {paused ? 'Resume' : 'Auto-refresh 5s'}
          </button>
        </div>
      </div>

      {/* Date navigator */}
      <DateNavigator
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
        bounds={bounds}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Current Live Reading"
          value={formatKwh(liveNowKwh)}
          icon={<Gauge size={20} />}
          accent="emerald"
          sublabel={`Hour ${String(liveHour).padStart(2, '0')}:00 · ${formatDate(selectedDate)}`}
        />
        <KpiCard
          label="Total Today"
          value={formatNumber(totalToday)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="amber"
          sublabel={`${dayReadings.length} readings`}
        />
        <KpiCard
          label="Peak Hour Today"
          value={formatKwh(peakHour.kwh)}
          icon={<TrendingUp size={20} />}
          accent="rose"
          sublabel={`At ${String(peakHour.hour).padStart(2, '0')}:00`}
        />
        <KpiCard
          label="vs Previous Day"
          value={`${dayDelta > 0 ? '+' : ''}${dayDelta.toFixed(1)}%`}
          icon={dayDelta > 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
          accent={dayDelta > 0 ? 'rose' : 'emerald'}
          sublabel={prevDate ? formatDate(prevDate) : '—'}
        />
      </div>

      {/* Live hourly chart */}
      <Panel
        title="Live Hourly Consumption"
        subtitle={`Real-time profile for ${formatDate(selectedDate)} — updating every 5 seconds`}
        actions={
          <span className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {paused ? 'PAUSED' : 'STREAMING'}
          </span>
        }
      >
        <LineChart data={liveData as { label: string; value: number }[]} height={300} color="#10b981" />
      </Panel>

      {/* Room live snapshot */}
      <Panel title="Room Live Snapshot" subtitle={`Per-room readings at ${String(liveHour).padStart(2, '0')}:00`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {roomLive.map((r) => (
            <div key={r.floor} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="text-xs font-medium text-slate-400">{r.floor}</div>
              <div className="mt-1 text-lg font-bold text-white">{formatKwh(r.kwh)}</div>
              <div className="mt-2 space-y-1 text-xs text-slate-500">
                <div className="flex justify-between"><span>Temp</span><span className="text-slate-300">{r.temp.toFixed(1)}°C</span></div>
                <div className="flex justify-between"><span>Occupancy</span><span className="text-slate-300">{r.occ.toFixed(0)}</span></div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Wastage snapshot for live day */}
      <WastageAnalysis readings={dayReadings} />
    </div>
  );
}

function onNavigateFallback() {}

/* ----------------------------- Historical Analysis ----------------------------- */

interface HistProps {
  readings: HvacReading[];
  bounds: { min: string; max: string };
}

function HistoricalAnalysis({ readings, bounds }: HistProps) {
  const [range, setRange] = useState<HistRange>('single');
  const [selectedDate, setSelectedDate] = useState(bounds.max);
  const [customStart, setCustomStart] = useState(addDays(bounds.max, -6));
  const [customEnd, setCustomEnd] = useState(bounds.max);
  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [quickRange, setQuickRange] = useState<Range>('30');

  const filteredReadings = useMemo(() => {
    const clean = getCleanReadings(readings);
    if (range === 'single') return clean.filter((r) => r.date === selectedDate);
    if (range === '7') {
      const start = addDays(bounds.max, -6);
      return clean.filter((r) => r.date >= start && r.date <= bounds.max);
    }
    if (range === '30') {
      const start = addDays(bounds.max, -29);
      return clean.filter((r) => r.date >= start && r.date <= bounds.max);
    }
    // custom
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    return clean.filter((r) => r.date >= start && r.date <= end);
  }, [readings, range, selectedDate, customStart, customEnd, bounds]);

  const dailyTotals = useMemo(() => getDailyTotals(filteredReadings), [filteredReadings]);
  const hourlyAverages = useMemo(() => getHourlyAverages(filteredReadings), [filteredReadings]);
  const heatmapData = useMemo(() => getHeatmapData(filteredReadings), [filteredReadings]);
  const floors = useMemo(() => getFloorSummaries(filteredReadings), [filteredReadings]);

  const totalKwh = dailyTotals.reduce((a, b) => a + b.kwh, 0);
  const avgDaily = dailyTotals.length ? totalKwh / dailyTotals.length : 0;
  const maxDay = dailyTotals.reduce((a, b) => (b.kwh > a.kwh ? b : a), dailyTotals[0] || { date: '', kwh: 0 });
  const minDay = dailyTotals.reduce((a, b) => (b.kwh < a.kwh ? b : a), dailyTotals[0] || { date: '', kwh: 0 });

  const recentSum = dailyTotals.slice(-7).reduce((a, b) => a + b.kwh, 0);
  const prevSum = dailyTotals.slice(-14, -7).reduce((a, b) => a + b.kwh, 0);
  const changePct = prevSum > 0 ? ((recentSum - prevSum) / prevSum) * 100 : 0;

  // Single-day hourly data
  const singleDayHourly = useMemo(() => {
    if (range !== 'single') return [];
    return hourlyAverages.map((h) => ({ label: `${String(h.hour).padStart(2, '0')}:00`, value: h.kwh }));
  }, [hourlyAverages, range]);

  const singleMin = singleDayHourly.length ? Math.min(...singleDayHourly.map((d) => d.value)) : 0;
  const singleMax = singleDayHourly.length ? Math.max(...singleDayHourly.map((d) => d.value)) : 0;

  // Multi-day chart data
  const multiChartData = useMemo(() => {
    if (range === 'single') return [];
    if (viewMode === 'daily') return dailyTotals.map((d) => ({ label: formatDate(d.date), value: d.kwh }));
    if (viewMode === 'weekly') {
      const weeks: { label: string; value: number }[] = [];
      for (let i = 0; i < dailyTotals.length; i += 7) {
        const chunk = dailyTotals.slice(i, i + 7);
        weeks.push({ label: `Wk ${Math.floor(i / 7) + 1}`, value: chunk.reduce((a, b) => a + b.kwh, 0) });
      }
      return weeks;
    }
    const byMonth = new Map<string, number>();
    for (const d of dailyTotals) {
      const m = d.date.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) || 0) + d.kwh);
    }
    return Array.from(byMonth.entries()).map(([m, v]) => ({
      label: new Date(m + '-01').toLocaleDateString('en-US', { month: 'short' }),
      value: v,
    }));
  }, [dailyTotals, viewMode, range]);

  const weekdayData = useMemo(() => computeWeekdayAverages(dailyTotals), [dailyTotals]);
  const peakHour = hourlyAverages.reduce((a, b) => (b.kwh > a.kwh ? b : a), hourlyAverages[0] || { hour: 0, kwh: 0 });

  const dateLabel = useMemo(() => {
    if (range === 'single') return formatDate(selectedDate);
    if (range === '7') return `Last 7 days (${formatDate(addDays(bounds.max, -6))} – ${formatDate(bounds.max)})`;
    if (range === '30') return `Last 30 days (${formatDate(addDays(bounds.max, -29))} – ${formatDate(bounds.max)})`;
    const s = customStart <= customEnd ? customStart : customEnd;
    const e = customStart <= customEnd ? customEnd : customStart;
    return `${formatDate(s)} – ${formatDate(e)}`;
  }, [range, selectedDate, customStart, customEnd, bounds]);

  if (filteredReadings.length === 0) {
    return (
      <>
        <HistRangeSelector
          range={range} setRange={setRange}
          selectedDate={selectedDate} setSelectedDate={setSelectedDate}
          customStart={customStart} setCustomStart={setCustomStart}
          customEnd={customEnd} setCustomEnd={setCustomEnd}
          bounds={bounds}
          quickRange={quickRange} setQuickRange={setQuickRange}
        />
        <EmptyDateState selectedDate={dateLabel} onNavigate={onNavigateFallback} />
      </>
    );
  }

  return (
    <div className="space-y-5">
      <HistRangeSelector
        range={range} setRange={setRange}
        selectedDate={selectedDate} setSelectedDate={setSelectedDate}
        customStart={customStart} setCustomStart={setCustomStart}
        customEnd={customEnd} setCustomEnd={setCustomEnd}
        bounds={bounds}
        quickRange={quickRange} setQuickRange={setQuickRange}
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={range === 'single' ? 'Total for Day' : `Total (${dailyTotals.length}d)`}
          value={formatNumber(totalKwh)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="amber"
          sublabel={range === 'single' ? dateLabel : `Avg ${formatKwh(avgDaily)} / day`}
        />
        <KpiCard
          label="Average Daily"
          value={formatKwh(avgDaily)}
          icon={<Calendar size={20} />}
          accent="cyan"
          sublabel={`${dailyTotals.length} days`}
        />
        <KpiCard
          label={range === 'single' ? 'Peak Hour' : 'Peak Day'}
          value={range === 'single' ? formatKwh(peakHour.kwh) : formatKwh(maxDay.kwh)}
          icon={<TrendingUp size={20} />}
          accent="rose"
          sublabel={range === 'single' ? `At ${String(peakHour.hour).padStart(2, '0')}:00` : (maxDay.date ? formatDate(maxDay.date) : '—')}
        />
        {range === 'single' ? (
          <KpiCard
            label="Min / Max Hour"
            value={`${formatKwh(singleMin)}`}
            icon={<Activity size={20} />}
            accent="blue"
            sublabel={`Max ${formatKwh(singleMax)} · range spread`}
          />
        ) : (
          <KpiCard
            label="Change vs Prev Week"
            value={`${changePct > 0 ? '+' : ''}${changePct.toFixed(1)}%`}
            icon={changePct > 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
            accent={changePct > 0 ? 'rose' : 'emerald'}
            sublabel={changePct > 0 ? 'Usage increased' : 'Usage decreased'}
          />
        )}
      </div>

      {/* Main chart */}
      <Panel
        title={range === 'single' ? `Hourly Consumption — ${formatDate(selectedDate)}` : 'Energy Consumption Over Time'}
        subtitle={dateLabel}
        actions={
          range !== 'single' ? (
            <div className="flex rounded-lg border border-slate-800 bg-slate-900/60 p-0.5">
              {(['daily', 'weekly', 'monthly'] as ViewMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setViewMode(m)}
                  className={classNames(
                    'rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                    viewMode === m ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          ) : undefined
        }
      >
        {range === 'single' ? (
          <BarChart data={singleDayHourly} height={300} color="#22d3ee" />
        ) : (
          <LineChart data={multiChartData} height={300} color="#22d3ee" />
        )}
      </Panel>

      {/* Day-over-day comparison (single-day mode) */}
      {range === 'single' && (
        <DayOverDay
          readings={readings}
          selectedDate={selectedDate}
          bounds={bounds}
        />
      )}

      {/* Hourly + Weekday (multi-day) */}
      {range !== 'single' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel title="Hourly Consumption Pattern" subtitle="Average usage by hour of day">
            <BarChart
              data={hourlyAverages.map((h) => ({ label: `${String(h.hour).padStart(2, '0')}h`, value: h.kwh }))}
              height={260}
              color="#22d3ee"
            />
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-cyan-400">
              <Clock size={15} />
              Peak demand at {String(peakHour.hour).padStart(2, '0')}:00 ({formatKwh(peakHour.kwh)}).
            </div>
          </Panel>
          <Panel title="Weekday vs Weekend" subtitle="Average consumption by day of week">
            <BarChart data={weekdayData.map((w) => ({ label: w.day, value: w.avg }))} height={260} color="#0ea5e9" yFormat={formatKwh} />
          </Panel>
        </div>
      )}

      {/* HVAC Comparison */}
      <Panel title="HVAC Energy Usage Comparison" subtitle="Total and average daily consumption by room">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <h4 className="mb-3 text-sm font-medium text-slate-400">Total Consumption</h4>
            <BarChart data={floors.map((f) => ({ label: f.floor, value: f.totalKwh }))} height={220} horizontal color="#22d3ee" />
          </div>
          <div>
            <h4 className="mb-3 text-sm font-medium text-slate-400">Average Daily</h4>
            <BarChart data={floors.map((f) => ({ label: f.floor, value: f.avgDailyKwh }))} height={220} horizontal color="#0ea5e9" />
          </div>
        </div>
      </Panel>

      {/* Heatmap */}
      <Panel title="Consumption Heatmap" subtitle="Average kWh by room and hour of day">
        <Heatmap data={heatmapData} floors={FLOORS} />
      </Panel>

      {/* Daily breakdown table (multi-day) */}
      {range !== 'single' && (
        <Panel title="Daily Breakdown" subtitle={`Last ${Math.min(10, dailyTotals.length)} days detailed`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Day</th>
                  <th className="pb-2 pr-4 font-medium text-right">Consumption</th>
                  <th className="pb-2 pr-4 font-medium text-right">vs Average</th>
                  <th className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {dailyTotals.slice(-10).reverse().map((d) => {
                  const ratio = avgDaily > 0 ? d.kwh / avgDaily : 1;
                  const isHigh = ratio > 1.1;
                  const isLow = ratio < 0.9;
                  return (
                    <tr key={d.date} className="border-b border-slate-800/50">
                      <td className="py-2.5 pr-4 font-medium text-slate-200">{formatDate(d.date)}</td>
                      <td className="py-2.5 pr-4 text-slate-400">{formatDayName(d.date)}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-white">{formatKwh(d.kwh)}</td>
                      <td className="py-2.5 pr-4 text-right">
                        <span className={isHigh ? 'text-rose-400' : isLow ? 'text-emerald-400' : 'text-slate-400'}>
                          {((ratio - 1) * 100).toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span className={classNames(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          isHigh ? 'bg-rose-500/10 text-rose-400' : isLow ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700/40 text-slate-400'
                        )}>
                          {isHigh ? 'Above average' : isLow ? 'Below average' : 'Normal'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Energy Wastage Analysis */}
      <WastageAnalysis readings={filteredReadings} />
    </div>
  );
}

/* ----------------------------- Wastage Analysis ----------------------------- */

function WastageAnalysis({ readings }: { readings: HvacReading[] }) {
  const wastage = useMemo(() => analyzeWastage(readings), [readings]);
  const { findings, roomSummaries, peakPeriods, totalWastedKwh } = wastage;

  const peakHoursList = peakPeriods.filter((p) => p.isPeak);
  const topFindings = findings.slice(0, 15);

  const peakBarData = peakPeriods.map((p) => ({
    label: `${String(p.hour).padStart(2, '0')}:00`,
    value: p.avgKwh,
    color: p.isPeak ? '#ef4444' : '#1e3a5f',
  }));

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Estimated Energy Wastage"
          value={formatNumber(totalWastedKwh)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="rose"
          sublabel={`Across ${findings.length} flagged readings`}
        />
        <KpiCard
          label="Peak Consumption Hours"
          value={formatNumber(peakHoursList.length)}
          icon={<TrendingUp size={20} />}
          accent="amber"
          sublabel={peakHoursList.length > 0 ? `${peakHoursList[0].hour}:00–${peakHoursList[peakHoursList.length - 1].hour}:00 band` : 'No significant peaks'}
        />
        <KpiCard
          label="Highest-Consuming Room"
          value={roomSummaries[0]?.floor || '—'}
          icon={<Activity size={20} />}
          accent="cyan"
          sublabel={roomSummaries[0] ? `${formatKwh(roomSummaries[0].totalKwh)} total · ${formatKwh(roomSummaries[0].wastedKwh)} wasted` : ''}
        />
      </div>

      <Panel title="Energy Wastage Analysis" subtitle="Rooms with excessive AC consumption vs expected baseline">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-4 font-medium">Room</th>
                <th className="pb-2 pr-4 font-medium text-right">Total kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">Expected kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">Wasted kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">Waste %</th>
                <th className="pb-2 pr-4 font-medium text-right">Peak Hour</th>
                <th className="pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {roomSummaries.map((r) => (
                <tr key={r.floor} className="border-b border-slate-800/50">
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{r.floor}</td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-white">{formatKwh(r.totalKwh)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-400">{formatKwh(r.expectedKwh)}</td>
                  <td className="py-2.5 pr-4 text-right">
                    <span className={r.wastedKwh > 0 ? 'font-semibold text-rose-400' : 'text-slate-400'}>
                      {formatKwh(r.wastedKwh)}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right">
                    <span className={r.wastedPct > 20 ? 'text-rose-400' : r.wastedPct > 10 ? 'text-amber-400' : 'text-slate-400'}>
                      {r.wastedPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{String(r.peakHour).padStart(2, '0')}:00</td>
                  <td className="py-2.5">
                    <span className={classNames(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      r.wastedPct > 20 ? 'bg-rose-500/10 text-rose-400' : r.wastedPct > 10 ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'
                    )}>
                      {r.wastedPct > 20 ? 'High waste' : r.wastedPct > 10 ? 'Moderate' : 'Efficient'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Peak Consumption Periods" subtitle="Hours with above-average energy demand (system-wide)">
        <BarChart data={peakBarData} height={220} color="#f59e0b" yFormat={formatKwh} />
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-amber-400">
          <Clock size={15} />
          {peakHoursList.length > 0
            ? `Peak demand window: ${peakHoursList.map((p) => `${String(p.hour).padStart(2, '0')}:00`).join(', ')}. Consider pre-cooling and load-shedding.`
            : 'No significant peak periods detected in this range.'}
        </div>
      </Panel>

      {topFindings.length > 0 && (
        <Panel title="Top Wastage Incidents" subtitle="Individual readings with the highest consumption above expected">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Room</th>
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium text-right">Actual</th>
                  <th className="pb-2 pr-4 font-medium text-right">Expected</th>
                  <th className="pb-2 pr-4 font-medium text-right">Wasted</th>
                  <th className="pb-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {topFindings.map((f, i) => (
                  <tr key={i} className="border-b border-slate-800/50">
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{f.floor}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{formatDate(f.date)} {String(f.hour).padStart(2, '0')}:00</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-white">{formatKwh(f.actualKwh)}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-400">{formatKwh(f.expectedKwh)}</td>
                    <td className="py-2.5 pr-4 text-right text-rose-400">{formatKwh(f.wastedKwh)}</td>
                    <td className="py-2.5 text-xs text-slate-400 max-w-xs">{f.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Saving recommendations */}
      <Panel title="Energy-Saving Recommendations" subtitle="Based on wastage analysis findings">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {generateWastageRecs(roomSummaries, peakHoursList, totalWastedKwh).map((rec, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <TrendingDown size={18} />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">{rec.title}</p>
                <p className="mt-0.5 text-xs text-slate-400">{rec.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

function generateWastageRecs(
  rooms: RoomWastageSummary[],
  peakHours: PeakPeriod[],
  totalWasted: number
): { title: string; detail: string }[] {
  const recs: { title: string; detail: string }[] = [];
  const topWaster = rooms[0];
  if (topWaster && topWaster.wastedKwh > 0) {
    recs.push({
      title: `Prioritize ${topWaster.floor} for efficiency audit`,
      detail: `This room wastes an estimated ${formatKwh(topWaster.wastedKwh)} (${topWaster.wastedPct.toFixed(1)}% above baseline). Inspect HVAC setpoints and scheduling.`,
    });
  }
  if (peakHours.length > 0) {
    recs.push({
      title: 'Implement pre-cooling before peak hours',
      detail: `Peak demand occurs at ${peakHours.map((p) => `${String(p.hour).padStart(2, '0')}:00`).join(', ')}. Start cooling 30–60 min earlier to reduce peak load.`,
    });
  }
  if (totalWasted > 0) {
    recs.push({
      title: 'Estimated savings opportunity',
      detail: `Addressing all flagged wastage could save approximately ${formatKwh(totalWasted)} over the analyzed period.`,
    });
  }
  const inefficient = rooms.filter((r) => r.wastedPct > 20);
  if (inefficient.length > 0) {
    recs.push({
      title: `${inefficient.length} room(s) flagged as high-waste`,
      detail: `Rooms ${inefficient.map((r) => r.floor).join(', ')} exceed 20% waste. Consider occupancy-based controls and thermostat adjustments.`,
    });
  }
  if (recs.length === 0) {
    recs.push({
      title: 'Consumption is within expected range',
      detail: 'No significant wastage detected. Continue monitoring to catch deviations early.',
    });
  }
  return recs;
}

function DateNavigator({
  selectedDate, setSelectedDate, bounds, canGoPrev, canGoNext,
}: {
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  bounds: { min: string; max: string };
  canGoPrev: boolean;
  canGoNext: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 p-3">
      <button
        onClick={() => canGoPrev && setSelectedDate(addDays(selectedDate, -1))}
        disabled={!canGoPrev}
        className={classNames(
          'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
          canGoPrev ? 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800' : 'border-slate-800 bg-slate-900/40 text-slate-600'
        )}
      >
        <ArrowLeft size={16} />
      </button>

      <div className="flex items-center gap-3">
        <Calendar size={16} className="text-cyan-400" />
        <input
          type="date"
          value={selectedDate}
          min={bounds.min}
          max={bounds.max}
          onChange={(e) => {
            const v = e.target.value;
            if (v && v >= bounds.min && v <= bounds.max) setSelectedDate(v);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-1.5 text-sm font-medium text-slate-200 outline-none transition-colors focus:border-cyan-500 [color-scheme:dark]"
        />
        <span className="text-xs text-slate-500">{formatDayName(selectedDate)}</span>
      </div>

      <button
        onClick={() => canGoNext && setSelectedDate(addDays(selectedDate, 1))}
        disabled={!canGoNext}
        className={classNames(
          'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
          canGoNext ? 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800' : 'border-slate-800 bg-slate-900/40 text-slate-600'
        )}
      >
        <ArrowRightIcon size={16} />
      </button>
    </div>
  );
}

/* ----------------------------- Historical Range Selector ----------------------------- */

function HistRangeSelector({
  range, setRange, selectedDate, setSelectedDate,
  customStart, setCustomStart, customEnd, setCustomEnd,
  bounds, quickRange, setQuickRange,
}: {
  range: HistRange;
  setRange: (r: HistRange) => void;
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  customStart: string;
  setCustomStart: (d: string) => void;
  customEnd: string;
  setCustomEnd: (d: string) => void;
  bounds: { min: string; max: string };
  quickRange: Range;
  setQuickRange: (r: Range) => void;
}) {
  const ranges: { id: HistRange; label: string }[] = [
    { id: 'single', label: 'Single Day' },
    { id: '7', label: 'Last 7 Days' },
    { id: '30', label: 'Last 30 Days' },
    { id: 'custom', label: 'Custom Range' },
  ];

  return (
    <Panel title="Date Selection" subtitle="Pick a single day or a range to analyze historical energy data">
      <div className="space-y-4">
        {/* Range type buttons */}
        <div className="flex flex-wrap gap-2">
          {ranges.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={classNames(
                'rounded-lg border px-4 py-2 text-sm font-medium transition-all',
                range === r.id
                  ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-400'
                  : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              )}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Date inputs based on range */}
        {range === 'single' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-cyan-400" />
              <input
                type="date"
                value={selectedDate}
                min={bounds.min}
                max={bounds.max}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v >= bounds.min && v <= bounds.max) setSelectedDate(v);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm font-medium text-slate-200 outline-none transition-colors focus:border-cyan-500 [color-scheme:dark]"
              />
            </div>
            <button
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              disabled={selectedDate <= bounds.min}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/60 text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-40"
            >
              <ArrowLeft size={16} />
            </button>
            <button
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              disabled={selectedDate >= bounds.max}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/60 text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-40"
            >
              <ArrowRightIcon size={16} />
            </button>
            <button
              onClick={() => setSelectedDate(bounds.max)}
              className="rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Latest
            </button>
            <span className="text-xs text-slate-500">
              {formatDayName(selectedDate)} · range {formatDate(bounds.min)} – {formatDate(bounds.max)}
            </span>
          </div>
        )}

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-400">From</span>
              <input
                type="date"
                value={customStart}
                min={bounds.min}
                max={bounds.max}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v >= bounds.min && v <= bounds.max) setCustomStart(v);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm font-medium text-slate-200 outline-none transition-colors focus:border-cyan-500 [color-scheme:dark]"
              />
            </div>
            <span className="text-slate-500">–</span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-400">To</span>
              <input
                type="date"
                value={customEnd}
                min={bounds.min}
                max={bounds.max}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v >= bounds.min && v <= bounds.max) setCustomEnd(v);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm font-medium text-slate-200 outline-none transition-colors focus:border-cyan-500 [color-scheme:dark]"
              />
            </div>
            <button
              onClick={() => { setCustomStart(addDays(bounds.max, -6)); setCustomEnd(bounds.max); }}
              className="rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Last 7 days
            </button>
            <button
              onClick={() => { setCustomStart(addDays(bounds.max, -29)); setCustomEnd(bounds.max); }}
              className="rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Last 30 days
            </button>
          </div>
        )}

        {(range === '7' || range === '30') && (
          <div className="flex flex-wrap items-center gap-2">
            {(['7', '14', '30'] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => {
                  setQuickRange(r);
                  if (r === '7') { setRange('7'); }
                  else if (r === '30') { setRange('30'); }
                  else { setRange('custom'); setCustomStart(addDays(bounds.max, -13)); setCustomEnd(bounds.max); }
                }}
                className={classNames(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  (range === '7' && r === '7') || (range === '30' && r === '30')
                    ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-400'
                    : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:text-slate-200'
                )}
              >
                {r}d
              </button>
            ))}
            <span className="ml-2 text-xs text-slate-500">
              Showing {range === '7' ? 'last 7 days' : 'last 30 days'} ending {formatDate(bounds.max)}
            </span>
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ----------------------------- Day-over-day comparison ----------------------------- */

function DayOverDay({
  readings, selectedDate, bounds,
}: {
  readings: HvacReading[];
  selectedDate: string;
  bounds: { min: string; max: string };
}) {
  const prevDate = selectedDate > bounds.min ? addDays(selectedDate, -1) : selectedDate;
  const clean = useMemo(() => getCleanReadings(readings), [readings]);

  const todayHourly = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of clean.filter((r) => r.date === selectedDate)) {
      byHour[r.hour] += r.electricityKwh;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => ({ label: `${String(h).padStart(2, '0')}:00`, today: counts[h] ? sum : 0 }));
  }, [clean, selectedDate]);

  const prevHourly = useMemo(() => {
    const byHour = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of clean.filter((r) => r.date === prevDate)) {
      byHour[r.hour] += r.electricityKwh;
      counts[r.hour]++;
    }
    return byHour.map((sum, h) => counts[h] ? sum : 0);
  }, [clean, prevDate]);

  const totalToday = todayHourly.reduce((a, b) => a + b.today, 0);
  const totalPrev = prevHourly.reduce((a, b) => a + b, 0);
  const delta = totalPrev > 0 ? ((totalToday - totalPrev) / totalPrev) * 100 : 0;

  // Combined chart data (today vs previous) — LineChart only takes one series, so we overlay via two datasets
  // We'll show today as the main line and previous day as a comparison bar overlay using a BarChart of the difference.
  const diffData = todayHourly.map((t, i) => ({
    label: t.label,
    value: t.today - prevHourly[i],
  }));

  return (
    <Panel
      title="Day-over-Day Comparison"
      subtitle={`${formatDate(selectedDate)} vs ${formatDate(prevDate)}`}
      actions={
        <span className={classNames(
          'rounded-lg px-2.5 py-1 text-xs font-semibold',
          delta > 0 ? 'bg-rose-500/10 text-rose-400' : delta < 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700/40 text-slate-400'
        )}>
          {delta > 0 ? '+' : ''}{delta.toFixed(1)}% vs prev day
        </span>
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-xs text-slate-500">Today</div>
          <div className="mt-1 text-lg font-bold text-white">{formatKwh(totalToday)}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-xs text-slate-500">Previous Day</div>
          <div className="mt-1 text-lg font-bold text-slate-300">{formatKwh(totalPrev)}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-xs text-slate-500">Difference</div>
          <div className={classNames('mt-1 text-lg font-bold', delta > 0 ? 'text-rose-400' : delta < 0 ? 'text-emerald-400' : 'text-slate-300')}>
            {delta > 0 ? '+' : ''}{delta.toFixed(1)}%
          </div>
        </div>
      </div>
      <LineChart data={todayHourly.map((t) => ({ label: t.label, value: t.today }))} height={240} color="#22d3ee" />
      <div className="mt-3 text-xs text-slate-500">Hourly difference (today minus previous day):</div>
      <div className="mt-2">
        <BarChart data={diffData} height={180} color="#0ea5e9" />
      </div>
    </Panel>
  );
}

/* ----------------------------- Empty state ----------------------------- */

function EmptyDateState({ selectedDate, onNavigate }: { selectedDate: string; onNavigate: (v: ViewId) => void }) {
  return (
    <Panel title="No Data Available">
      <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-slate-500">
          <AlertCircle size={28} />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-300">No readings found for {selectedDate}</p>
          <p className="mt-1 text-xs text-slate-500">Pick a different date within the available dataset range.</p>
        </div>
        {onNavigate && (
          <button
            onClick={() => onNavigate('energy-trends')}
            className="mt-2 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
          >
            Reset selection
          </button>
        )}
      </div>
    </Panel>
  );
}

/* ----------------------------- Helpers ----------------------------- */

function computeWeekdayAverages(daily: { date: string; kwh: number }[]): { day: string; avg: number }[] {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const byDay: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of daily) {
    const dow = new Date(d.date).getDay();
    byDay[dow].push(d.kwh);
  }
  return dayNames.map((day, i) => ({
    day,
    avg: byDay[i].length > 0 ? byDay[i].reduce((a, b) => a + b, 0) / byDay[i].length : 0,
  }));
}
