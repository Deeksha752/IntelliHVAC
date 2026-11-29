import { useState, useMemo } from 'react';
import { Database, CheckCircle2, AlertTriangle, Copy, XCircle, FileWarning, Download, Sparkles, Eye, ArrowRight } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import type { HvacReading } from '@/types';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { ScoreRing } from '@/components/ScoreRing';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { COL_LABELS, cleanDataset, readingsToCSV } from '@/lib/analytics';
import { formatNumber, formatPct, classNames } from '@/lib/format';

interface DataQualityProps {
  data: AnalyticsDataset;
}

export function DataQuality({ data }: DataQualityProps) {
  const q = data.quality;
  const [showCleaned, setShowCleaned] = useState(false);

  const cleaning = useMemo(() => cleanDataset(data.readings), [data.readings]);

  const compositionSegments = [
    { label: 'Clean records', value: q.completeRecords, color: '#10b981' },
    { label: 'Missing values', value: q.missingValueCount, color: '#f59e0b' },
    { label: 'Duplicates', value: q.duplicateCount, color: '#06b6d4' },
    { label: 'Inconsistent', value: q.inconsistentCount, color: '#ef4444' },
  ];

  const missingByColData = Object.entries(q.missingByColumn)
    .filter(([, v]) => v > 0)
    .map(([col, val]) => ({ label: COL_LABELS[col] || col, value: val }));

  const missingByFloorData = Object.entries(q.missingByFloor)
    .filter(([, v]) => v > 0)
    .map(([floor, val]) => ({ label: floor, value: val }));

  const dimensionScores = [
    { label: 'Completeness', value: q.completenessPct, desc: 'No missing sensor values' },
    { label: 'Uniqueness', value: q.uniquenessPct, desc: 'No duplicate records' },
    { label: 'Consistency', value: q.consistencyPct, desc: 'No implausible readings' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Records"
          value={formatNumber(q.totalRecords)}
          icon={<Database size={20} />}
          accent="blue"
          sublabel="Sensor readings collected"
        />
        <KpiCard
          label="Clean Records"
          value={formatNumber(q.completeRecords)}
          unit={`(${formatPct((q.completeRecords / q.totalRecords) * 100)})`}
          icon={<CheckCircle2 size={20} />}
          accent="emerald"
          sublabel="Ready for analysis"
        />
        <KpiCard
          label="Missing Values"
          value={formatNumber(q.missingValueCount)}
          icon={<AlertTriangle size={20} />}
          accent="amber"
          sublabel={formatPct(q.completenessPct) + ' completeness'}
        />
        <KpiCard
          label="Duplicates & Inconsistent"
          value={formatNumber(q.duplicateCount + q.inconsistentCount)}
          icon={<XCircle size={20} />}
          accent="rose"
          sublabel={`${q.duplicateCount} dup, ${q.inconsistentCount} inconsistent`}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Overall Data Quality Score" subtitle="Weighted across 3 dimensions" className="flex flex-col items-center justify-center">
          <ScoreRing score={q.overallScore} size={160} thickness={12} label="Overall Score" />
          <div className="mt-4 flex items-center gap-2">
            <Badge variant={q.overallScore >= 85 ? 'success' : q.overallScore >= 70 ? 'warning' : 'danger'}>
              {q.overallScore >= 85 ? 'Excellent' : q.overallScore >= 70 ? 'Needs attention' : 'Critical'}
            </Badge>
          </div>
        </Panel>

        <Panel title="Quality Dimensions" subtitle="Individual dimension scores" className="lg:col-span-2">
          <div className="space-y-4">
            {dimensionScores.map((d) => (
              <div key={d.label}>
                <div className="mb-1.5 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-medium text-slate-700">{d.label}</span>
                    <span className="ml-2 text-xs text-slate-400">{d.desc}</span>
                  </div>
                  <span className="text-sm font-bold text-slate-800">{formatPct(d.value)}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={classNames(
                      'h-full rounded-full transition-all duration-700',
                      d.value >= 95 ? 'bg-emerald-500' : d.value >= 85 ? 'bg-amber-500' : 'bg-rose-500'
                    )}
                    style={{ width: `${d.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">
              The overall score is weighted: Completeness (40%), Consistency (35%), Uniqueness (25%).
              A score above 85% indicates data is reliable for energy analysis and forecasting.
            </p>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Record Composition" subtitle="Breakdown of all records by quality status">
          <div className="flex items-center justify-center py-2">
            <DonutChart
              segments={compositionSegments}
              size={200}
              thickness={32}
              centerValue={formatPct((q.completeRecords / q.totalRecords) * 100)}
              centerLabel="Clean"
            />
          </div>
        </Panel>

        <Panel title="Detected Issues" subtitle="Summary of data quality problems found">
          <div className="space-y-3">
            {q.issues.length > 0 ? (
              q.issues.map((issue, i) => {
                const iconMap = {
                  missing: <AlertTriangle size={18} />,
                  duplicate: <Copy size={18} />,
                  inconsistent: <XCircle size={18} />,
                  out_of_range: <FileWarning size={18} />,
                };
                const colorMap = {
                  critical: 'bg-rose-50 text-rose-600 ring-rose-100',
                  warning: 'bg-amber-50 text-amber-600 ring-amber-100',
                  info: 'bg-cyan-50 text-cyan-600 ring-cyan-100',
                };
                return (
                  <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3">
                    <div className={classNames('flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ring-2', colorMap[issue.severity])}>
                      {iconMap[issue.type]}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold capitalize text-slate-700">{issue.type.replace('_', ' ')}</span>
                        <Badge variant={issue.severity === 'critical' ? 'danger' : issue.severity === 'warning' ? 'warning' : 'info'}>
                          {issue.severity}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-500">{issue.description}</p>
                    </div>
                    <span className="text-lg font-bold text-slate-700">{formatNumber(issue.count)}</span>
                  </div>
                );
              })
            ) : (
              <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                <CheckCircle2 size={20} className="mr-2" /> No data quality issues detected
              </div>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Missing Values by Column" subtitle="Which sensors have the most gaps">
          {missingByColData.length > 0 ? (
            <BarChart data={missingByColData} height={220} horizontal color="#f59e0b" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              No missing values detected
            </div>
          )}
        </Panel>

        <Panel title="Missing Values by Room" subtitle="Data gaps distribution across rooms">
          {missingByFloorData.length > 0 ? (
            <BarChart data={missingByFloorData} height={220} horizontal color="#06b6d4" yFormat={(n) => `${n.toFixed(0)}`} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              No missing values detected
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Recommendations" subtitle="Suggested actions to improve data quality">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {generateRecommendations(q).map((rec, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-cyan-100 text-cyan-600 text-sm font-bold">
                {i + 1}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-700">{rec.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{rec.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Data Cleaning & Export */}
      <DataCleaningSection
        rawReadings={data.readings}
        cleaning={cleaning}
        showCleaned={showCleaned}
        setShowCleaned={setShowCleaned}
      />
    </div>
  );
}

function generateRecommendations(q: AnalyticsDataset['quality']): { title: string; detail: string }[] {
  const recs: { title: string; detail: string }[] = [];
  if (q.completenessPct < 98) {
    recs.push({
      title: 'Address missing sensor readings',
      detail: `${q.missingValueCount} records have missing values. Check sensor connectivity on affected rooms and consider imputation for gaps under 2 hours.`,
    });
  }
  if (q.duplicateCount > 0) {
    recs.push({
      title: 'Remove duplicate records',
      detail: `${q.duplicateCount} duplicate timestamp entries detected. Enable deduplication in the data pipeline to prevent recurrence.`,
    });
  }
  if (q.inconsistentCount > 0) {
    recs.push({
      title: 'Investigate inconsistent readings',
      detail: `${q.inconsistentCount} readings show implausible values. Calibrate sensors and add range validation at the source.`,
    });
  }
  if (recs.length === 0) {
    recs.push({
      title: 'Maintain current quality levels',
      detail: 'Data quality is excellent. Continue monitoring and set up automated alerts for quality degradation.',
    });
  }
  recs.push({
    title: 'Schedule regular quality audits',
    detail: 'Run weekly data quality assessments to catch issues early and maintain forecasting accuracy.',
  });
  return recs;
}

/* ----------------------------- Data Cleaning Section ----------------------------- */

function DataCleaningSection({
  rawReadings,
  cleaning,
  showCleaned,
  setShowCleaned,
}: {
  rawReadings: HvacReading[];
  cleaning: ReturnType<typeof cleanDataset>;
  showCleaned: boolean;
  setShowCleaned: (v: boolean) => void;
}) {
  const handleDownload = () => {
    const csv = readingsToCSV(cleaning.cleaned);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hvac-cleaned-dataset.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const rawCount = rawReadings.length;
  const cleanedCount = cleaning.cleaned.length;
  const removedPct = ((cleaning.removedCount / rawCount) * 100).toFixed(1);
  const imputedPct = ((cleaning.imputedCount / rawCount) * 100).toFixed(1);

  const beforeAfterData = [
    { label: 'Raw', value: rawCount, color: '#ef4444' },
    { label: 'Cleaned', value: cleanedCount, color: '#10b981' },
  ];

  const issueTypeData = cleaning.details.map((d) => ({
    label: d.reason.split(' ').slice(0, 2).join(' '),
    value: d.removed + d.imputed,
  }));

  return (
    <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Data Cleaning" subtitle="Clean the dataset without modifying original raw data">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <Sparkles size={16} className="text-emerald-400" />
                <span>Cleaning removes duplicates and inconsistent records, then imputes missing values from floor-hour averages.</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-center">
                <p className="text-xs text-slate-500">Records Removed</p>
                <p className="mt-1 text-xl font-bold text-rose-400">{formatNumber(cleaning.removedCount)}</p>
                <p className="text-xs text-slate-500">{removedPct}%</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-center">
                <p className="text-xs text-slate-500">Values Imputed</p>
                <p className="mt-1 text-xl font-bold text-amber-400">{formatNumber(cleaning.imputedCount)}</p>
                <p className="text-xs text-slate-500">{imputedPct}%</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-center">
                <p className="text-xs text-slate-500">Cleaned Total</p>
                <p className="mt-1 text-xl font-bold text-emerald-400">{formatNumber(cleanedCount)}</p>
                <p className="text-xs text-slate-500">records</p>
              </div>
            </div>

            {cleaning.details.length > 0 && (
              <div className="space-y-2">
                {cleaning.details.map((d, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-sm">
                    <span className="text-slate-300">{d.reason}</span>
                    <span className="font-medium text-slate-200">
                      {d.removed > 0 && <span className="text-rose-400">{d.removed} removed</span>}
                      {d.removed > 0 && d.imputed > 0 && ' · '}
                      {d.imputed > 0 && <span className="text-amber-400">{d.imputed} imputed</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setShowCleaned(!showCleaned)}
                className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
              >
                <Eye size={16} />
                {showCleaned ? 'Hide cleaned dataset' : 'View cleaned dataset'}
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20"
              >
                <Download size={16} />
                Download cleaned CSV
              </button>
            </div>
          </div>
        </Panel>

        <Panel title="Before & After Cleaning" subtitle="Record count comparison and issue breakdown">
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-8 py-2">
              <div className="text-center">
                <p className="text-xs text-slate-500">Raw Dataset</p>
                <p className="mt-1 text-2xl font-bold text-white">{formatNumber(rawCount)}</p>
              </div>
                <ArrowRight size={24} className="text-slate-600" />
              <div className="text-center">
                <p className="text-xs text-slate-500">Cleaned Dataset</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">{formatNumber(cleanedCount)}</p>
              </div>
            </div>
            <BarChart data={beforeAfterData} height={180} color="#22d3ee" yFormat={(n) => `${n.toFixed(0)}`} />
            {issueTypeData.length > 0 && (
              <>
                <h4 className="text-sm font-medium text-slate-400">Issues addressed</h4>
                <BarChart data={issueTypeData} height={160} horizontal color="#f59e0b" yFormat={(n) => `${n.toFixed(0)}`} />
              </>
            )}
          </div>
        </Panel>
      </div>

      {showCleaned && (
        <Panel title="Cleaned Dataset Preview" subtitle={`First 50 records of ${formatNumber(cleanedCount)} cleaned records`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Hour</th>
                  <th className="pb-2 pr-4 font-medium">Room</th>
                  <th className="pb-2 pr-4 font-medium">Zone</th>
                  <th className="pb-2 pr-4 font-medium text-right">kWh</th>
                  <th className="pb-2 pr-4 font-medium text-right">Temp</th>
                  <th className="pb-2 pr-4 font-medium text-right">Humidity</th>
                  <th className="pb-2 font-medium text-right">Occupancy</th>
                </tr>
              </thead>
              <tbody>
                {cleaning.cleaned.slice(0, 50).map((r) => (
                  <tr key={r.id} className="border-b border-slate-800/50">
                    <td className="py-2 pr-4 text-slate-300">{r.date}</td>
                    <td className="py-2 pr-4 text-slate-400">{String(r.hour).padStart(2, '0')}:00</td>
                    <td className="py-2 pr-4 font-medium text-slate-200">{r.floor}</td>
                    <td className="py-2 pr-4 text-slate-400">{r.zone}</td>
                    <td className="py-2 pr-4 text-right text-white">{r.electricityKwh.toFixed(1)}</td>
                    <td className="py-2 pr-4 text-right text-slate-300">{r.temperatureC.toFixed(1)}°C</td>
                    <td className="py-2 pr-4 text-right text-slate-300">{r.humidityPct.toFixed(0)}%</td>
                    <td className="py-2 text-right text-slate-300">{r.occupancy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">
            Showing 50 of {formatNumber(cleanedCount)} cleaned records · download the full CSV for complete data
          </p>
        </Panel>
      )}
    </>
  );
}
