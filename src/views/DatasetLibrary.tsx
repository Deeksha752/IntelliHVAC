import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Database, Upload, Search, Trash2, Eye, Check, FileText, RefreshCw, X, Download,
  AlertTriangle, Zap, Clock, ShieldCheck, Sparkles, BarChart3, Activity, TrendingUp,
  FileUp, Layers, Building2, Droplets, Users, Thermometer, Hash,
} from 'lucide-react';
import type {
  ViewId, StoredDataset, HvacReading, CsvPreview, ColumnMapping, ColumnCategory, DetectedColumn, ModuleCompatibility,
} from '@/types';
import { generateHvacData } from '@/data/generator';
import { Badge } from '@/components/Badge';
import {
  getAllDatasets, saveDataset, deleteDataset, renameDataset,
  buildCsvPreview, buildReadingsFromMapping, validateCsvText,
  detectColumns, buildMapping, computeDatasetMetadata, getModuleCompatibility, datasetToCsv,
} from '@/lib/db';
import { formatNumber, classNames } from '@/lib/format';

interface DatasetLibraryProps {
  onNavigate?: (v: ViewId) => void;
  activeDatasetId: string | null;
  onSelectDataset: (id: string, readings: HvacReading[], name: string) => void;
}

const MAX_ROWS = 15000;

const REQUIRED_COLUMNS = [
  { label: 'timestamp', hint: 'ISO datetime or date' },
  { label: 'energy', hint: 'kWh / electricity' },
];

const OPTIONAL_COLUMNS = [
  { label: 'floor', hint: 'floor / level', icon: Layers },
  { label: 'temperature', hint: '°C indoor', icon: Thermometer },
  { label: 'occupancy', hint: 'people count', icon: Users },
  { label: 'building', hint: 'facility / site', icon: Building2 },
  { label: 'room', hint: 'room / zone', icon: Hash },
  { label: 'humidity', hint: '% relative', icon: Droplets },
  { label: 'sensor_id', hint: 'sensor / unit', icon: Activity },
];

const PIPELINE_STAGES = [
  { n: '01', title: 'Quality Assessment', text: 'Completeness, uniqueness and consistency scored across every column and floor.', icon: ShieldCheck },
  { n: '02', title: 'Cleaning', text: 'Missing values, duplicates and out-of-range readings are flagged and isolated.', icon: Sparkles },
  { n: '03', title: 'Consumption Analytics', text: 'Daily and hourly totals, floor breakdowns and efficiency scores computed.', icon: BarChart3 },
  { n: '04', title: 'Anomaly Detection', text: 'Statistical z-score spikes, dips and sustained-high consumption flagged.', icon: Activity },
  { n: '05', title: 'Next-Day Forecast', text: 'Seasonal trend model projects the next 7 days with confidence bounds.', icon: TrendingUp },
];

const MAPPING_FIELDS: { key: keyof ColumnMapping; label: string; category: ColumnCategory; required: boolean }[] = [
  { key: 'timestamp', label: 'Timestamp', category: 'timestamp', required: true },
  { key: 'energy', label: 'Energy', category: 'energy', required: true },
  { key: 'temperature', label: 'Temperature', category: 'temperature', required: false },
  { key: 'humidity', label: 'Humidity', category: 'humidity', required: false },
  { key: 'occupancy', label: 'Occupancy', category: 'occupancy', required: false },
  { key: 'building', label: 'Building', category: 'building', required: false },
  { key: 'floor', label: 'Floor / Room', category: 'floor', required: false },
  { key: 'zone', label: 'Zone / Sensor', category: 'zone', required: false },
  { key: 'outdoorTemp', label: 'Outdoor Temp', category: 'outdoor_temp', required: false },
];

function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function parseAllRows(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += ch;
    } else if (ch === '"') { inQuotes = true; }
    else if (ch === ',' || ch === '\t') { current.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      current.push(field); field = '';
      if (current.some((c) => c.trim() !== '')) rows.push(current);
      current = [];
    } else { field += ch; }
  }
  if (field !== '' || current.length > 0) { current.push(field); if (current.some((c) => c.trim() !== '')) rows.push(current); }
  return rows;
}

export function DatasetLibrary({ onSelectDataset, activeDatasetId }: DatasetLibraryProps) {
  const [datasets, setDatasets] = useState<StoredDataset[]>([]);
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState<StoredDataset | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [loading, setLoading] = useState(true);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fullRowsRef = useRef<string[][]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await getAllDatasets();
      setDatasets(all.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleFile = async (file: File) => {
    setUploadError(null);
    setCsvPreview(null);
    setMapping(null);
    if (file.size === 0) { setUploadError('The selected file is empty (0 bytes).'); return; }
    if (!/\.csv$/i.test(file.name)) { setUploadError('Unsupported format. Please upload a .csv file.'); return; }
    let text: string;
    try { text = await file.text(); } catch { setUploadError('Could not read the file. Please try again.'); return; }
    const validation = validateCsvText(text);
    if (!validation.ok) { setUploadError(validation.message); return; }
    const allRows = parseAllRows(text);
    const dataRows = allRows.slice(1);
    if (dataRows.length > MAX_ROWS) {
      setUploadError(`File has ${formatNumber(dataRows.length)} rows. The maximum supported is ${formatNumber(MAX_ROWS)} rows. Please split the file.`);
      return;
    }
    fullRowsRef.current = dataRows;
    const built = buildCsvPreview(file, text);
    setCsvPreview(built);
    setMapping(built.mapping);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const handleMappingChange = (field: keyof ColumnMapping, value: string) => {
    if (!mapping) return;
    setMapping({ ...mapping, [field]: value || null });
  };

  const handleConfirmImport = async () => {
    if (!csvPreview || !mapping) return;
    if (!mapping.energy || !mapping.timestamp) {
      setUploadError('Timestamp and energy columns are both required for import.');
      return;
    }
    setProcessing(true);
    try {
      const { readings, hasBuildingColumn, buildingValues } = buildReadingsFromMapping(
        csvPreview.headers, fullRowsRef.current, mapping
      );
      if (readings.length === 0) { setUploadError('No valid data rows could be parsed from this file.'); setProcessing(false); return; }
      const { qualityScore, dateRange } = computeDatasetMetadata(readings);
      const id = `ds-${Date.now()}`;
      const ds: StoredDataset = {
        id,
        name: csvPreview.fileName.replace(/\.csv$/i, ''),
        uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        recordCount: readings.length,
        columnCount: csvPreview.headers.length,
        fileSize: csvPreview.fileSize,
        status: 'stored',
        readings,
        buildingId: null,
        hasBuildingColumn,
        buildingValues,
        qualityScore,
        dateRange,
        originalHeaders: csvPreview.headers,
        columnMapping: mapping,
        detectedColumns: csvPreview.detectedColumns,
      };
      await saveDataset(ds);
      setCsvPreview(null);
      setMapping(null);
      fullRowsRef.current = [];
      if (fileInputRef.current) fileInputRef.current.value = '';
      await load();
    } catch {
      setUploadError('Failed to import the CSV file. Please check the format.');
    }
    setProcessing(false);
  };

  const handleCancelImport = () => {
    setCsvPreview(null);
    setMapping(null);
    setUploadError(null);
    fullRowsRef.current = [];
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSample = async () => {
    const readings = generateHvacData({ days: 30, startDate: '2025-10-20', seed: Date.now() % 10000, injectIssues: true });
    const { qualityScore, dateRange } = computeDatasetMetadata(readings);
    const id = `ds-sample-${Date.now()}`;
    const ds: StoredDataset = {
      id, name: `Sample HVAC Dataset ${new Date().toLocaleDateString()}`,
      uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      recordCount: readings.length, columnCount: 14, fileSize: readings.length * 80, status: 'stored', readings,
      qualityScore, dateRange,
      originalHeaders: ['timestamp', 'floor', 'zone', 'electricityKwh', 'temperatureC', 'humidityPct', 'occupancy', 'outdoorTempC'],
      columnMapping: { timestamp: 'timestamp', energy: 'electricityKwh', temperature: 'temperatureC', humidity: 'humidityPct', occupancy: 'occupancy', building: null, floor: 'floor', zone: 'zone', outdoorTemp: 'outdoorTempC' },
      detectedColumns: [
        { name: 'timestamp', category: 'timestamp', dataType: 'datetime' },
        { name: 'floor', category: 'floor', dataType: 'text' },
        { name: 'zone', category: 'zone', dataType: 'text' },
        { name: 'electricityKwh', category: 'energy', dataType: 'number' },
        { name: 'temperatureC', category: 'temperature', dataType: 'number' },
        { name: 'humidityPct', category: 'humidity', dataType: 'number' },
        { name: 'occupancy', category: 'occupancy', dataType: 'number' },
        { name: 'outdoorTempC', category: 'outdoor_temp', dataType: 'number' },
      ],
    };
    await saveDataset(ds);
    await load();
  };

  const handleActivate = async (ds: StoredDataset) => {
    onSelectDataset(ds.id, ds.readings, ds.name);
    const updated = datasets.map((d) => ({ ...d, status: (d.id === ds.id ? 'active' : 'stored') as 'active' | 'stored' }));
    setDatasets(updated);
    for (const d of updated) await saveDataset(d);
  };

  const handleDelete = async (id: string) => { await deleteDataset(id); setConfirmDelete(null); await load(); };

  const handleRename = async (id: string) => {
    if (renameValue.trim()) { await renameDataset(id, renameValue.trim()); setRenaming(null); await load(); }
  };

  const handleDownload = (ds: StoredDataset) => {
    const csv = datasetToCsv(ds);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${ds.name.replace(/[^a-z0-9-_]+/gi, '_')}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  const filtered = datasets.filter((d) => d.name.toLowerCase().includes(search.toLowerCase()));
  const compatibility = useMemo<ModuleCompatibility[]>(() => {
    if (!csvPreview || !mapping) return [];
    return getModuleCompatibility(csvPreview.detectedColumns, mapping);
  }, [csvPreview, mapping]);

  const previewDatasetCompatibility = useMemo<ModuleCompatibility[]>(() => {
    if (!preview) return [];
    const detected = preview.detectedColumns && preview.detectedColumns.length > 0
      ? preview.detectedColumns
      : detectColumns(preview.originalHeaders || [], preview.readings.slice(0, 50).map((r) => [r.timestamp, r.floor, r.zone, String(r.electricityKwh), String(r.temperatureC), String(r.humidityPct), String(r.occupancy), String(r.outdoorTempC)]));
    const map = preview.columnMapping || buildMapping(detected);
    return getModuleCompatibility(detected, map);
  }, [preview]);

  const canImport = mapping !== null && !!mapping.timestamp && !!mapping.energy && !processing;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Datasets &amp; Import</h1>
        <p className="mt-1 text-sm text-slate-400">Upload a BMS or metering export and run the energy data pipeline.</p>
      </div>

      {/* Pipeline section */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm">
        <div className="mb-4 flex items-center gap-2">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">Analysis Pipeline</span>
          <span className="font-mono text-xs uppercase tracking-[0.15em] text-slate-600">— Applied to Every Import</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE_STAGES.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={s.n} className="relative rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-cyan-400">{s.n}</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20">
                    <Icon size={16} />
                  </div>
                </div>
                <h3 className="text-sm font-semibold text-white">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{s.text}</p>
                {i < PIPELINE_STAGES.length - 1 && (
                  <div className="absolute -right-1.5 top-1/2 hidden h-px w-3 bg-slate-700 lg:block" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-panel layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* LEFT — Import panel */}
        <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm">
          <div className="mb-4">
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">Import HVAC Export</span>
            <h2 className="mt-1 text-lg font-semibold text-white">CSV Upload</h2>
          </div>

          {/* Drop zone */}
          {!csvPreview && (
            <>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={classNames(
                  'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-all',
                  dragOver ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-700 bg-slate-950/40 hover:border-cyan-500/50 hover:bg-slate-900/60'
                )}
              >
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400 ring-4 ring-cyan-500/10">
                  <FileUp size={26} />
                </div>
                <p className="text-sm font-medium text-slate-200">Drag &amp; drop your CSV here</p>
                <p className="mt-1 text-xs text-slate-500">or click to browse files</p>
                <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </div>

              {/* Requirements */}
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Required Columns</span>
                  {REQUIRED_COLUMNS.map((c) => (
                    <span key={c.label} className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs text-cyan-300">
                      {c.label} <span className="text-cyan-600/70">· {c.hint}</span>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Optional (Auto-Detected)</span>
                  {OPTIONAL_COLUMNS.map((c) => {
                    const Icon = c.icon;
                    return (
                      <span key={c.label} className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 font-mono text-xs text-slate-300">
                        <Icon size={11} className="text-slate-500" /> {c.label} <span className="text-slate-600">· {c.hint}</span>
                      </span>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
                  <AlertTriangle size={14} className="flex-shrink-0 text-amber-400" />
                  <span className="text-xs text-amber-300">Row limit: <strong className="font-semibold">{formatNumber(MAX_ROWS)}</strong> rows per file. Larger exports must be split.</span>
                </div>
                <button onClick={handleLoadSample} className="flex items-center gap-2 text-xs font-medium text-slate-400 transition-colors hover:text-cyan-400">
                  <RefreshCw size={13} /> Or generate a synthetic sample dataset
                </button>
              </div>
            </>
          )}

          {/* Upload error */}
          {uploadError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
              <span>{uploadError}</span>
              <button onClick={() => setUploadError(null)} className="ml-auto text-rose-400 hover:text-rose-200"><X size={14} /></button>
            </div>
          )}

          {/* Preview + mapping before import */}
          {csvPreview && mapping && (
            <div className="mt-1 space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950/40 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText size={15} className="flex-shrink-0 text-cyan-400" />
                  <span className="truncate text-sm font-medium text-slate-200">{csvPreview.fileName}</span>
                </div>
                <span className="flex-shrink-0 font-mono text-xs text-slate-500">{formatBytes(csvPreview.fileSize)} · {formatNumber(csvPreview.recordCount)} rows · {csvPreview.columnCount} cols</span>
              </div>

              {/* Detected columns */}
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Detected Columns</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {csvPreview.detectedColumns.map((col) => (
                    <span key={col.name} className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 text-xs">
                      <span className="text-slate-200">{col.name}</span>
                      <span className={classNames(
                        'rounded px-1 py-0.5 text-[9px] uppercase',
                        col.category === 'energy' ? 'bg-amber-500/20 text-amber-300' :
                        col.category === 'timestamp' ? 'bg-blue-500/20 text-blue-300' :
                        col.category === 'temperature' ? 'bg-rose-500/20 text-rose-300' :
                        col.category === 'humidity' ? 'bg-cyan-500/20 text-cyan-300' :
                        col.category === 'occupancy' ? 'bg-emerald-500/20 text-emerald-300' :
                        col.category === 'building' ? 'bg-violet-500/20 text-violet-300' :
                        col.category === 'floor' ? 'bg-slate-500/20 text-slate-300' :
                        col.category === 'zone' ? 'bg-slate-500/20 text-slate-300' :
                        col.category === 'outdoor_temp' ? 'bg-orange-500/20 text-orange-300' :
                        'bg-slate-600/20 text-slate-500'
                      )}>{col.category.replace('_', ' ')}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Mapping editor */}
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Column Mapping</span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MAPPING_FIELDS.map(({ key, label, category, required }) => (
                    <div key={key} className="flex items-center gap-2">
                      <label className="w-24 flex-shrink-0 text-xs text-slate-400">
                        {label}{required && <span className="text-rose-400"> *</span>}
                      </label>
                      <select
                        value={mapping[key] || ''}
                        onChange={(e) => handleMappingChange(key, e.target.value)}
                        className={classNames(
                          'flex-1 rounded border bg-slate-950 px-2 py-1 text-xs text-slate-200 outline-none',
                          required && !mapping[key] ? 'border-rose-500/50' : 'border-slate-700 focus:border-cyan-500'
                        )}
                      >
                        <option value="">— None —</option>
                        {csvPreview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Data preview */}
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Data Preview · First 20 Rows</span>
                <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0">
                      <tr className="border-b border-slate-800 bg-slate-950 text-left text-slate-500">
                        {csvPreview.headers.map((h) => <th key={h} className="whitespace-nowrap px-2 py-1.5 font-medium">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {csvPreview.sample.map((row, i) => (
                        <tr key={i} className="border-b border-slate-800/40">
                          {csvPreview.headers.map((h, ci) => <td key={h} className="whitespace-nowrap px-2 py-1.5 text-slate-300">{row[ci] ?? ''}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <button onClick={handleCancelImport} className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">
                  <X size={14} /> Cancel
                </button>
                <button onClick={handleConfirmImport} disabled={!canImport} className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white hover:from-cyan-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-40">
                  <Check size={14} /> {processing ? 'Importing...' : 'Confirm Import'}
                </button>
                {!canImport && !processing && (
                  <span className="text-xs text-rose-400">Timestamp and energy columns required.</span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT — Dataset Register */}
        <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">Dataset Register</span>
              <h2 className="mt-1 text-lg font-semibold text-white">Stored Datasets <span className="ml-1 text-sm font-normal text-slate-500">({datasets.length})</span></h2>
            </div>
            {datasets.length > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/60 px-2.5 py-1.5">
                <Search size={13} className="text-slate-500" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-600 w-32" />
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex h-40 items-center justify-center text-sm text-slate-400">Loading datasets...</div>
          ) : filtered.length === 0 ? (
            /* Empty state */
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/30 py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800/60 text-slate-600 ring-1 ring-slate-700/50">
                <Database size={28} />
              </div>
              <h3 className="text-base font-semibold text-slate-300">No datasets stored yet</h3>
              <p className="mt-1.5 max-w-xs text-sm text-slate-500">
                Upload a CSV export using the panel on the left, or generate a synthetic sample to get started.
              </p>
              <button onClick={handleLoadSample} className="mt-4 flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20">
                <RefreshCw size={14} /> Generate Sample Dataset
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((ds) => {
                const isActive = ds.id === activeDatasetId || ds.status === 'active';
                return (
                  <div key={ds.id} className={classNames(
                    'rounded-xl border p-4 transition-all',
                    isActive ? 'border-cyan-500/40 bg-cyan-500/5' : 'border-slate-800 bg-slate-950/30 hover:border-slate-700'
                  )}>
                    {/* Top row: name + status + actions */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {renaming === ds.id ? (
                          <div className="flex items-center gap-1">
                            <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} className="w-40 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-sm text-slate-200 outline-none focus:border-cyan-500" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') handleRename(ds.id); if (e.key === 'Escape') setRenaming(null); }} />
                            <button onClick={() => handleRename(ds.id)} className="text-emerald-400 hover:text-emerald-300"><Check size={14} /></button>
                            <button onClick={() => setRenaming(null)} className="text-slate-400 hover:text-slate-200"><X size={14} /></button>
                          </div>
                        ) : (
                          <h4 className="truncate text-sm font-semibold text-white">{ds.name}</h4>
                        )}
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">{ds.uploadedAt} · {formatBytes(ds.fileSize)}</p>
                      </div>
                      <Badge variant={isActive ? 'success' : 'neutral'}>{isActive ? 'active' : 'stored'}</Badge>
                    </div>

                    {/* Metadata row */}
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-600">Records</p>
                        <p className="text-sm font-medium text-slate-200">{formatNumber(ds.recordCount)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-600">Columns</p>
                        <p className="text-sm font-medium text-slate-200">{ds.columnCount}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-600">Date Range</p>
                        <p className="text-xs font-medium text-slate-300">{ds.dateRange && ds.dateRange.start ? `${ds.dateRange.start} → ${ds.dateRange.end}` : '—'}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-600">Quality</p>
                        <p className={classNames(
                          'text-sm font-semibold',
                          typeof ds.qualityScore === 'number' ? (ds.qualityScore >= 80 ? 'text-emerald-400' : ds.qualityScore >= 60 ? 'text-amber-400' : 'text-rose-400') : 'text-slate-600'
                        )}>{typeof ds.qualityScore === 'number' ? ds.qualityScore : '—'}</p>
                      </div>
                    </div>

                    {/* Actions row */}
                    <div className="mt-3 flex items-center gap-1 border-t border-slate-800/60 pt-3">
                      <button onClick={() => setPreview(ds)} title="Preview" className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-cyan-400"><Eye size={13} /> Preview</button>
                      <button onClick={() => handleActivate(ds)} disabled={isActive} title="Activate" className={classNames('flex items-center gap-1 rounded-md px-2 py-1 text-xs', isActive ? 'cursor-default text-emerald-400' : 'text-slate-400 hover:bg-slate-800 hover:text-emerald-400')}><Check size={13} /> {isActive ? 'Active' : 'Activate'}</button>
                      <button onClick={() => { setRenaming(ds.id); setRenameValue(ds.name); }} title="Rename" className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-amber-400"><FileText size={13} /> Rename</button>
                      <button onClick={() => handleDownload(ds)} title="Download" className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-cyan-400"><Download size={13} /> Download</button>
                      <button onClick={() => setConfirmDelete(ds.id)} title="Delete" className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-rose-400"><Trash2 size={13} /> Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Compatibility panel (shown during preview) */}
      {csvPreview && mapping && compatibility.length > 0 && (
        <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">Module Compatibility</span>
          <p className="mt-1 text-xs text-slate-500">Analytics modules supported by the current column mapping.</p>
          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {compatibility.map((m) => (
              <div key={m.id} className={classNames('flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs', m.supported ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-slate-700 bg-slate-800/30')}>
                <span className="text-slate-300">{m.name}</span>
                {m.supported ? (
                  <span className="flex items-center gap-1 text-emerald-400"><Check size={12} /> Supported</span>
                ) : (
                  <span className="flex items-center gap-1 text-slate-500" title={`Missing: ${m.missingColumns.join(', ')}`}><X size={12} /> {m.missingColumns.join(', ')}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Stored-dataset preview panel */}
      {preview && (
        <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">Dataset Preview</span>
              <h2 className="mt-1 text-lg font-semibold text-white">{preview.name}</h2>
              <p className="font-mono text-xs text-slate-500">{formatNumber(preview.recordCount)} records · {preview.columnCount} columns{preview.dateRange && preview.dateRange.start ? ` · ${preview.dateRange.start} → ${preview.dateRange.end}` : ''}</p>
            </div>
            <button onClick={() => setPreview(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"><X size={18} /></button>
          </div>

          {preview.detectedColumns && preview.detectedColumns.length > 0 && (
            <div className="mb-4">
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Detected Columns</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(preview.detectedColumns as DetectedColumn[]).map((col) => (
                  <span key={col.name} className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 text-xs">
                    <span className="text-slate-200">{col.name}</span>
                    <span className="text-slate-600">{col.category.replace('_', ' ')}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mb-4">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">First 20 Records</span>
            <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-800">
              <table className="w-full text-sm">
                <thead className="sticky top-0">
                  <tr className="border-b border-slate-800 bg-slate-950 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2 font-medium">Timestamp</th>
                    <th className="px-3 py-2 font-medium">Floor</th>
                    <th className="px-3 py-2 font-medium">Zone</th>
                    <th className="px-3 py-2 text-right font-medium">kWh</th>
                    <th className="px-3 py-2 text-right font-medium">Temp</th>
                    <th className="px-3 py-2 text-right font-medium">Occ</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.readings.slice(0, 20).map((r) => (
                    <tr key={r.id} className="border-b border-slate-800/40">
                      <td className="px-3 py-2 text-xs text-slate-300">{r.timestamp || r.date}</td>
                      <td className="px-3 py-2 font-medium text-slate-200">{r.floor}</td>
                      <td className="px-3 py-2 text-slate-400">{r.zone}</td>
                      <td className="px-3 py-2 text-right text-white">{Number.isNaN(r.electricityKwh) ? '—' : r.electricityKwh.toFixed(1)}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{Number.isNaN(r.temperatureC) ? '—' : r.temperatureC.toFixed(1)}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{Number.isNaN(r.occupancy) ? '—' : r.occupancy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Module Compatibility</span>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {previewDatasetCompatibility.map((m) => (
                <div key={m.id} className={classNames('flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs', m.supported ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-slate-700 bg-slate-800/30')}>
                  <span className="text-slate-300">{m.name}</span>
                  {m.supported ? (
                    <span className="flex items-center gap-1 text-emerald-400"><Check size={12} /> Supported</span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500" title={`Missing: ${m.missingColumns.join(', ')}`}><X size={12} /> {m.missingColumns.join(', ')}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmDelete(null)}>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Delete this dataset?</h3>
            <p className="mt-2 text-sm text-slate-400">This action cannot be undone. The dataset and all its records will be permanently removed.</p>
            <div className="mt-4 flex gap-3">
              <button onClick={() => handleDelete(confirmDelete)} className="rounded-lg bg-rose-500/20 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/30">Delete</button>
              <button onClick={() => setConfirmDelete(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
