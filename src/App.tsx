import { useState, useEffect, useMemo } from 'react';
import { Database } from 'lucide-react';
import type { ViewId } from '@/types';
import { Sidebar } from '@/components/Sidebar';
import { Header, MobileNav } from '@/components/Header';
import { SplashScreen } from '@/components/SplashScreen';
import { LiveStatusBar } from '@/components/LiveStatusBar';
import { AuthScreen } from '@/views/AuthScreen';
import { Home } from '@/views/Home';
import { Overview } from '@/views/Overview';
import { DataQuality } from '@/views/DataQuality';
import { EnergyTrends } from '@/views/EnergyTrends';
import { AnomalyDetection } from '@/views/AnomalyDetection';
import { Forecasting } from '@/views/Forecasting';
import { FloorAnalysis } from '@/views/FloorAnalysis';
import { SensorMonitoring } from '@/views/SensorMonitoring';
import { LiveMonitoring } from '@/views/LiveMonitoring';
import { Recommendations } from '@/views/Recommendations';
import { DatasetLibrary } from '@/views/DatasetLibrary';
import { AlertCenter } from '@/views/AlertCenter';
import { SettingsView } from '@/views/SettingsView';
import { PerformanceScore } from '@/views/PerformanceScore';
import { WhatIfSimulator } from '@/views/WhatIfSimulator';
import { CorrelationAnalysis } from '@/views/CorrelationAnalysis';
import { Comparison } from '@/views/Comparison';
import { AnalysisHistory } from '@/views/AnalysisHistory';
import { ReportExport } from '@/views/ReportExport';
import { useAnalyticsData } from '@/hooks/useAnalyticsData';
import { SettingsProvider, useSettings } from '@/hooks/useSettings';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { BuildingsProvider, useBuildings } from '@/hooks/useBuildings';
import { generateAlerts } from '@/lib/alerts';
import { analyzeDataQuality, detectAnomalies, forecastEnergy, getFloorSummaries, getDailyTotals, getHourlyAverages, getHeatmapData } from '@/lib/analytics';
import { getAllDatasets } from '@/lib/db';
import { BuildingOverview } from '@/views/BuildingOverview';
import { HvacIntelligence } from '@/views/HvacIntelligence';
import type { HvacReading } from '@/types';

const VIEW_META: Record<ViewId, { title: string; subtitle: string }> = {
  overview: { title: 'Dashboard Overview', subtitle: 'AI-powered predictive control for building HVAC energy performance' },
  'data-quality': { title: 'Data Quality Assessment', subtitle: 'Evaluate the reliability and completeness of your HVAC sensor data' },
  'energy-trends': { title: 'Energy Consumption Trends', subtitle: 'Analyze electricity usage patterns across time and rooms' },
  anomalies: { title: 'Anomaly Detection', subtitle: 'Early fault detection and preventative maintenance insights' },
  forecast: { title: 'Energy Forecasting', subtitle: 'Predictive control — anticipate, not just record and respond' },
  'floor-analysis': { title: 'Room-wise Analysis', subtitle: 'Compare energy performance across detected classroom rooms' },
  'live-monitoring': { title: 'Live Monitoring', subtitle: 'Real-time operational monitoring with sensor health and equipment status' },
  'sensor-monitoring': { title: 'Live Monitoring', subtitle: 'Real-time operational monitoring with sensor health and equipment status' },
  recommendations: { title: 'Energy Recommendations', subtitle: 'Data-driven action items to reduce energy waste' },
  'dataset-library': { title: 'Datasets & Import', subtitle: 'Upload a BMS or metering export and run the energy data pipeline' },
  'analysis-history': { title: 'Analysis History', subtitle: 'Saved analysis snapshots for audit and comparison' },
  alerts: { title: 'Alert Center', subtitle: 'Active alerts and notifications from HVAC data patterns' },
  settings: { title: 'Settings', subtitle: 'Configure detection thresholds and analysis parameters' },
  'performance-score': { title: 'Energy Trends', subtitle: 'Analyze electricity usage patterns across time and rooms' },
  'what-if': { title: 'Energy Forecasting', subtitle: 'Predictive control — anticipate, not just record and respond' },
  correlation: { title: 'Energy Trends', subtitle: 'Analyze electricity usage patterns across time and rooms' },
  comparison: { title: 'Energy Trends', subtitle: 'Analyze electricity usage patterns across time and rooms' },
  report: { title: 'Report Export', subtitle: 'Generate and download comprehensive energy reports' },
  buildings: { title: 'Building Overview', subtitle: 'View and compare all enabled buildings' },
  intelligence: { title: 'HVAC 360 Intelligence', subtitle: 'AI-powered fault detection, comfort, energy, and ventilation analysis' },
};

type AppState = 'splash' | 'auth' | 'home' | 'dashboard';

function AppContent() {
  const { user, loading, logout } = useAuth();
  const { settings } = useSettings();
  const [appState, setAppState] = useState<AppState>('splash');
  const [view, setView] = useState<ViewId>('overview');
  const [initialTab, setInitialTab] = useState<string | undefined>(undefined);
  const [activeDatasetReadings, setActiveDatasetReadings] = useState<HvacReading[] | null>(null);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [activeDatasetName, setActiveDatasetName] = useState<string>('');
  const [activeDatasetHasBuildingCol, setActiveDatasetHasBuildingCol] = useState(false);
  const { selectedBuildingId, buildings, enabledBuildings, validateSelection, ensureBuildingsFromValues, setSelectedBuildingId } = useBuildings();
  const data = useAnalyticsData(30);

  // Restore active dataset from IndexedDB on first load so selection persists across refresh
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const all = await getAllDatasets();
        const active = all.find((d) => d.status === 'active');
        if (active && !cancelled && !activeDatasetId) {
          const hasBuildingCol = active.readings.some((r) => r.buildingColumnValue);
          const buildingVals = hasBuildingCol
            ? [...new Set(active.readings.map((r) => r.buildingColumnValue).filter(Boolean) as string[])]
            : [];
          setActiveDatasetReadings(active.readings);
          setActiveDatasetId(active.id);
          setActiveDatasetName(active.name);
          setActiveDatasetHasBuildingCol(hasBuildingCol);
          if (hasBuildingCol && buildingVals.length > 0) {
            await ensureBuildingsFromValues(buildingVals);
          }
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Use active dataset if selected, otherwise default generated data
  const effectiveData = useMemo(() => {
    if (!activeDatasetReadings) return data;
    // Reuse the AnalyticsDataset shape but with custom readings
    return { ...data, readings: activeDatasetReadings };
  }, [data, activeDatasetReadings]);

  // Tag readings with buildingId.
  // For CSV datasets with a building column: map buildingColumnValue -> building.id (by name match).
  // For datasets without a building column: tag all with the default building.
  const taggedReadings = useMemo(() => {
    if (activeDatasetReadings && activeDatasetHasBuildingCol) {
      // Build a lookup: buildingColumnValue (lowercased) -> building.id
      const nameToId = new Map<string, string>();
      for (const b of buildings) {
        nameToId.set(b.name.toLowerCase(), b.id);
      }
      // Default fallback if no name match
      const defaultBuilding = buildings.find((b) => b.isDefault) || buildings[0];
      const defaultId = defaultBuilding?.id;
      return effectiveData.readings.map((r) => {
        if (r.buildingId) return r;
        const colVal = r.buildingColumnValue;
        if (colVal) {
          const matchId = nameToId.get(colVal.toLowerCase());
          if (matchId) return { ...r, buildingId: matchId };
        }
        return defaultId ? { ...r, buildingId: defaultId } : r;
      });
    }
    // Default generated data or no-building-column dataset: tag with default building
    const defaultBuilding = buildings.find((b) => b.isDefault) || buildings[0];
    if (!defaultBuilding) return effectiveData.readings;
    return effectiveData.readings.map((r) => r.buildingId ? r : { ...r, buildingId: defaultBuilding.id });
  }, [effectiveData.readings, buildings, activeDatasetReadings, activeDatasetHasBuildingCol]);

  // The set of building IDs that actually have data in the current dataset
  const availableBuildingIds = useMemo(() => {
    return [...new Set(taggedReadings.map((r) => r.buildingId).filter(Boolean))] as string[];
  }, [taggedReadings]);

  // Validate selection when dataset changes or buildings change
  useEffect(() => {
    validateSelection(availableBuildingIds);
  }, [availableBuildingIds, validateSelection]);

  // Filter readings by selected building
  const buildingFilteredReadings = useMemo(() => {
    if (selectedBuildingId === 'all') return taggedReadings;
    return taggedReadings.filter((r) => r.buildingId === selectedBuildingId);
  }, [taggedReadings, selectedBuildingId]);

  // Recompute analytics for filtered readings
  const buildingFilteredData = useMemo(() => {
    if (selectedBuildingId === 'all' && !activeDatasetReadings) return effectiveData;
    // Recompute all analytics from the filtered readings
    const readings = buildingFilteredReadings;
    return {
      ...effectiveData,
      readings,
      quality: analyzeDataQuality(readings),
      anomalies: detectAnomalies(readings),
      forecast: forecastEnergy(readings, 7),
      floors: getFloorSummaries(readings),
      dailyTotals: getDailyTotals(readings),
      hourlyAverages: getHourlyAverages(readings),
      heatmapData: getHeatmapData(readings),
    };
  }, [effectiveData, buildingFilteredReadings, selectedBuildingId, activeDatasetReadings]);

  // Whether the selected building has zero records
  const selectedBuildingEmpty = useMemo(() => {
    if (selectedBuildingId === 'all') return taggedReadings.length === 0;
    return buildingFilteredReadings.length === 0;
  }, [selectedBuildingId, taggedReadings.length, buildingFilteredReadings.length]);

  const selectedBuildingName = useMemo(() => {
    if (selectedBuildingId === 'all') return 'All Buildings';
    return enabledBuildings.find((b) => b.id === selectedBuildingId)?.name || 'All Buildings';
  }, [selectedBuildingId, enabledBuildings]);

  const alertCount = useMemo(
    () => generateAlerts(buildingFilteredData.readings, settings).filter((a) => a.severity === 'high').length,
    [buildingFilteredData.readings, settings]
  );

  // After splash completes, decide auth vs dashboard
  useEffect(() => {
    if (appState === 'splash') return; // splash will transition itself
    if (loading) return;
    if (!user) setAppState('auth');
    else if (appState === 'auth') setAppState('home');
  }, [user, loading, appState]);

  const handleSplashComplete = () => {
    if (loading) {
      // wait for auth to load
      setAppState('auth');
      return;
    }
    setAppState(user ? 'home' : 'auth');
  };

  const handleNavigate = (v: ViewId | 'home') => {
    if (v === 'home') { setAppState('home'); return; }
    // Map old standalone view IDs to their consolidated parent views
    const consolidatedMap: Partial<Record<ViewId, ViewId>> = {
      'sensor-monitoring': 'live-monitoring',
      'what-if': 'forecast',
      'correlation': 'energy-trends',
      'comparison': 'energy-trends',
      'performance-score': 'energy-trends',
    };
    const target = consolidatedMap[v] || v;
    setView(target);
    setInitialTab(v);
    setAppState('dashboard');
  };

  const handleGoHome = () => setAppState('home');

  const handleLogout = () => {
    logout();
    setAppState('auth');
  };

  const handleSelectDataset = async (_id: string, readings: HvacReading[], _name: string) => {
    // Detect building column in the dataset
    const hasBuildingCol = readings.some((r) => r.buildingColumnValue);
    const buildingVals = hasBuildingCol
      ? [...new Set(readings.map((r) => r.buildingColumnValue).filter(Boolean) as string[])]
      : [];

    setActiveDatasetReadings(readings);
    setActiveDatasetId(_id);
    setActiveDatasetName(_name);
    setActiveDatasetHasBuildingCol(hasBuildingCol);

    // Auto-derive buildings from dataset's building column values
    if (hasBuildingCol && buildingVals.length > 0) {
      await ensureBuildingsFromValues(buildingVals);
    }

    // Validate current selection against the new dataset's available buildings
    // (deferred — the tagged readings effect will handle this)
    // If the dataset has no building column, reset to 'all' to avoid stale filtering
    if (!hasBuildingCol && selectedBuildingId !== 'all') {
      setSelectedBuildingId('all');
    }
  };

  // Splash screen
  if (appState === 'splash') {
    return <SplashScreen onComplete={handleSplashComplete} />;
  }

  // Auth screen
  if (!user || appState === 'auth') {
    return <AuthScreen />;
  }

  // Home screen
  if (appState === 'home') {
    return <Home user={user} data={buildingFilteredData} onNavigate={handleNavigate} />;
  }

  // Dashboard
  const meta = VIEW_META[view];
  const totalKwh = buildingFilteredData.dailyTotals.reduce((a, b) => a + b.kwh, 0);
  const avgTemp = buildingFilteredData.floors.length > 0 ? buildingFilteredData.floors.reduce((a, b) => a + b.avgTemperatureC, 0) / buildingFilteredData.floors.length : 0;

  return (
    <div className="min-h-screen bg-[#0a0f1a] text-slate-200">
      <Sidebar
        active={view}
        onNavigate={handleNavigate}
        onGoHome={handleGoHome}
        dataScore={buildingFilteredData.quality.overallScore}
        anomalyCount={buildingFilteredData.anomalies.length}
        alertCount={alertCount}
        user={user}
        onLogout={handleLogout}
      />
      <MobileNav
        active={view}
        onNavigate={handleNavigate}
        onGoHome={handleGoHome}
        alertCount={alertCount}
        anomalyCount={buildingFilteredData.anomalies.length}
      />

      <div className="lg:pl-64">
        <Header
          title={meta.title}
          subtitle={meta.subtitle}
          user={user}
          alertCount={alertCount}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
        />
        <main className="view-fade grid-bg p-4 sm:p-6" key={view}>
          <div className="mb-5">
            <LiveStatusBar
              totalKwh={totalKwh}
              avgTemp={avgTemp}
              dataScore={buildingFilteredData.quality.overallScore}
            />
          </div>
          {selectedBuildingEmpty && view !== 'buildings' && view !== 'settings' && view !== 'dataset-library' && view !== 'intelligence' ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 py-20 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-slate-500">
                <Database size={28} />
              </div>
              <h3 className="text-lg font-bold text-white">No data for {selectedBuildingName}</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-400">
                The selected {selectedBuildingId === 'all' ? 'combination' : 'building'} has no records in the current dataset.
                Switch to All Buildings or select a different building from the header selector.
              </p>
              <button
                onClick={() => setSelectedBuildingId('all')}
                className="mt-4 flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-cyan-400 hover:to-blue-500"
              >
                Show All Buildings
              </button>
            </div>
          ) : (
            <>
          {view === 'overview' && <Overview data={buildingFilteredData} onNavigate={handleNavigate} />}
          {view === 'data-quality' && <DataQuality data={buildingFilteredData} />}
          {view === 'energy-trends' && <EnergyTrends data={buildingFilteredData} onNavigate={handleNavigate} />}
          {view === 'anomalies' && <AnomalyDetection data={buildingFilteredData} onNavigate={handleNavigate} />}
          {view === 'forecast' && <Forecasting data={buildingFilteredData} />}
          {view === 'floor-analysis' && <FloorAnalysis data={buildingFilteredData} />}
          {view === 'sensor-monitoring' && <LiveMonitoring data={buildingFilteredData} onNavigate={handleNavigate} initialTab='sensors' />}
          {view === 'recommendations' && <Recommendations data={buildingFilteredData} onNavigate={handleNavigate} />}
          {view === 'dataset-library' && <DatasetLibrary onNavigate={handleNavigate} activeDatasetId={activeDatasetId} onSelectDataset={handleSelectDataset} />}
          {view === 'analysis-history' && <AnalysisHistory data={buildingFilteredData} onNavigate={handleNavigate} datasetId={activeDatasetId} datasetName={activeDatasetName || 'Built-in sample'} selectedBuildingId={selectedBuildingId} selectedBuildingName={selectedBuildingName} />}
          {view === 'alerts' && <AlertCenter data={buildingFilteredData} onNavigate={handleNavigate} />}
          {view === 'settings' && <SettingsView onNavigate={handleNavigate} />}
          {view === 'report' && <ReportExport data={buildingFilteredData} user={user} onNavigate={handleNavigate} />}
          {view === 'buildings' && <BuildingOverview readings={buildingFilteredData.readings} onNavigate={handleNavigate} />}
          {view === 'intelligence' && <HvacIntelligence data={buildingFilteredData} onNavigate={handleNavigate} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <BuildingsProvider>
          <AppContent />
        </BuildingsProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}

export default App;
