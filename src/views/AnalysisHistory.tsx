import { useState, useEffect, useCallback } from 'react';
import { History, Trash2, Eye, Save, X, FileText, Calendar } from 'lucide-react';
import type { ViewId, AnalysisRecord } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { KpiCard } from '@/components/KpiCard';
import { getAllAnalyses, deleteAnalysis, saveAnalysis } from '@/lib/db';
import { formatNumber, classNames } from '@/lib/format';

interface AnalysisHistoryProps {
  data: AnalyticsDataset;
  onNavigate?: (v: ViewId) => void;
  datasetId?: string | null;
  datasetName?: string;
  selectedBuildingId?: string;
  selectedBuildingName?: string;
}

export function AnalysisHistory({ data, datasetId, datasetName, selectedBuildingId, selectedBuildingName }: AnalysisHistoryProps) {
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<AnalysisRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const all = await getAllAnalyses();
    setAnalyses(all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSaveCurrent = async () => {
    const buildingLabel = selectedBuildingId === 'all' || !selectedBuildingId ? 'All Buildings' : (selectedBuildingName || 'All Buildings');
    const rec: AnalysisRecord = {
      id: `analysis-${Date.now()}`,
      name: `Analysis ${new Date().toLocaleString()}`,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      datasetName: datasetName || 'Current dataset',
      datasetId: datasetId || undefined,
      selectedBuildingId: selectedBuildingId || 'all',
      selectedBuildingName: buildingLabel,
      datasetRecordCount: data.readings.length,
      timeRange: '30 days',
      dataQualityScore: data.quality.overallScore,
      missingRecords: data.quality.missingValueCount,
      duplicateRecords: data.quality.duplicateCount,
      invalidRecords: data.quality.inconsistentCount,
      anomalyCount: data.anomalies.length,
      sensorFaultCount: 0,
      forecastModel: 'Exponential Smoothing',
      forecastAccuracy: data.forecast.accuracy,
      keyFindings: [
        `Building: ${buildingLabel}`,
        `Dataset: ${datasetName || 'Current dataset'}`,
        `Data quality: ${data.quality.overallScore.toFixed(1)}%`,
        `${data.anomalies.length} anomalies detected`,
        `Forecast accuracy: ${data.forecast.accuracy.toFixed(1)}%`,
      ],
      recommendations: data.floors.slice(0, 3).map((f) => `${f.floor}: efficiency ${f.efficiencyScore.toFixed(0)}/100`),
    };
    await saveAnalysis(rec);
    await load();
  };

  const handleDelete = async (id: string) => {
    await deleteAnalysis(id);
    setConfirmDelete(null);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Saved Analyses" value={formatNumber(analyses.length)} icon={<History size={20} />} accent="cyan" sublabel="In history" />
        <KpiCard label="Avg Data Quality" value={analyses.length ? `${(analyses.reduce((a, b) => a + b.dataQualityScore, 0) / analyses.length).toFixed(0)}%` : '—'} icon={<FileText size={20} />} accent="emerald" sublabel="Across all analyses" />
        <KpiCard label="Total Anomalies" value={formatNumber(analyses.reduce((a, b) => a + b.anomalyCount, 0))} icon={<FileText size={20} />} accent="rose" sublabel="Detected in history" />
        <KpiCard label="Current Quality" value={`${data.quality.overallScore.toFixed(0)}%`} icon={<FileText size={20} />} accent="amber" sublabel="Live dataset" />
      </div>

      <Panel title="Analysis History" subtitle="Saved analysis snapshots for audit and comparison"
        actions={<button onClick={handleSaveCurrent} className="flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-sm font-medium text-cyan-400 ring-1 ring-cyan-500/20 hover:bg-cyan-500/25"><Save size={14} /> Save Current</button>}>
        {loading ? (
          <div className="flex h-32 items-center justify-center text-sm text-slate-400">Loading history...</div>
        ) : analyses.length === 0 ? (
          <div className="flex h-32 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <History size={32} className="text-slate-700" />
            No saved analyses yet. Click "Save Current" to snapshot your latest analysis.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Name</th>
                  <th className="pb-2 pr-4 font-medium">Created</th>
                  <th className="pb-2 pr-4 font-medium text-right">Records</th>
                  <th className="pb-2 pr-4 font-medium text-right">Quality</th>
                  <th className="pb-2 pr-4 font-medium text-right">Anomalies</th>
                  <th className="pb-2 pr-4 font-medium">Forecast Acc.</th>
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {analyses.map((a) => (
                  <tr key={a.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-medium text-slate-200 max-w-xs truncate">{a.name}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-400">{a.createdAt}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-300">{formatNumber(a.datasetRecordCount)}</td>
                    <td className="py-2.5 pr-4 text-right"><Badge variant={a.dataQualityScore >= 80 ? 'success' : a.dataQualityScore >= 60 ? 'warning' : 'danger'}>{a.dataQualityScore.toFixed(0)}%</Badge></td>
                    <td className="py-2.5 pr-4 text-right text-slate-300">{a.anomalyCount}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{a.forecastAccuracy.toFixed(1)}%</td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => setPreview(a)} title="View" className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-400"><Eye size={15} /></button>
                        <button onClick={() => setConfirmDelete(a.id)} title="Delete" className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Preview modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPreview(null)}>
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">{preview.name}</h3>
              <button onClick={() => setPreview(null)} className="text-slate-400 hover:text-slate-200"><X size={20} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <InfoBox label="Records" value={formatNumber(preview.datasetRecordCount)} />
              <InfoBox label="Quality" value={`${preview.dataQualityScore.toFixed(0)}%`} />
              <InfoBox label="Anomalies" value={String(preview.anomalyCount)} />
              <InfoBox label="Forecast Acc." value={`${preview.forecastAccuracy.toFixed(1)}%`} />
            </div>
            <div className="mt-4">
              <h4 className="mb-2 text-sm font-semibold text-slate-300">Key Findings</h4>
              <ul className="space-y-1.5">
                {preview.keyFindings.map((f, i) => <li key={i} className="flex items-start gap-2 text-sm text-slate-400"><span className="mt-1.5 h-1 w-1 rounded-full bg-cyan-400" /> {f}</li>)}
              </ul>
            </div>
            <div className="mt-4">
              <h4 className="mb-2 text-sm font-semibold text-slate-300">Recommendations</h4>
              <ul className="space-y-1.5">
                {preview.recommendations.map((r, i) => <li key={i} className="flex items-start gap-2 text-sm text-slate-400"><span className="mt-1.5 h-1 w-1 rounded-full bg-emerald-400" /> {r}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmDelete(null)}>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Delete this analysis?</h3>
            <p className="mt-2 text-sm text-slate-400">This action cannot be undone.</p>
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

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-bold text-white">{value}</p>
    </div>
  );
}
