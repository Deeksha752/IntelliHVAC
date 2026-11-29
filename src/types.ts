export interface HvacReading {
  id: string;
  timestamp: string;
  date: string;
  hour: number;
  floor: string;
  zone: string;
  electricityKwh: number;
  temperatureC: number;
  humidityPct: number;
  occupancy: number;
  outdoorTempC: number;
  hasMissingValue: boolean;
  isDuplicate: boolean;
  isInconsistent: boolean;
  buildingId?: string;
  buildingColumnValue?: string;
  // Optional extended environment signals (additive; absent in older datasets)
  co2Ppm?: number;
  airSpeedMs?: number;
  comfortVote?: number; // thermal sensation vote, -3 (cold) .. +3 (hot)
}

// ---- Building management ----

export interface Room {
  id: string;
  name: string;
  number?: string;
  type?: string;
  hvacUnit?: string;
  description?: string;
  createdAt: string;
}

export interface Floor {
  id: string;
  name: string;
  rooms: Room[];
  createdAt: string;
}

export interface Building {
  id: string;
  name: string;
  enabled: boolean;
  isDefault: boolean;
  datasetId: string | null;
  datasetName: string | null;
  floors: Floor[];
  hvacUnits: string[];
  createdAt: string;
  metadata?: {
    location?: string;
    type?: string;
    notes?: string;
  };
}

export const DEFAULT_BUILDINGS: Building[] = [
  {
    id: 'building-default',
    name: 'Main Building',
    enabled: true,
    isDefault: true,
    datasetId: null,
    datasetName: null,
    floors: [],
    hvacUnits: [],
    createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  },
];

export interface DataQualityReport {
  totalRecords: number;
  completeRecords: number;
  missingValueCount: number;
  duplicateCount: number;
  inconsistentCount: number;
  completenessPct: number;
  uniquenessPct: number;
  consistencyPct: number;
  overallScore: number;
  missingByColumn: Record<string, number>;
  missingByFloor: Record<string, number>;
  issues: DataQualityIssue[];
}

export interface DataQualityIssue {
  type: 'missing' | 'duplicate' | 'inconsistent' | 'out_of_range';
  severity: 'critical' | 'warning' | 'info';
  description: string;
  count: number;
  floor?: string;
}

export interface Anomaly {
  id: string;
  timestamp: string;
  date: string;
  hour: number;
  floor: string;
  electricityKwh: number;
  expectedKwh: number;
  deviationPct: number;
  severity: 'high' | 'medium' | 'low';
  type: 'spike' | 'dip' | 'sustained_high';
}

export interface ForecastPoint {
  date: string;
  predictedKwh: number;
  lowerBound: number;
  upperBound: number;
  confidence: number;
}

export interface ForecastResult {
  points: ForecastPoint[];
  method: string;
  accuracy: number;
  mape: number;
  historicalAvg: number;
  trend: 'up' | 'down' | 'stable';
}

export interface FloorSummary {
  floor: string;
  totalKwh: number;
  avgDailyKwh: number;
  peakKwh: number;
  avgTemperatureC: number;
  anomalyCount: number;
  efficiencyScore: number;
  hourlyAvg: number[];
}

// ---- New analysis types ----

export interface WastageFinding {
  floor: string;
  date: string;
  hour: number;
  actualKwh: number;
  expectedKwh: number;
  wastedKwh: number;
  deviationPct: number;
  reason: string;
}

export interface RoomWastageSummary {
  floor: string;
  totalKwh: number;
  expectedKwh: number;
  wastedKwh: number;
  wastedPct: number;
  peakHour: number;
  peakHourKwh: number;
  anomalyCount: number;
}

export interface PeakPeriod {
  hour: number;
  avgKwh: number;
  isPeak: boolean;
}

export interface SensorError {
  id: string;
  sensorId: string;
  floor: string;
  zone: string;
  date: string;
  hour: number;
  reading: number | null;
  expectedRange: { min: number; max: number };
  errorType: 'unrealistic' | 'sudden_change' | 'stuck' | 'missing' | 'inconsistent' | 'abnormal_vs_history';
  reason: string;
  severity: 'high' | 'medium' | 'low';
  detectedAt: string;
}

export interface OccupancyWastage {
  floor: string;
  date: string;
  hour: number;
  occupancy: number;
  kwh: number;
  kwhPerPerson: number;
  issue: 'unoccupied' | 'low_occupancy' | 'off_hours' | 'none';
  wastedKwh: number;
  isWeekend: boolean;
}

export interface OccupancyRoomSummary {
  floor: string;
  totalWastedKwh: number;
  unoccupiedHours: number;
  lowOccupancyHours: number;
  offHoursKwh: number;
  avgKwhPerPerson: number;
  worstIssue: string;
}

export interface Recommendation {
  id: string;
  category: 'wastage' | 'sensor' | 'data_quality' | 'occupancy' | 'scheduling';
  title: string;
  affectedRoom: string;
  severity: 'high' | 'medium' | 'low';
  issue: string;
  supportingData: string;
  suggestedAction: string;
  estimatedSavingKwh?: number;
}

export type ViewId =
  | 'overview'
  | 'data-quality'
  | 'energy-trends'
  | 'anomalies'
  | 'forecast'
  | 'floor-analysis'
  | 'live-monitoring'
  | 'sensor-monitoring'
  | 'recommendations'
  | 'dataset-library'
  | 'analysis-history'
  | 'settings'
  | 'report'
  | 'buildings'
  | 'alerts'
  | 'what-if'
  | 'correlation'
  | 'comparison'
  | 'performance-score'
  | 'intelligence';

// ---- Detection settings ----

export interface DetectionSettings {
  highEnergyThresholdPct: number;
  spikeSensitivityZ: number;
  tempMin: number;
  tempMax: number;
  tempChangeThreshold: number;
  sensorStuckDuration: number;
  lowOccupancyThreshold: number;
  unoccupiedDetection: boolean;
  workStartHour: number;
  workEndHour: number;
  forecastWarningPct: number;
}

export const DEFAULT_SETTINGS: DetectionSettings = {
  highEnergyThresholdPct: 30,
  spikeSensitivityZ: 2.5,
  tempMin: 10,
  tempMax: 40,
  tempChangeThreshold: 8,
  sensorStuckDuration: 6,
  lowOccupancyThreshold: 5,
  unoccupiedDetection: true,
  workStartHour: 8,
  workEndHour: 18,
  forecastWarningPct: 20,
};

// ---- IndexedDB records ----

export type ColumnCategory =
  | 'timestamp'
  | 'energy'
  | 'temperature'
  | 'humidity'
  | 'occupancy'
  | 'building'
  | 'floor'
  | 'zone'
  | 'outdoor_temp'
  | 'other';

export interface DetectedColumn {
  name: string;
  category: ColumnCategory;
  dataType: 'number' | 'text' | 'datetime';
};

export interface ColumnMapping {
  timestamp: string | null;
  energy: string | null;
  temperature: string | null;
  humidity: string | null;
  occupancy: string | null;
  building: string | null;
  floor: string | null;
  zone: string | null;
  outdoorTemp: string | null;
}

export interface CsvValidationResult {
  ok: boolean;
  error: 'empty' | 'malformed' | 'missing_columns' | 'unsupported' | 'no_energy' | 'no_timestamp' | null;
  message: string;
}

export interface CsvPreview {
  fileName: string;
  fileSize: number;
  headers: string[];
  rows: string[][];
  detectedColumns: DetectedColumn[];
  mapping: ColumnMapping;
  sample: string[][];
  recordCount: number;
  columnCount: number;
}

export interface ModuleCompatibility {
  id: ViewId;
  name: string;
  required: ColumnCategory[];
  supported: boolean;
  missingColumns: string[];
}

export interface StoredDataset {
  id: string;
  name: string;
  uploadedAt: string;
  recordCount: number;
  columnCount: number;
  fileSize: number;
  status: 'active' | 'stored';
  readings: HvacReading[];
  buildingId?: string | null;
  hasBuildingColumn?: boolean;
  buildingValues?: string[];
  qualityScore?: number;
  dateRange?: { start: string; end: string };
  originalHeaders?: string[];
  columnMapping?: ColumnMapping;
  detectedColumns?: DetectedColumn[];
}

export interface AnalysisRecord {
  id: string;
  name: string;
  createdAt: string;
  datasetName: string;
  datasetId?: string;
  selectedBuildingId?: string;
  selectedBuildingName?: string;
  timeRange: string;
  dataQualityScore: number;
  missingRecords: number;
  duplicateRecords: number;
  invalidRecords: number;
  anomalyCount: number;
  sensorFaultCount: number;
  forecastModel: string;
  forecastAccuracy: number;
  datasetRecordCount?: number;
  keyFindings: string[];
  recommendations: string[];
}

export interface ForecastEvaluation {
  mae: number;
  rmse: number;
  r2: number;
  mape: number;
  accuracy: number;
  actual: { date: string; value: number }[];
  predicted: { date: string; value: number }[];
  evaluationPeriod: string;
  dataPoints: number;
}

export interface AlertRecord {
  id: string;
  title: string;
  type: 'high_energy' | 'spike' | 'unoccupied_hvac' | 'sensor_fault' | 'severe_anomaly' | 'overnight_energy' | 'forecast_high' | 'poor_data_quality';
  severity: 'high' | 'medium' | 'low';
  detectedAt: string;
  affectedRoom: string;
  evidence: string;
  recommendedAction: string;
  status: 'active' | 'acknowledged' | 'resolved';
}

// ---- HVAC Intelligence modules ----

export type ModuleStatus =
  | 'ready'
  | 'running'
  | 'prediction_available'
  | 'missing_features'
  | 'insufficient_data'
  | 'dataset_incompatible';

export interface ModuleCapability {
  id: 'hvac-doctor' | 'comfortiq' | 'energyleak' | 'ventilationiq';
  name: string;
  status: ModuleStatus;
  statusLabel: string;
  available: boolean;
  missingFeatures: string[];
  note?: string;
}

// HVAC Monitor
export interface FaultFinding {
  id: string;
  floor: string;
  zone: string;
  date: string;
  hour: number;
  category: 'consumption_anomaly' | 'temperature_anomaly' | 'sensor_error' | 'sustained_high' | 'rapid_change';
  condition: 'normal' | 'abnormal';
  anomalyScore: number;
  possibleIssue: string;
  severity: 'high' | 'medium' | 'low';
  contributingSensors: string[];
  suggestedAction: string;
}

export interface HvacDoctorResult {
  equipmentCondition: 'normal' | 'attention_required' | 'critical';
  findings: FaultFinding[];
  anomalyScoreAvg: number;
  highSeverityCount: number;
  byFloor: { floor: string; count: number; avgScore: number }[];
}

// ComfortIQ
export interface ComfortReading {
  floor: string;
  date: string;
  hour: number;
  temperatureC: number;
  humidityPct: number;
  occupancy: number;
  classification: 'comfortable' | 'too_warm' | 'too_cold' | 'potential_discomfort' | 'insufficient_data';
  comfortScore: number | null;
  warning: string | null;
  recommendedAdjustment: string | null;
  explanation: string;
}

export interface ComfortIQResult {
  status: ModuleStatus;
  available: boolean;
  classificationCounts: Record<string, number>;
  avgComfortScore: number | null;
  worstRooms: { floor: string; avgScore: number | null; dominantIssue: string }[];
  sampleReadings: ComfortReading[];
  note: string;
}

// EnergyLeak
export interface EnergyPredictionPoint {
  date: string;
  actualKwh: number;
  predictedKwh: number;
  difference: number;
  isAbnormal: boolean;
}

export interface EnergyLeakResult {
  status: ModuleStatus;
  available: boolean;
  predictions: EnergyPredictionPoint[];
  metrics: { mae: number; rmse: number; r2: number; mape: number; accuracy: number };
  baselineAvg: number;
  totalOverconsumption: number;
  estimatedSavingsKwh: number;
  wastageRooms: { floor: string; overconsumption: number; pct: number }[];
  recommendations: string[];
  note: string;
}

// VentilationIQ
export interface VentilationIQResult {
  status: ModuleStatus;
  available: boolean;
  hasCO2: boolean;
  co2Readings: { floor: string; date: string; hour: number; co2: number; status: string }[];
  avgCO2: number | null;
  ventilationStatus: string;
  warning: string | null;
  recommendations: string[];
  note: string;
  // Populated when a CO₂ column is present
  peakCO2?: number;
  exceedPct?: number;
  byRoom?: { floor: string; avg: number; peak: number; pctAbove1000: number }[];
  forecast?: Co2Forecast;
}

// Cross-module insight
export interface CrossModuleInsight {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  modules: string[];
  description: string;
  recommendation: string;
}


// ---- Model evaluation & explainability ----

export interface ClassMetrics {
  classes: string[];
  confusion: number[][]; // [true][predicted]
  accuracy: number;
  precision: number[];
  recall: number[];
  f1: number[];
  support: number[];
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
}

export interface ShapImportance {
  feature: string;
  meanAbs: number;
  direction: 'increases' | 'decreases';
}

export interface ShapExplanation {
  label: string;
  base: number;
  output: number;
  unit: string;
  outputLabel: string;
  contributions: { feature: string; value: number; shap: number }[];
}

export interface FaultModelResult {
  available: boolean;
  reason?: string;
  labelSource: string;
  nTrain: number;
  nTest: number;
  positivesTrain: number;
  positivesTest: number;
  metrics: ClassMetrics | null;
  importance: ShapImportance[];
  examples: ShapExplanation[];
}

export interface EnergyModelResult {
  available: boolean;
  reason?: string;
  nTrain: number;
  nTest: number;
  metrics: { mae: number; rmse: number; r2: number; mape: number } | null;
  importance: ShapImportance[];
  examples: ShapExplanation[];
}

export interface ComfortModelResult {
  available: boolean;
  reason?: string;
  simulatedVotes: boolean;
  hasAirSpeed: boolean;
  nTrain: number;
  nTest: number;
  metrics: ClassMetrics | null;
  voteMae: number;
  baselineAccuracy: number;
  features: string[];
  importance: ShapImportance[];
  examples: ShapExplanation[];
}

export interface Co2Forecast {
  available: boolean;
  reason?: string;
  mae: number;
  rmse: number;
  backtestHours: number;
  future: { label: string; predicted: number; lower: number; upper: number }[];
  futureAbove1000: number;
}
