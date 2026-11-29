import type { HvacReading, DetectionSettings, StoredDataset, AnalysisRecord, AlertRecord, Building, CsvValidationResult, ColumnMapping, ColumnCategory, DetectedColumn, CsvPreview, ModuleCompatibility, ViewId } from '@/types';

const DB_NAME = 'hvac-energyiq';
const DB_VERSION = 2;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('datasets')) {
        db.createObjectStore('datasets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('analyses')) {
        db.createObjectStore('analyses', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('alerts')) {
        db.createObjectStore('alerts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('buildings')) {
        db.createObjectStore('buildings', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---- Datasets ----

export async function saveDataset(ds: StoredDataset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('datasets', 'readwrite');
    tx.objectStore('datasets').put(ds);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getAllDatasets(): Promise<StoredDataset[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('datasets', 'readonly');
    const req = tx.objectStore('datasets').getAll();
    req.onsuccess = () => { db.close(); resolve(req.result as StoredDataset[]); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getDataset(id: string): Promise<StoredDataset | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('datasets', 'readonly');
    const req = tx.objectStore('datasets').get(id);
    req.onsuccess = () => { db.close(); resolve(req.result as StoredDataset | undefined); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function deleteDataset(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('datasets', 'readwrite');
    tx.objectStore('datasets').delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function renameDataset(id: string, name: string): Promise<void> {
  const ds = await getDataset(id);
  if (ds) {
    ds.name = name;
    await saveDataset(ds);
  }
}

// ---- Analysis History ----

export async function saveAnalysis(rec: AnalysisRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('analyses', 'readwrite');
    tx.objectStore('analyses').put(rec);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getAllAnalyses(): Promise<AnalysisRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('analyses', 'readonly');
    const req = tx.objectStore('analyses').getAll();
    req.onsuccess = () => { db.close(); resolve(req.result as AnalysisRecord[]); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getAnalysis(id: string): Promise<AnalysisRecord | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('analyses', 'readonly');
    const req = tx.objectStore('analyses').get(id);
    req.onsuccess = () => { db.close(); resolve(req.result as AnalysisRecord | undefined); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function deleteAnalysis(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('analyses', 'readwrite');
    tx.objectStore('analyses').delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function renameAnalysis(id: string, name: string): Promise<void> {
  const rec = await getAnalysis(id);
  if (rec) {
    rec.name = name;
    await saveAnalysis(rec);
  }
}

// ---- Settings ----

export async function getSettings(): Promise<DetectionSettings | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const req = tx.objectStore('settings').get('detection');
    req.onsuccess = () => { db.close(); resolve((req.result?.value as DetectionSettings) || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function saveSettings(settings: DetectionSettings): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readwrite');
    tx.objectStore('settings').put({ key: 'detection', value: settings });
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

// ---- Alerts ----

export async function getAllAlerts(): Promise<AlertRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('alerts', 'readonly');
    const req = tx.objectStore('alerts').getAll();
    req.onsuccess = () => { db.close(); resolve(req.result as AlertRecord[]); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function saveAlerts(alerts: AlertRecord[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('alerts', 'readwrite');
    const store = tx.objectStore('alerts');
    store.clear();
    for (const a of alerts) store.put(a);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function updateAlertStatus(id: string, status: 'acknowledged' | 'resolved'): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('alerts', 'readwrite');
    const store = tx.objectStore('alerts');
    const req = store.get(id);
    req.onsuccess = () => {
      const alert = req.result as AlertRecord;
      if (alert) {
        alert.status = status;
        store.put(alert);
      }
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

// ---- Optional extended columns (CO₂, air speed, comfort votes) ----
const CO2_HEADERS = ['co2', 'co₂', 'co2_ppm', 'co2ppm', 'co2_level', 'carbon_dioxide', 'carbondioxide'];
const AIR_HEADERS = ['airspeed', 'air_speed', 'air_speed_ms', 'air_velocity', 'airvelocity', 'air_velocity_ms'];
const VOTE_HEADERS = ['comfort_vote', 'comfortvote', 'occupant_vote', 'occupantvote', 'occupant_votes', 'votes', 'vote', 'thermal_sensation', 'thermalsensation', 'tsv'];
const findHeader = (headers: string[], names: string[]) =>
  headers.findIndex((h) => names.includes(h.trim().toLowerCase().replace(/[\s-]+/g, '_')));
const numOrUndef = (cols: string[], i: number): number | undefined => {
  if (i < 0) return undefined;
  const v = parseFloat(cols[i]);
  return Number.isFinite(v) ? v : undefined;
};

// ---- CSV parsing ----

export function parseCSV(text: string): { readings: HvacReading[]; hasBuildingColumn: boolean; buildingValues: string[] } {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return { readings: [], hasBuildingColumn: false, buildingValues: [] };
  const headers = lines[0].split(',').map((h) => h.trim());
  const readings: HvacReading[] = [];

  const findIdx = (names: string[]) => headers.findIndex((h) => names.includes(h.toLowerCase()));

  const idx = {
    id: findIdx(['id']),
    timestamp: findIdx(['timestamp']),
    date: findIdx(['date']),
    hour: findIdx(['hour']),
    floor: findIdx(['floor', 'room']),
    zone: findIdx(['zone', 'hvacunit', 'unit']),
    electricity: findIdx(['electricitykwh', 'electricity', 'kwh']),
    temp: findIdx(['temperaturec', 'temperature', 'temp']),
    humidity: findIdx(['humiditypct', 'humidity']),
    occupancy: findIdx(['occupancy', 'occupants']),
    outdoorTemp: findIdx(['outdoortempc', 'outdoortemp', 'outdoor_temp']),
    building: findIdx(['building', 'block', 'buildingname', 'building_name', 'facility', 'site']),
    co2: findHeader(headers, CO2_HEADERS),
    airSpeed: findHeader(headers, AIR_HEADERS),
    vote: findHeader(headers, VOTE_HEADERS),
  };

  const hasBuildingColumn = idx.building >= 0;
  const buildingSet = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 4) continue;

    const date = idx.date >= 0 ? cols[idx.date] : '';
    const hour = idx.hour >= 0 ? parseInt(cols[idx.hour]) || 0 : 0;
    const floor = idx.floor >= 0 ? cols[idx.floor] : 'Unknown';
    const zone = idx.zone >= 0 ? cols[idx.zone] : 'HVAC Unit A';
    const elec = idx.electricity >= 0 ? parseFloat(cols[idx.electricity]) : NaN;
    const temp = idx.temp >= 0 ? parseFloat(cols[idx.temp]) : NaN;
    const humid = idx.humidity >= 0 ? parseFloat(cols[idx.humidity]) : NaN;
    const occ = idx.occupancy >= 0 ? parseFloat(cols[idx.occupancy]) : 0;
    const outdoor = idx.outdoorTemp >= 0 ? parseFloat(cols[idx.outdoorTemp]) : 20;
    const building = hasBuildingColumn ? cols[idx.building] : undefined;

    if (building) buildingSet.add(building);

    const hasMissing = Number.isNaN(elec) || Number.isNaN(temp);
    const isInconsistent = !hasMissing && elec > 0 && elec > 500;
    const isDuplicate = false;

    readings.push({
      id: idx.id >= 0 ? cols[idx.id] : `csv-${i}`,
      timestamp: idx.timestamp >= 0 ? cols[idx.timestamp] : `${date}T${String(hour).padStart(2, '0')}:00:00`,
      date,
      hour,
      floor,
      zone,
      electricityKwh: elec,
      temperatureC: temp,
      humidityPct: humid,
      occupancy: occ,
      outdoorTempC: outdoor,
      hasMissingValue: hasMissing,
      isDuplicate,
      isInconsistent,
      buildingColumnValue: building,
      co2Ppm: numOrUndef(cols, idx.co2),
      airSpeedMs: numOrUndef(cols, idx.airSpeed),
      comfortVote: numOrUndef(cols, idx.vote),
    });
  }

  return { readings, hasBuildingColumn, buildingValues: Array.from(buildingSet) };
}

// ---- CSV validation, detection, preview ----

const COLUMN_HINTS: Record<ColumnCategory, string[]> = {
  timestamp: ['timestamp', 'time', 'datetime', 'date_time', 'date', 'ts', 'recorded_at', 'reading_time', 'measurement_time', 'created_at'],
  energy: ['electricitykwh', 'electricity', 'kwh', 'energy', 'power', 'consumption', 'energy_kwh', 'power_kw', 'electricity_kwh', 'energy_consumption', 'usage_kwh', 'load_kw', 'demand_kw', 'kwh_consumed'],
  temperature: ['temperaturec', 'temperature', 'temp', 'tempc', 'temperature_c', 'indoor_temp', 'room_temp', 'internal_temp', 'temp_c'],
  humidity: ['humiditypct', 'humidity', 'humidity_pct', 'relative_humidity', 'rh'],
  occupancy: ['occupancy', 'occupants', 'occupant_count', 'people_count', 'count', 'presence'],
  building: ['building', 'block', 'buildingname', 'building_name', 'facility', 'site', 'building_id', 'buildingid'],
  floor: ['floor', 'room', 'floor_id', 'level', 'storey', 'story', 'room_id', 'room_id', 'space'],
  zone: ['zone', 'hvacunit', 'hvac_unit', 'unit', 'hvac_unit_id', 'unit_id', 'ahu', 'equipment'],
  outdoor_temp: ['outdoortempc', 'outdoortemp', 'outdoor_temp', 'outdoor_temperature', 'ambient_temp', 'external_temp', 'outside_temp'],
  other: [],
};

const MODULE_REQUIREMENTS: { id: ViewId; name: string; required: ColumnCategory[] }[] = [
  { id: 'overview', name: 'Dashboard Overview', required: ['energy'] },
  { id: 'data-quality', name: 'Data Quality Assessment', required: ['energy'] },
  { id: 'energy-trends', name: 'Energy Consumption Trends', required: ['energy', 'timestamp'] },
  { id: 'anomalies', name: 'Anomaly Detection', required: ['energy', 'timestamp'] },
  { id: 'forecast', name: 'Energy Forecasting', required: ['energy', 'timestamp'] },
  { id: 'floor-analysis', name: 'Room-wise Analysis', required: ['energy', 'floor'] },
  { id: 'live-monitoring', name: 'Live Monitoring', required: ['energy', 'floor'] },
  { id: 'sensor-monitoring', name: 'Sensor Monitoring', required: ['energy', 'floor'] },
  { id: 'recommendations', name: 'Energy Recommendations', required: ['energy', 'occupancy'] },
  { id: 'performance-score', name: 'Performance Score', required: ['energy', 'timestamp'] },
  { id: 'correlation', name: 'Correlation Analysis', required: ['energy', 'temperature'] },
  { id: 'comparison', name: 'Building Comparison', required: ['energy', 'building'] },
  { id: 'alerts', name: 'Alert Center', required: ['energy', 'floor'] },
  { id: 'report', name: 'Report Export', required: ['energy'] },
];

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === '\t') {
      current.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      current.push(field);
      field = '';
      if (current.some((c) => c.trim() !== '')) rows.push(current);
      current = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || current.length > 0) {
    current.push(field);
    if (current.some((c) => c.trim() !== '')) rows.push(current);
  }
  return rows;
}

function detectDataType(samples: string[]): 'number' | 'text' | 'datetime' {
  const nonEmpty = samples.filter((s) => s.trim() !== '');
  if (nonEmpty.length === 0) return 'text';
  const numericCount = nonEmpty.filter((s) => !Number.isNaN(parseFloat(s)) && /^-?\d+(\.\d+)?$/.test(s.trim())).length;
  if (numericCount / nonEmpty.length > 0.8) return 'number';
  const datetimeCount = nonEmpty.filter((s) => !Number.isNaN(Date.parse(s))).length;
  if (datetimeCount / nonEmpty.length > 0.7) return 'datetime';
  return 'text';
}

function detectCategory(header: string, samples: string[]): ColumnCategory {
  const h = header.toLowerCase().replace(/[\s_-]+/g, '');
  for (const cat of Object.keys(COLUMN_HINTS) as ColumnCategory[]) {
    if (cat === 'other') continue;
    for (const hint of COLUMN_HINTS[cat]) {
      const normHint = hint.replace(/[\s_-]+/g, '');
      if (h === normHint || h.includes(normHint)) return cat;
    }
  }
  const type = detectDataType(samples);
  if (type === 'datetime') return 'timestamp';
  if (type === 'number' && /kwh|kw|energy|power|consum|load|demand|usage/i.test(header)) return 'energy';
  return 'other';
}

export function validateCsvText(text: string): CsvValidationResult {
  if (!text || text.trim() === '') {
    return { ok: false, error: 'empty', message: 'The file is empty.' };
  }
  const rows = parseCsvRows(text);
  if (rows.length === 0) {
    return { ok: false, error: 'empty', message: 'The file is empty or contains no readable rows.' };
  }
  if (rows.length < 2) {
    return { ok: false, error: 'malformed', message: 'The file has a header but no data rows.' };
  }
  const headers = rows[0].map((h) => h.trim());
  const headerSet = new Set(headers.map((h) => h.toLowerCase()));
  if (headers.length < 2 || headers.some((h) => h === '')) {
    return { ok: false, error: 'malformed', message: 'The CSV header row is malformed or has empty column names.' };
  }
  // Detect at least one energy-like column and one timestamp/date column
  const hasEnergy = (Object.keys(COLUMN_HINTS) as ColumnCategory[]).some((cat) => {
    if (cat !== 'energy') return false;
    return COLUMN_HINTS[cat].some((hint) => {
      const norm = hint.replace(/[\s_-]+/g, '');
      return [...headerSet].some((h) => { const hn = h.replace(/[\s_-]+/g, ''); return hn === norm || hn.includes(norm); });
    });
  });
  const hasTime = (['timestamp', 'datetime', 'date', 'time'] as string[]).some((hint) => {
    const norm = hint.replace(/[\s_-]+/g, '');
    return [...headerSet].some((h) => { const hn = h.replace(/[\s_-]+/g, ''); return hn === norm || hn.includes(norm); });
  });
  // Build detected columns to confirm
  const detected = detectColumns(headers, rows.slice(1));
  const mapping = buildMapping(detected);
  if (!mapping.energy) {
    return { ok: false, error: 'no_energy', message: 'No energy/electricity/consumption column detected. Required for HVAC analytics.' };
  }
  if (!mapping.timestamp && !hasTime) {
    return { ok: false, error: 'no_timestamp', message: 'No timestamp/date column detected. Required for time-series analytics.' };
  }
  if (detected.length < 2) {
    return { ok: false, error: 'missing_columns', message: 'Not enough columns detected for analysis.' };
  }
  void hasEnergy; void hasTime;
  return { ok: true, error: null, message: 'Valid CSV file.' };
}

export function detectColumns(headers: string[], dataRows: string[][]): DetectedColumn[] {
  const sampleRows = dataRows.slice(0, 50);
  return headers.map((h, i) => {
    const samples = sampleRows.map((r) => r[i] ?? '');
    const category = detectCategory(h, samples);
    const dataType = category === 'other' ? detectDataType(samples) : (category === 'timestamp' ? 'datetime' : (['energy', 'temperature', 'humidity', 'occupancy', 'outdoor_temp'].includes(category) ? 'number' : 'text'));
    return { name: h, category, dataType };
  });
}

export function buildMapping(detected: DetectedColumn[]): ColumnMapping {
  const pick = (cat: ColumnCategory) => detected.find((d) => d.category === cat)?.name ?? null;
  return {
    timestamp: pick('timestamp'),
    energy: pick('energy'),
    temperature: pick('temperature'),
    humidity: pick('humidity'),
    occupancy: pick('occupancy'),
    building: pick('building'),
    floor: pick('floor'),
    zone: pick('zone'),
    outdoorTemp: pick('outdoor_temp'),
  };
}

export function buildCsvPreview(file: File, text: string): CsvPreview {
  const rows = parseCsvRows(text);
  const headers = rows.length > 0 ? rows[0].map((h) => h.trim()) : [];
  const dataRows = rows.slice(1);
  const detected = detectColumns(headers, dataRows);
  const mapping = buildMapping(detected);
  const recordCount = dataRows.filter((r) => r.some((c) => c.trim() !== '')).length;
  return {
    fileName: file.name,
    fileSize: file.size,
    headers,
    rows: dataRows.slice(0, 20),
    detectedColumns: detected,
    mapping,
    sample: dataRows.slice(0, 20),
    recordCount,
    columnCount: headers.length,
  };
}

export function buildReadingsFromMapping(
  headers: string[],
  dataRows: string[][],
  mapping: ColumnMapping
): { readings: HvacReading[]; hasBuildingColumn: boolean; buildingValues: string[] } {
  const idx = (name: string | null) => (name ? headers.findIndex((h) => h.toLowerCase() === name.toLowerCase()) : -1);
  const i = {
    timestamp: idx(mapping.timestamp),
    energy: idx(mapping.energy),
    temp: idx(mapping.temperature),
    humidity: idx(mapping.humidity),
    occupancy: idx(mapping.occupancy),
    building: idx(mapping.building),
    floor: idx(mapping.floor),
    zone: idx(mapping.zone),
    outdoor: idx(mapping.outdoorTemp),
  };
  const extra = {
    co2: findHeader(headers, CO2_HEADERS),
    airSpeed: findHeader(headers, AIR_HEADERS),
    vote: findHeader(headers, VOTE_HEADERS),
  };
  const hasBuildingColumn = i.building >= 0;
  const buildingSet = new Set<string>();
  const readings: HvacReading[] = [];

  for (let r = 0; r < dataRows.length; r++) {
    const cols = dataRows[r];
    if (!cols.some((c) => c.trim() !== '')) continue;

    const tsRaw = i.timestamp >= 0 ? cols[i.timestamp]?.trim() : '';
    let date = '';
    let hour = 0;
    let timestamp = '';
    if (tsRaw) {
      const parsed = new Date(tsRaw);
      if (!Number.isNaN(parsed.getTime())) {
        timestamp = parsed.toISOString();
        date = parsed.toISOString().slice(0, 10);
        hour = parsed.getUTCHours();
      } else {
        // Try date-only
        const d = tsRaw.length >= 10 ? new Date(tsRaw.slice(0, 10)) : null;
        if (d && !Number.isNaN(d.getTime())) {
          timestamp = d.toISOString();
          date = d.toISOString().slice(0, 10);
          hour = 0;
        } else {
          date = tsRaw;
          timestamp = tsRaw;
        }
      }
    }

    const elec = i.energy >= 0 ? parseFloat(cols[i.energy]) : NaN;
    const temp = i.temp >= 0 ? parseFloat(cols[i.temp]) : NaN;
    const humid = i.humidity >= 0 ? parseFloat(cols[i.humidity]) : NaN;
    const occ = i.occupancy >= 0 ? parseFloat(cols[i.occupancy]) : 0;
    const outdoor = i.outdoor >= 0 ? parseFloat(cols[i.outdoor]) : 20;
    const floor = i.floor >= 0 ? cols[i.floor]?.trim() || 'Unknown' : 'Unknown';
    const zone = i.zone >= 0 ? cols[i.zone]?.trim() || 'HVAC Unit A' : 'HVAC Unit A';
    const building = hasBuildingColumn ? cols[i.building]?.trim() : undefined;
    if (building) buildingSet.add(building);

    const hasMissing = Number.isNaN(elec) || Number.isNaN(temp);
    const isInconsistent = !hasMissing && elec > 0 && elec > 500;

    readings.push({
      id: `csv-${r}`,
      timestamp,
      date,
      hour,
      floor,
      zone,
      electricityKwh: elec,
      temperatureC: temp,
      humidityPct: humid,
      occupancy: occ,
      outdoorTempC: outdoor,
      hasMissingValue: hasMissing,
      isDuplicate: false,
      isInconsistent,
      buildingColumnValue: building,
      co2Ppm: numOrUndef(cols, extra.co2),
      airSpeedMs: numOrUndef(cols, extra.airSpeed),
      comfortVote: numOrUndef(cols, extra.vote),
    });
  }

  return { readings, hasBuildingColumn, buildingValues: Array.from(buildingSet) };
}

export function computeDatasetMetadata(readings: HvacReading[]): { qualityScore: number; dateRange: { start: string; end: string } } {
  if (readings.length === 0) {
    return { qualityScore: 0, dateRange: { start: '', end: '' } };
  }
  const complete = readings.filter((r) => !r.hasMissingValue).length;
  const unique = new Set(readings.map((r) => `${r.date}-${r.hour}-${r.floor}-${r.zone}`)).size;
  const consistent = readings.filter((r) => !r.isInconsistent).length;
  const completeness = (complete / readings.length) * 100;
  const uniqueness = (unique / readings.length) * 100;
  const consistency = (consistent / readings.length) * 100;
  const qualityScore = Math.round((completeness * 0.4 + uniqueness * 0.3 + consistency * 0.3));
  const dates = readings.map((r) => r.date).filter(Boolean).sort();
  return {
    qualityScore,
    dateRange: { start: dates[0] || '', end: dates[dates.length - 1] || '' },
  };
}

export function getModuleCompatibility(detectedColumns: DetectedColumn[], mapping: ColumnMapping): ModuleCompatibility[] {
  const present = new Set<ColumnCategory>(detectedColumns.map((d) => d.category));
  // Ensure mapped categories count as present even if detection was overridden
  (Object.keys(mapping) as (keyof ColumnMapping)[]).forEach((k) => {
    if (mapping[k]) {
      const cat: ColumnCategory = k === 'outdoorTemp' ? 'outdoor_temp' : (k as ColumnCategory);
      present.add(cat);
    }
  });
  return MODULE_REQUIREMENTS.map((m) => {
    const missing = m.required.filter((c) => !present.has(c));
    return {
      id: m.id,
      name: m.name,
      required: m.required,
      supported: missing.length === 0,
      missingColumns: missing.map((c) => c.replace('_', ' ')),
    };
  });
}

export function datasetToCsv(ds: StoredDataset): string {
  const headers = ds.originalHeaders && ds.originalHeaders.length > 0
    ? ds.originalHeaders
    : ['timestamp', 'floor', 'zone', 'electricityKwh', 'temperatureC', 'humidityPct', 'occupancy', 'outdoorTempC'];
  const map = ds.columnMapping;
  const esc = (v: string) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const lines = [headers.map(esc).join(',')];
  for (const r of ds.readings) {
    const row = headers.map((h) => {
      const lower = h.toLowerCase();
      if (map) {
        if (lower === (map.timestamp || '').toLowerCase()) return r.timestamp;
        if (lower === (map.energy || '').toLowerCase()) return Number.isNaN(r.electricityKwh) ? '' : String(r.electricityKwh);
        if (lower === (map.temperature || '').toLowerCase()) return Number.isNaN(r.temperatureC) ? '' : String(r.temperatureC);
        if (lower === (map.humidity || '').toLowerCase()) return Number.isNaN(r.humidityPct) ? '' : String(r.humidityPct);
        if (lower === (map.occupancy || '').toLowerCase()) return String(r.occupancy);
        if (lower === (map.building || '').toLowerCase()) return r.buildingColumnValue || '';
        if (lower === (map.floor || '').toLowerCase()) return r.floor;
        if (lower === (map.zone || '').toLowerCase()) return r.zone;
        if (lower === (map.outdoorTemp || '').toLowerCase()) return String(r.outdoorTempC);
      }
      // Fallback to standard field names
      if (lower === 'timestamp' || lower === 'date' || lower === 'datetime') return r.timestamp;
      if (lower.includes('kwh') || lower.includes('electricity') || lower.includes('energy')) return Number.isNaN(r.electricityKwh) ? '' : String(r.electricityKwh);
      if (lower.includes('temp') && !lower.includes('outdoor')) return Number.isNaN(r.temperatureC) ? '' : String(r.temperatureC);
      if (lower.includes('humidity')) return Number.isNaN(r.humidityPct) ? '' : String(r.humidityPct);
      if (lower.includes('occupan')) return String(r.occupancy);
      if (lower.includes('outdoor')) return String(r.outdoorTempC);
      if (lower.includes('floor') || lower.includes('room')) return r.floor;
      if (lower.includes('zone') || lower.includes('unit')) return r.zone;
      if (lower.includes('building')) return r.buildingColumnValue || '';
      return '';
    });
    lines.push(row.map(esc).join(','));
  }
  return lines.join('\n');
}

// ---- Buildings ----

export async function getAllBuildings(): Promise<Building[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('buildings', 'readonly');
    const req = tx.objectStore('buildings').getAll();
    req.onsuccess = () => { db.close(); resolve(req.result as Building[]); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function saveBuilding(b: Building): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('buildings', 'readwrite');
    tx.objectStore('buildings').put(b);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function deleteBuilding(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('buildings', 'readwrite');
    tx.objectStore('buildings').delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function saveAllBuildings(buildings: Building[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('buildings', 'readwrite');
    const store = tx.objectStore('buildings');
    store.clear();
    for (const b of buildings) store.put(b);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
