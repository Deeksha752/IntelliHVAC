import { useState, useMemo } from 'react';
import { Building2, Zap, Thermometer, AlertTriangle, Gauge, Users, Clock, Moon } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { Heatmap } from '@/components/charts/Heatmap';
import { LineChart } from '@/components/charts/LineChart';
import { BarChart } from '@/components/charts/BarChart';
import { FLOORS } from '@/data/generator';
import { analyzeOccupancyWastage } from '@/lib/analytics';
import { formatKwh, formatNumber, classNames } from '@/lib/format';

interface FloorAnalysisProps {
  data: AnalyticsDataset;
}

export function FloorAnalysis({ data }: FloorAnalysisProps) {
  const [selected, setSelected] = useState(FLOORS[0]);
  const rooms = data.floors;
  const selectedRoom = rooms.find((f) => f.floor === selected) || rooms[0];

  const totalKwh = rooms.reduce((a, b) => a + b.totalKwh, 0);
  const totalAnomalies = rooms.reduce((a, b) => a + b.anomalyCount, 0);
  const avgTemp = rooms.reduce((a, b) => a + b.avgTemperatureC, 0) / rooms.length;
  const avgEfficiency = rooms.reduce((a, b) => a + b.efficiencyScore, 0) / rooms.length;

  const roomHeatmap = data.heatmapData.filter((d) => d.floor === selected);
  const hourlyLine = selectedRoom.hourlyAvg.map((v, h) => ({ label: `${h}h`, value: v }));

  const ranked = [...rooms].sort((a, b) => b.totalKwh - a.totalKwh);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Rooms Detected"
          value={formatNumber(rooms.length)}
          icon={<Building2 size={20} />}
          accent="blue"
          sublabel="Classrooms with active sensors"
        />
        <KpiCard
          label="Combined Consumption"
          value={formatNumber(totalKwh)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="amber"
          sublabel="All rooms, 30 days"
        />
        <KpiCard
          label="Avg Temperature"
          value={avgTemp.toFixed(1)}
          unit="°C"
          icon={<Thermometer size={20} />}
          accent="cyan"
          sublabel="Average across rooms"
        />
        <KpiCard
          label="Avg Efficiency Score"
          value={avgEfficiency.toFixed(0)}
          unit="/ 100"
          icon={<Gauge size={20} />}
          accent="emerald"
          sublabel={`${totalAnomalies} total anomalies`}
        />
      </div>

      <Panel title="Room Selection" subtitle="Select a detected classroom to view detailed analytics">
        <div className="flex flex-wrap gap-2">
          {FLOORS.map((floor) => (
            <button
              key={floor}
              onClick={() => setSelected(floor)}
              className={classNames(
                'flex items-center gap-2 rounded-xl border px-4 py-2.5 transition-all',
                selected === floor
                  ? 'border-cyan-500 bg-cyan-50 text-cyan-700 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              )}
            >
              <Building2 size={16} />
              <span className="text-sm font-medium">{floor}</span>
            </button>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title={`${selected} — Overview`} subtitle="Key metrics for this room">
          <div className="space-y-4">
            <DetailRow icon={<Zap size={16} />} label="Total Consumption" value={formatKwh(selectedRoom.totalKwh)} />
            <DetailRow icon={<Zap size={16} />} label="Avg Daily" value={formatKwh(selectedRoom.avgDailyKwh)} />
            <DetailRow icon={<Zap size={16} />} label="Peak Reading" value={formatKwh(selectedRoom.peakKwh)} />
            <DetailRow icon={<Thermometer size={16} />} label="Avg Temperature" value={`${selectedRoom.avgTemperatureC.toFixed(1)}°C`} />
            <DetailRow icon={<AlertTriangle size={16} />} label="Anomalies" value={formatNumber(selectedRoom.anomalyCount)} />
            <div className="border-t border-slate-100 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm text-slate-500">
                  <Gauge size={16} /> Efficiency Score
                </span>
                <Badge variant={selectedRoom.efficiencyScore >= 80 ? 'success' : selectedRoom.efficiencyScore >= 60 ? 'warning' : 'danger'}>
                  {selectedRoom.efficiencyScore.toFixed(0)} / 100
                </Badge>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={classNames(
                    'h-full rounded-full transition-all duration-700',
                    selectedRoom.efficiencyScore >= 80 ? 'bg-emerald-500' : selectedRoom.efficiencyScore >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                  )}
                  style={{ width: `${selectedRoom.efficiencyScore}%` }}
                />
              </div>
            </div>
          </div>
        </Panel>

        <Panel title={`${selected} — Hourly Profile`} subtitle="Average consumption by hour for this room" className="lg:col-span-2">
          <LineChart data={hourlyLine} height={260} color="#0ea5e9" />
        </Panel>
      </div>

      <Panel title={`${selected} — Consumption Heatmap`} subtitle="Hourly average energy usage intensity">
        <Heatmap data={roomHeatmap} floors={[selected]} />
      </Panel>

      <Panel title="Room Ranking" subtitle="All detected rooms ranked by total consumption">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-4 font-medium">Rank</th>
                <th className="pb-2 pr-4 font-medium">Room</th>
                <th className="pb-2 pr-4 font-medium text-right">Total kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">Avg Daily</th>
                <th className="pb-2 pr-4 font-medium text-right">Peak</th>
                <th className="pb-2 pr-4 font-medium text-right">Avg Temp</th>
                <th className="pb-2 pr-4 font-medium text-right">Anomalies</th>
                <th className="pb-2 font-medium text-right">Efficiency</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((f, i) => (
                <tr
                  key={f.floor}
                  className={classNames(
                    'border-b border-slate-50 cursor-pointer transition-colors',
                    selected === f.floor ? 'bg-cyan-50/50' : 'hover:bg-slate-50/50'
                  )}
                  onClick={() => setSelected(f.floor)}
                >
                  <td className="py-2.5 pr-4">
                    <span className={classNames(
                      'flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                      i === 0 ? 'bg-rose-100 text-rose-600' : i === ranked.length - 1 ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    )}>
                      {i + 1}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-700">{f.floor}</td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-slate-800">{formatKwh(f.totalKwh)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-600">{formatKwh(f.avgDailyKwh)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-600">{formatKwh(f.peakKwh)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-600">{f.avgTemperatureC.toFixed(1)}°C</td>
                  <td className="py-2.5 pr-4 text-right">
                    {f.anomalyCount > 0 ? (
                      <span className="font-medium text-rose-600">{f.anomalyCount}</span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right">
                    <Badge variant={f.efficiencyScore >= 80 ? 'success' : f.efficiencyScore >= 60 ? 'warning' : 'danger'}>
                      {f.efficiencyScore.toFixed(0)}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Room Comparison Chart" subtitle="Total energy consumption side-by-side">
        <div className="space-y-3">
          {ranked.map((f) => {
            const pct = (f.totalKwh / ranked[0].totalKwh) * 100;
            return (
              <div key={f.floor} className="group cursor-pointer" onClick={() => setSelected(f.floor)}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600">{f.floor}</span>
                  <span className="font-semibold text-slate-800">{formatKwh(f.totalKwh)}</span>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-lg bg-slate-100">
                  <div
                    className={classNames(
                      'h-full rounded-lg transition-all duration-500 group-hover:opacity-80',
                      selected === f.floor ? 'bg-gradient-to-r from-cyan-500 to-blue-500' : 'bg-gradient-to-r from-cyan-300 to-cyan-400'
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Occupancy-Based AC Wastage Analysis */}
      <OccupancyAnalysis data={data} />
    </div>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-2 text-sm text-slate-500">
        <span className="text-slate-400">{icon}</span>
        {label}
      </span>
      <span className="text-sm font-semibold text-slate-800">{value}</span>
    </div>
  );
}

/* ----------------------------- Occupancy Analysis ----------------------------- */

function OccupancyAnalysis({ data }: { data: AnalyticsDataset }) {
  const occ = useMemo(() => analyzeOccupancyWastage(data.readings), [data.readings]);
  const { records, roomSummaries, totalWastedKwh } = occ;

  // Occupancy vs energy scatter (binned by hour for the selected room across all data)
  const occVsEnergy = useMemo(() => {
    const byHour: { hour: number; avgOcc: number; avgKwh: number }[] = [];
    for (let h = 0; h < 24; h++) {
      const rs = data.readings.filter((r) => !r.hasMissingValue && r.hour === h);
      if (rs.length === 0) continue;
      const avgOcc = rs.reduce((a, b) => a + b.occupancy, 0) / rs.length;
      const avgKwh = rs.reduce((a, b) => a + b.electricityKwh, 0) / rs.length;
      byHour.push({ hour: h, avgOcc, avgKwh });
    }
    return byHour;
  }, [data.readings]);

  const occLineData = occVsEnergy.map((d) => ({ label: `${String(d.hour).padStart(2, '0')}:00`, value: d.avgOcc }));
  const energyLineData = occVsEnergy.map((d) => ({ label: `${String(d.hour).padStart(2, '0')}:00`, value: d.avgKwh }));

  const unoccupiedCount = records.filter((r) => r.issue === 'unoccupied').length;
  const lowOccupancyCount = records.filter((r) => r.issue === 'low_occupancy').length;
  const offHoursCount = records.filter((r) => r.issue === 'off_hours').length;

  const roomWastageBarData = roomSummaries.map((r) => ({ label: r.floor, value: r.totalWastedKwh }));

  return (
    <>
      {/* Occupancy KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Estimated Wasted Energy"
          value={formatNumber(totalWastedKwh)}
          unit="kWh"
          icon={<Zap size={20} />}
          accent="rose"
          sublabel="From unnecessary AC operation"
        />
        <KpiCard
          label="Unoccupied AC Hours"
          value={formatNumber(unoccupiedCount)}
          icon={<Moon size={20} />}
          accent="amber"
          sublabel="AC running with 0 occupancy"
        />
        <KpiCard
          label="Low-Occupancy Hours"
          value={formatNumber(lowOccupancyCount)}
          icon={<Users size={20} />}
          accent="cyan"
          sublabel="AC running with ≤5 people"
        />
        <KpiCard
          label="Off-Hours Operation"
          value={formatNumber(offHoursCount)}
          icon={<Clock size={20} />}
          accent="blue"
          sublabel="AC outside 08:00–18:00"
        />
      </div>

      {/* Occupancy vs Energy chart */}
      <Panel title="Occupancy vs Energy Consumption" subtitle="Average occupancy and energy usage by hour of day (all rooms)">
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-sm font-medium text-slate-400">Energy Consumption (kWh)</h4>
            <LineChart data={energyLineData} height={200} color="#22d3ee" />
          </div>
          <div>
            <h4 className="mb-2 text-sm font-medium text-slate-400">Occupancy (people)</h4>
            <LineChart data={occLineData} height={200} color="#a78bfa" yFormat={(n) => `${n.toFixed(0)}`} />
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-slate-400">
            When energy stays high during low-occupancy hours, it indicates the AC may be running unnecessarily.
            The biggest waste opportunity is overnight and early morning hours where occupancy drops but energy remains elevated.
          </div>
        </div>
      </Panel>

      {/* Room occupancy wastage summary */}
      <Panel title="Rooms with Unnecessary AC Usage" subtitle="Estimated wasted energy from occupancy-based analysis">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-4 font-medium">Room</th>
                <th className="pb-2 pr-4 font-medium text-right">Wasted kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">Unoccupied Hrs</th>
                <th className="pb-2 pr-4 font-medium text-right">Low-Occ Hrs</th>
                <th className="pb-2 pr-4 font-medium text-right">Off-Hours kWh</th>
                <th className="pb-2 pr-4 font-medium text-right">kWh/Person</th>
                <th className="pb-2 font-medium">Main Issue</th>
              </tr>
            </thead>
            <tbody>
              {roomSummaries.map((r) => (
                <tr key={r.floor} className="border-b border-slate-800/50">
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{r.floor}</td>
                  <td className="py-2.5 pr-4 text-right">
                    <span className={r.totalWastedKwh > 500 ? 'font-semibold text-rose-400' : 'text-amber-400'}>
                      {formatKwh(r.totalWastedKwh)}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.unoccupiedHours}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.lowOccupancyHours}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{formatKwh(r.offHoursKwh)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-300">{r.avgKwhPerPerson.toFixed(1)}</td>
                  <td className="py-2.5">
                    <span className={classNames(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      r.worstIssue === 'unoccupied' ? 'bg-rose-500/10 text-rose-400' :
                      r.worstIssue === 'low occupancy' ? 'bg-amber-500/10 text-amber-400' :
                      'bg-blue-500/10 text-blue-400'
                    )}>
                      {r.worstIssue}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Wastage by room chart */}
      <Panel title="Wasted Energy by Room" subtitle="Estimated kWh wasted from unnecessary AC operation">
        <BarChart data={roomWastageBarData} height={220} horizontal color="#ef4444" yFormat={formatKwh} />
      </Panel>

      {/* Recommendations */}
      <Panel title="Occupancy-Based Recommendations" subtitle="Actions to reduce unnecessary AC operation">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {generateOccupancyRecs(roomSummaries, totalWastedKwh).map((rec, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <Users size={18} />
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

function generateOccupancyRecs(
  rooms: { floor: string; totalWastedKwh: number; unoccupiedHours: number; lowOccupancyHours: number; offHoursKwh: number; worstIssue: string }[],
  totalWasted: number
): { title: string; detail: string }[] {
  const recs: { title: string; detail: string }[] = [];
  const worst = rooms[0];
  if (worst && worst.totalWastedKwh > 0) {
    recs.push({
      title: `Prioritize ${worst.floor} for occupancy controls`,
      detail: `This room wastes an estimated ${formatKwh(worst.totalWastedKwh)} from unnecessary AC. Main issue: ${worst.worstIssue}.`,
    });
  }
  const unoccupiedRooms = rooms.filter((r) => r.unoccupiedHours > 0);
  if (unoccupiedRooms.length > 0) {
    recs.push({
      title: 'Install occupancy sensors or timers',
      detail: `${unoccupiedRooms.length} room(s) have AC running during unoccupied hours. Occupancy-based controls could save significant energy.`,
    });
  }
  if (totalWasted > 0) {
    recs.push({
      title: 'Implement schedule-based setbacks',
      detail: `Programming HVAC to power down outside working hours (08:00–18:00) could save approximately ${formatKwh(totalWasted)} over the analyzed period.`,
    });
  }
  const lowOccRooms = rooms.filter((r) => r.lowOccupancyHours > 5);
  if (lowOccRooms.length > 0) {
    recs.push({
      title: 'Adjust cooling for low-occupancy periods',
      detail: `${lowOccRooms.length} room(s) show high energy use with few occupants. Reduce setpoints or enable fan-only mode when occupancy is below 5 people.`,
    });
  }
  if (recs.length === 0) {
    recs.push({
      title: 'AC operation aligns well with occupancy',
      detail: 'No significant occupancy-based wastage detected. Continue monitoring to maintain efficiency.',
    });
  }
  return recs;
}
