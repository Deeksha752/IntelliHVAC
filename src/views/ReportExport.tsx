import { useState } from 'react';
import { FileText, Download, Printer, Check } from 'lucide-react';
import type { ViewId } from '@/types';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { User } from '@/hooks/useAuth';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { formatKwh, formatNumber, formatDate, classNames } from '@/lib/format';

interface ReportExportProps {
  data: AnalyticsDataset;
  user: User;
  onNavigate?: (v: ViewId) => void;
}

export function ReportExport({ data, user }: ReportExportProps) {
  const [includeSections, setIncludeSections] = useState({
    summary: true,
    quality: true,
    anomalies: true,
    forecast: true,
    rooms: true,
    recommendations: true,
  });
  const [generated, setGenerated] = useState(false);

  const totalKwh = data.dailyTotals.reduce((a, b) => a + b.kwh, 0);
  const reportDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const dateRange = `${formatDate(data.dailyTotals[0]?.date || '')} – ${formatDate(data.dailyTotals[data.dailyTotals.length - 1]?.date || '')}`;

  const toggle = (key: keyof typeof includeSections) => setIncludeSections((p) => ({ ...p, [key]: !p[key] }));

  const generateTextReport = (): string => {
    const lines: string[] = [];
    lines.push('═══════════════════════════════════════════════════════════');
    lines.push('  IntelliHVAC — Building Energy Performance Report');
    lines.push('═══════════════════════════════════════════════════════════');
    lines.push(`  Report Date:   ${reportDate}`);
    lines.push(`  Prepared by:   ${user.name}`);
    lines.push(`  Data Range:    ${dateRange}`);
    lines.push(`  Total Records: ${formatNumber(data.quality.totalRecords)}`);
    lines.push('');
    if (includeSections.summary) {
      lines.push('─ EXECUTIVE SUMMARY ─────────────────────────────────────');
      lines.push(`  Total Energy Consumption: ${formatKwh(totalKwh)}`);
      lines.push(`  Average Daily Consumption: ${formatKwh(totalKwh / data.dailyTotals.length)}`);
      lines.push(`  Data Quality Score: ${data.quality.overallScore.toFixed(1)}%`);
      lines.push(`  Anomalies Detected: ${data.anomalies.length}`);
      lines.push(`  Forecast Accuracy: ${data.forecast.accuracy.toFixed(1)}%`);
      lines.push('');
    }
    if (includeSections.quality) {
      lines.push('─ DATA QUALITY ASSESSMENT ───────────────────────────────');
      lines.push(`  Missing Values: ${data.quality.missingValueCount}`);
      lines.push(`  Duplicate Records: ${data.quality.duplicateCount}`);
      lines.push(`  Inconsistent Records: ${data.quality.inconsistentCount}`);
      lines.push(`  Clean Records: ${formatNumber(data.quality.completeRecords)}`);
      lines.push('');
    }
    if (includeSections.anomalies) {
      lines.push('─ ANOMALY DETECTION ─────────────────────────────────────');
      const high = data.anomalies.filter((a) => a.severity === 'high');
      const med = data.anomalies.filter((a) => a.severity === 'medium');
      const low = data.anomalies.filter((a) => a.severity === 'low');
      lines.push(`  High Severity:   ${high.length}`);
      lines.push(`  Medium Severity: ${med.length}`);
      lines.push(`  Low Severity:    ${low.length}`);
      if (high.length > 0) {
        lines.push('  Top High-Severity Anomalies:');
        high.slice(0, 5).forEach((a) => {
          lines.push(`    • ${a.date} ${a.floor}: ${a.electricityKwh.toFixed(1)} kWh (${a.deviationPct.toFixed(0)}% above expected)`);
        });
      }
      lines.push('');
    }
    if (includeSections.forecast) {
      lines.push('─ ENERGY FORECAST ───────────────────────────────────────');
      lines.push(`  Model: Exponential Smoothing`);
      lines.push(`  Accuracy: ${data.forecast.accuracy.toFixed(1)}% (MAPE: ${data.forecast.mape.toFixed(1)}%)`);
      lines.push(`  Trend: ${data.forecast.trend}`);
      lines.push('  7-Day Projection:');
      data.forecast.points.forEach((p, i) => {
        lines.push(`    Day ${i + 1} (${formatDate(p.date)}): ${formatKwh(p.predictedKwh)} [${formatKwh(p.lowerBound)} – ${formatKwh(p.upperBound)}]`);
      });
      lines.push('');
    }
    if (includeSections.rooms) {
      lines.push('─ ROOM-WISE PERFORMANCE ────────────────────────────────');
      data.floors.forEach((f) => {
        lines.push(`  ${f.floor}:`);
        lines.push(`    Total: ${formatKwh(f.totalKwh)} | Peak: ${formatKwh(f.peakKwh)} | Avg Temp: ${f.avgTemperatureC.toFixed(1)}°C | Efficiency: ${f.efficiencyScore.toFixed(0)}/100`);
      });
      lines.push('');
    }
    if (includeSections.recommendations) {
      lines.push('─ RECOMMENDATIONS ───────────────────────────────────────');
      lines.push(`  Estimated Savings Potential: ${formatKwh(totalKwh * 0.15)}`);
      lines.push(`  CO₂ Reduction Potential: ${((totalKwh * 0.15 * 0.42) / 1000).toFixed(2)} tons`);
      lines.push('');
    }
    lines.push('═══════════════════════════════════════════════════════════');
    lines.push('  Generated by IntelliHVAC Smart HVAC Analytics Platform');
    lines.push('═══════════════════════════════════════════════════════════');
    return lines.join('\n');
  };

  const handleDownload = () => {
    const report = generateTextReport();
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intellihvac-report-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setGenerated(true);
    setTimeout(() => setGenerated(false), 2500);
  };

  const handlePrint = () => window.print();

  const sections: { key: keyof typeof includeSections; label: string; desc: string }[] = [
    { key: 'summary', label: 'Executive Summary', desc: 'Key metrics and overview' },
    { key: 'quality', label: 'Data Quality', desc: 'Missing, duplicate, and invalid records' },
    { key: 'anomalies', label: 'Anomaly Detection', desc: 'Severity breakdown and top anomalies' },
    { key: 'forecast', label: 'Energy Forecast', desc: '7-day projection with confidence bounds' },
    { key: 'rooms', label: 'Room Performance', desc: 'Per-room consumption and efficiency' },
    { key: 'recommendations', label: 'Recommendations', desc: 'Savings potential and action items' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
          <p className="text-xs text-slate-500">Report Period</p>
          <p className="mt-1 text-sm font-bold text-white">{dateRange}</p>
        </div>
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
          <p className="text-xs text-slate-500">Total Records</p>
          <p className="mt-1 text-sm font-bold text-white">{formatNumber(data.quality.totalRecords)}</p>
        </div>
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
          <p className="text-xs text-slate-500">Prepared By</p>
          <p className="mt-1 text-sm font-bold text-white">{user.name}</p>
        </div>
      </div>

      <Panel title="Report Export" subtitle="Generate and download a comprehensive energy performance report">
        <div className="mb-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-300">Report Sections</h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sections.map((s) => (
              <button
                key={s.key}
                onClick={() => toggle(s.key)}
                className={classNames('flex items-center gap-3 rounded-xl border p-3 text-left transition-colors', includeSections[s.key] ? 'border-cyan-500/30 bg-cyan-500/5' : 'border-slate-800 bg-slate-900/40 hover:bg-slate-900/60')}
              >
                <div className={classNames('flex h-5 w-5 items-center justify-center rounded border', includeSections[s.key] ? 'border-cyan-500 bg-cyan-500 text-white' : 'border-slate-600')}>
                  {includeSections[s.key] && <Check size={12} />}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-200">{s.label}</p>
                  <p className="text-xs text-slate-500">{s.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button onClick={handleDownload} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:from-cyan-400 hover:to-blue-500">
            <Download size={16} /> {generated ? 'Report Downloaded!' : 'Download Report'}
          </button>
          <button onClick={handlePrint} className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800">
            <Printer size={16} /> Print
          </button>
        </div>
      </Panel>

      {/* Report preview */}
      <Panel title="Report Preview" subtitle="Text-based preview of the generated report">
        <pre className="max-h-96 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs leading-relaxed text-slate-300 whitespace-pre-wrap font-mono">
{generateTextReport()}
        </pre>
      </Panel>
    </div>
  );
}
