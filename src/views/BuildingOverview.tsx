import { useMemo, useState } from 'react';
import {
  Building2, Zap, Thermometer, AlertTriangle, Database, Activity, ArrowRight, Layers,
  FileText, ChevronRight, Home as HomeIcon, DoorOpen, Wind, Pencil, Plus, Settings as SettingsIcon,
} from 'lucide-react';
import type { ViewId, Building, HvacReading, Floor } from '@/types';
import { useBuildings } from '@/hooks/useBuildings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { KpiCard } from '@/components/KpiCard';
import { getCleanReadings, analyzeDataQuality, detectAnomalies, getDailyTotals, getFloorSummaries } from '@/lib/analytics';
import { formatKwh, formatNumber, classNames } from '@/lib/format';

interface BuildingOverviewProps {
  readings: HvacReading[];
  onNavigate: (v: ViewId) => void;
}

interface BuildingStats {
  building: Building;
  hasData: boolean;
  totalKwh: number;
  avgTemp: number;
  anomalyCount: number;
  dataQualityScore: number;
  recordCount: number;
  dataFloorCount: number;
  hvacUnitCount: number;
}

type DetailLevel = 'list' | 'building' | 'floor';
interface DetailState { level: DetailLevel; buildingId?: string; floorId?: string }

export function BuildingOverview({ readings, onNavigate }: BuildingOverviewProps) {
  const { enabledBuildings, setSelectedBuildingId, buildings } = useBuildings();
  const [detail, setDetail] = useState<DetailState>({ level: 'list' });

  const buildingStats: BuildingStats[] = useMemo(() => {
    return enabledBuildings.map((building) => {
      const buildingReadings = readings.filter((r) => r.buildingId === building.id);
      if (buildingReadings.length === 0) {
        return { building, hasData: false, totalKwh: 0, avgTemp: 0, anomalyCount: 0, dataQualityScore: 0, recordCount: 0, dataFloorCount: 0, hvacUnitCount: 0 };
      }
      const clean = getCleanReadings(buildingReadings);
      const quality = analyzeDataQuality(buildingReadings);
      const anomalies = detectAnomalies(buildingReadings);
      const daily = getDailyTotals(buildingReadings);
      const totalKwh = daily.reduce((a, b) => a + b.kwh, 0);
      const floors = getFloorSummaries(buildingReadings);
      const avgTemp = floors.length > 0 ? floors.reduce((a, b) => a + b.avgTemperatureC, 0) / floors.length : 0;
      const floorNames = [...new Set(buildingReadings.map((r) => r.floor))];
      const zoneNames = [...new Set(buildingReadings.map((r) => r.zone))];
      return { building, hasData: true, totalKwh, avgTemp, anomalyCount: anomalies.length, dataQualityScore: quality.overallScore, recordCount: buildingReadings.length, dataFloorCount: floorNames.length, hvacUnitCount: zoneNames.length };
    });
  }, [enabledBuildings, readings]);

  const totalAllBuildings = buildingStats.reduce((a, b) => a + b.totalKwh, 0);
  const totalAnomalies = buildingStats.reduce((a, b) => a + b.anomalyCount, 0);
  const withData = buildingStats.filter((b) => b.hasData);
  const avgQualityAll = withData.length > 0 ? withData.reduce((a, b) => a + b.dataQualityScore, 0) / withData.length : 0;

  const handleOpenBuilding = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
    setDetail({ level: 'building', buildingId });
  };

  const handleOpenFloor = (buildingId: string, floorId: string) => {
    setDetail({ level: 'floor', buildingId, floorId });
  };

  const handleViewAnalytics = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
    onNavigate('overview');
  };

  // ---- Building detail view ----
  if (detail.level === 'building' && detail.buildingId) {
    const building = buildings.find((b) => b.id === detail.buildingId);
    if (!building) { setDetail({ level: 'list' }); return null; }
    const stat = buildingStats.find((s) => s.building.id === building.id);
    const totalRooms = building.floors.reduce((a, f) => a + f.rooms.length, 0);

    return (
      <div className="space-y-5">
        {/* Breadcrumbs */}
        <Breadcrumbs
          trail={[
            { label: 'Buildings', onClick: () => setDetail({ level: 'list' }) },
            { label: building.name, active: true },
          ]}
        />

        {/* Building header card */}
        <Panel>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400 ring-4 ring-cyan-500/20">
              <Building2 size={26} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white">{building.name}</h2>
                {building.isDefault && <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-400">DEFAULT</span>}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                {building.metadata?.location && <span>Location: {building.metadata.location}</span>}
                {building.metadata?.type && <span>Type: {building.metadata.type}</span>}
                <span>Created: {building.createdAt}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge variant="info">{building.floors.length} floors</Badge>
                <Badge variant="neutral">{totalRooms} rooms</Badge>
                {stat?.hasData && <Badge variant="success">{formatNumber(stat.recordCount)} records</Badge>}
                <Badge variant="neutral">Dataset: {building.datasetName || 'None'}</Badge>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleViewAnalytics(building.id)}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-cyan-400 hover:to-blue-500"
              >
                <Activity size={15} /> View Analytics
              </button>
              <button
                onClick={() => onNavigate('settings')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                <SettingsIcon size={15} /> Manage
              </button>
            </div>
          </div>
        </Panel>

        {/* Building KPIs */}
        {stat?.hasData && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Total Energy" value={formatKwh(stat.totalKwh)} icon={<Zap size={20} />} accent="amber" />
            <KpiCard label="Avg Temperature" value={`${stat.avgTemp.toFixed(1)}°C`} icon={<Thermometer size={20} />} accent="cyan" />
            <KpiCard label="Anomalies" value={formatNumber(stat.anomalyCount)} icon={<AlertTriangle size={20} />} accent="rose" />
            <KpiCard label="Data Quality" value={`${stat.dataQualityScore.toFixed(0)}%`} icon={<Database size={20} />} accent="emerald" />
          </div>
        )}

        {/* Floors grid */}
        <Panel
          title="Floors"
          subtitle={`${building.floors.length} floor${building.floors.length !== 1 ? 's' : ''} in this building`}
        >
          {building.floors.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center gap-2 text-sm text-slate-400">
              <Layers size={32} className="text-slate-700" />
              No floors added yet. Go to Settings to add floors and rooms.
              <button onClick={() => onNavigate('settings')} className="mt-1 flex items-center gap-1 text-cyan-400 hover:text-cyan-300">
                <SettingsIcon size={13} /> Open Settings
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {building.floors.map((floor) => (
                <FloorCard
                  key={floor.id}
                  floor={floor}
                  readings={readings.filter((r) => r.buildingId === building.id)}
                  onOpen={() => handleOpenFloor(building.id, floor.id)}
                />
              ))}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  // ---- Floor detail view ----
  if (detail.level === 'floor' && detail.buildingId && detail.floorId) {
    const building = buildings.find((b) => b.id === detail.buildingId);
    const floor = building?.floors.find((f) => f.id === detail.floorId);
    if (!building || !floor) { setDetail({ level: 'list' }); return null; }

    return (
      <div className="space-y-5">
        <Breadcrumbs
          trail={[
            { label: 'Buildings', onClick: () => setDetail({ level: 'list' }) },
            { label: building.name, onClick: () => setDetail({ level: 'building', buildingId: building.id }) },
            { label: floor.name, active: true },
          ]}
        />

        <Panel>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400 ring-4 ring-cyan-500/20">
              <HomeIcon size={26} />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-white">{floor.name}</h2>
              <p className="mt-1 text-xs text-slate-400">{building.name} · {floor.rooms.length} room{floor.rooms.length !== 1 ? 's' : ''}</p>
            </div>
            <button
              onClick={() => handleViewAnalytics(building.id)}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-cyan-400 hover:to-blue-500"
            >
              <Activity size={15} /> View Building Analytics
            </button>
          </div>
        </Panel>

        <Panel title="Rooms & Zones" subtitle={`${floor.rooms.length} room${floor.rooms.length !== 1 ? 's' : ''} on this floor`}>
          {floor.rooms.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center gap-2 text-sm text-slate-400">
              <DoorOpen size={32} className="text-slate-700" />
              No rooms added yet. Go to Settings to add rooms.
              <button onClick={() => onNavigate('settings')} className="mt-1 flex items-center gap-1 text-cyan-400 hover:text-cyan-300">
                <SettingsIcon size={13} /> Open Settings
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {floor.rooms.map((room) => (
                <div key={room.id} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 transition-all hover:border-slate-700">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <DoorOpen size={18} className="text-cyan-400" />
                      <div>
                        <h4 className="text-sm font-bold text-white">{room.name}</h4>
                        {room.number && <p className="text-[10px] text-slate-500">#{room.number}</p>}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {room.type && <Badge variant="info">{room.type}</Badge>}
                    {room.hvacUnit && (
                      <span className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        <Wind size={9} /> {room.hvacUnit}
                      </span>
                    )}
                  </div>
                  {room.description && <p className="mt-2 text-xs text-slate-500">{room.description}</p>}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  // ---- Default: Buildings list view ----
  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Enabled Buildings" value={formatNumber(enabledBuildings.length)} icon={<Building2 size={20} />} accent="cyan" sublabel={`${withData.length} with data`} />
        <KpiCard label="Combined Energy" value={formatKwh(totalAllBuildings)} icon={<Zap size={20} />} accent="amber" sublabel="Across all buildings" />
        <KpiCard label="Total Anomalies" value={formatNumber(totalAnomalies)} icon={<AlertTriangle size={20} />} accent="rose" sublabel="Detected across buildings" />
        <KpiCard label="Avg Data Quality" value={`${avgQualityAll.toFixed(0)}%`} icon={<Database size={20} />} accent="emerald" sublabel="Buildings with data only" />
      </div>

      <Panel
        title="All Buildings Overview"
        subtitle="Click a building to view its floors and rooms"
        actions={
          <button
            onClick={() => { setSelectedBuildingId('all'); onNavigate('overview'); }}
            className="flex items-center gap-1 text-sm font-medium text-cyan-400 hover:text-cyan-300"
          >
            View Combined Dashboard <ArrowRight size={14} />
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* All Buildings aggregate card */}
          <button
            onClick={() => { setSelectedBuildingId('all'); onNavigate('overview'); }}
            className="card-enter group flex flex-col items-start rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/10 to-blue-500/5 p-5 text-left transition-all hover:border-cyan-500/50 hover:shadow-lg"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400 ring-4 ring-cyan-500/20">
              <Layers size={20} />
            </div>
            <h3 className="text-sm font-bold text-white">All Buildings</h3>
            <p className="mt-1 text-xs text-slate-400">Combined analytics across all enabled buildings</p>
            <div className="mt-3 grid w-full grid-cols-2 gap-2 text-xs">
              <div><span className="text-slate-500">Energy: </span><span className="font-bold text-amber-400">{formatKwh(totalAllBuildings)}</span></div>
              <div><span className="text-slate-500">Anomalies: </span><span className="font-bold text-rose-400">{totalAnomalies}</span></div>
              <div><span className="text-slate-500">Quality: </span><span className="font-bold text-emerald-400">{avgQualityAll.toFixed(0)}%</span></div>
              <div><span className="text-slate-500">Buildings: </span><span className="font-bold text-cyan-400">{enabledBuildings.length}</span></div>
            </div>
            <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
              Open combined view <ArrowRight size={13} />
            </span>
          </button>

          {/* Individual building cards */}
          {buildingStats.map((stat) => {
            const roomTotal = stat.building.floors.reduce((a, f) => a + f.rooms.length, 0);
            return (
              <button
                key={stat.building.id}
                onClick={() => handleOpenBuilding(stat.building.id)}
                className={classNames(
                  'card-enter group flex flex-col items-start rounded-2xl border p-5 text-left transition-all hover:shadow-lg',
                  stat.hasData
                    ? 'border-slate-800/80 bg-slate-900/40 hover:border-cyan-500/40 hover:bg-slate-900/70'
                    : 'border-slate-800/40 bg-slate-900/20 hover:border-slate-700'
                )}
              >
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-400 ring-4 ring-slate-700/30">
                  <Building2 size={20} />
                </div>
                <div className="flex w-full items-start justify-between">
                  <h3 className="text-sm font-bold text-white">{stat.building.name}</h3>
                  {stat.building.isDefault && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">DEFAULT</span>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {stat.building.metadata?.location || stat.building.metadata?.type || 'No location set'}
                </p>

                {/* Floor/room counts from building definition */}
                <div className="mt-2 flex w-full flex-wrap gap-1.5">
                  <Badge variant="neutral">{stat.building.floors.length} floors</Badge>
                  <Badge variant="neutral">{roomTotal} rooms</Badge>
                </div>

                {stat.hasData ? (
                  <>
                    <div className="mt-3 grid w-full grid-cols-2 gap-2 text-xs">
                      <div><span className="text-slate-500">Energy: </span><span className="font-bold text-amber-400">{formatKwh(stat.totalKwh)}</span></div>
                      <div><span className="text-slate-500">Avg Temp: </span><span className="font-bold text-slate-300">{stat.avgTemp.toFixed(1)}°C</span></div>
                      <div><span className="text-slate-500">Anomalies: </span><span className="font-bold text-rose-400">{stat.anomalyCount}</span></div>
                      <div><span className="text-slate-500">Quality: </span><span className="font-bold text-emerald-400">{stat.dataQualityScore.toFixed(0)}%</span></div>
                    </div>
                    <div className="mt-2 flex w-full flex-wrap gap-1.5">
                      <Badge variant="info">{formatNumber(stat.recordCount)} records</Badge>
                      {stat.dataFloorCount > 0 && <Badge variant="neutral">{stat.dataFloorCount} data rooms</Badge>}
                      {stat.hvacUnitCount > 0 && <Badge variant="neutral">{stat.hvacUnitCount} HVAC units</Badge>}
                    </div>
                  </>
                ) : (
                  <div className="mt-3 w-full rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-3 text-center">
                    <Database size={20} className="mx-auto mb-1 text-slate-600" />
                    <p className="text-xs text-slate-500">No dataset assigned</p>
                  </div>
                )}
                <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
                  {stat.hasData ? 'View floors & analytics' : 'View floors'} <ArrowRight size={13} />
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* Buildings without data */}
      {buildingStats.filter((b) => !b.hasData).length > 0 && (
        <Panel title="Buildings Without Data" subtitle="Assign datasets to these buildings to enable analytics">
          <div className="space-y-2">
            {buildingStats.filter((b) => !b.hasData).map((stat) => (
              <div key={stat.building.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Building2 size={18} className="text-slate-600" />
                  <div>
                    <p className="text-sm font-medium text-slate-300">{stat.building.name}</p>
                    <p className="text-xs text-slate-500">No dataset assigned</p>
                  </div>
                </div>
                <button
                  onClick={() => onNavigate('settings')}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  <FileText size={13} /> Assign in Settings
                </button>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

// ---- Breadcrumbs ----
interface Crumb { label: string; onClick?: () => void; active?: boolean }

function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav className="flex items-center gap-1 text-sm">
      {trail.map((crumb, i) => (
        <div key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={14} className="text-slate-600" />}
          {crumb.active ? (
            <span className="font-medium text-cyan-400">{crumb.label}</span>
          ) : (
            <button onClick={crumb.onClick} className="text-slate-400 hover:text-cyan-400">
              {crumb.label}
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}

// ---- Floor card (used in building detail) ----
function FloorCard({ floor, readings, onOpen }: { floor: Floor; readings: HvacReading[]; onOpen: () => void }) {
  // Try to match room names to reading floor labels
  const roomNames = floor.rooms.map((r) => r.name);
  const floorReadings = readings.filter((r) => roomNames.includes(r.floor));
  const hasData = floorReadings.length > 0;

  const floorKwh = useMemo(() => {
    if (!hasData) return 0;
    const daily = getDailyTotals(floorReadings);
    return daily.reduce((a, b) => a + b.kwh, 0);
  }, [floorReadings, hasData]);

  const anomalyCount = useMemo(() => hasData ? detectAnomalies(floorReadings).length : 0, [floorReadings, hasData]);

  return (
    <button
      onClick={onOpen}
      className="card-enter group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-left transition-all hover:border-cyan-500/40 hover:bg-slate-900/70"
    >
      <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
        <HomeIcon size={18} />
      </div>
      <h4 className="text-sm font-bold text-white">{floor.name}</h4>
      <p className="mt-1 text-xs text-slate-500">{floor.rooms.length} room{floor.rooms.length !== 1 ? 's' : ''}</p>
      {hasData && (
        <div className="mt-2 grid w-full grid-cols-2 gap-1 text-xs">
          <div><span className="text-slate-500">Energy: </span><span className="font-bold text-amber-400">{formatKwh(floorKwh)}</span></div>
          <div><span className="text-slate-500">Anomalies: </span><span className="font-bold text-rose-400">{anomalyCount}</span></div>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        {floor.rooms.slice(0, 4).map((r) => (
          <span key={r.id} className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">{r.name}</span>
        ))}
        {floor.rooms.length > 4 && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500">+{floor.rooms.length - 4} more</span>}
      </div>
      <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-cyan-400 transition-transform group-hover:translate-x-1">
        View rooms <ArrowRight size={13} />
      </span>
    </button>
  );
}
