import { TrendingUp, TrendingDown, Minus, LineChart as LineIcon, Target, Gauge } from 'lucide-react';
import type { AnalyticsDataset } from '@/hooks/useAnalyticsData';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { ForecastChart } from '@/components/charts/ForecastChart';
import { formatKwh, formatNumber, formatDate, classNames } from '@/lib/format';
import { evaluateForecast } from '@/lib/analytics';

interface ForecastingProps {
  data: AnalyticsDataset;
}

export function Forecasting({ data }: ForecastingProps) {
  const { forecast, dailyTotals } = data;
  const evaluation = evaluateForecast(data.readings);

  const historical = dailyTotals.slice(-14).map((d) => ({ label: formatDate(d.date), value: d.kwh }));
  const forecastData = forecast.points.map((p) => ({
    label: formatDate(p.date),
    value: p.predictedKwh,
    lower: p.lowerBound,
    upper: p.upperBound,
  }));

  const totalPredicted = forecast.points.reduce((a, b) => a + b.predictedKwh, 0);
  const avgPredicted = totalPredicted / Math.max(1, forecast.points.length);
  const peakPredicted = forecast.points.reduce((a, b) => (b.predictedKwh > a.predictedKwh ? b : a), forecast.points[0] || forecast.points[0]);
  const minConfidence = Math.min(...forecast.points.map((p) => p.confidence));

  const trendIcon = forecast.trend === 'up' ? <TrendingUp size={20} /> : forecast.trend === 'down' ? <TrendingDown size={20} /> : <Minus size={20} />;
  const trendAccent = forecast.trend === 'up' ? 'rose' : forecast.trend === 'down' ? 'emerald' : 'slate';
  const trendLabel = forecast.trend === 'up' ? 'Rising' : forecast.trend === 'down' ? 'Declining' : 'Stable';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Forecast Method"
          value="ETS"
          icon={<LineIcon size={20} />}
          accent="blue"
          sublabel={forecast.method}
        />
        <KpiCard
          label="Model Accuracy"
          value={forecast.accuracy.toFixed(1)}
          unit="%"
          icon={<Target size={20} />}
          accent="emerald"
          sublabel={`MAPE: ${forecast.mape.toFixed(1)}%`}
        />
        <KpiCard
          label="7-Day Trend"
          value={trendLabel}
          icon={trendIcon}
          accent={trendAccent as 'rose' | 'emerald' | 'slate'}
          sublabel={`vs previous week`}
        />
        <KpiCard
          label="Avg Predicted / Day"
          value={formatKwh(avgPredicted)}
          icon={<Gauge size={20} />}
          accent="amber"
          sublabel={`${minConfidence.toFixed(0)}% min confidence`}
        />
      </div>

      <Panel
        title="Energy Consumption Forecast"
        subtitle="14 days historical + 7 days predicted with confidence bands"
        actions={
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-4 rounded bg-cyan-500" /> Historical
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-4 rounded bg-amber-500" /> Forecast
            </span>
          </div>
        }
      >
        <ForecastChart historical={historical} forecast={forecastData} height={320} />
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="7-Day Forecast Detail" subtitle="Daily predictions with confidence intervals" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Day</th>
                  <th className="pb-2 pr-4 font-medium text-right">Predicted</th>
                  <th className="pb-2 pr-4 font-medium text-right">Lower Bound</th>
                  <th className="pb-2 pr-4 font-medium text-right">Upper Bound</th>
                  <th className="pb-2 font-medium text-right">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {forecast.points.map((p, i) => {
                  const dayName = new Date(p.date).toLocaleDateString('en-US', { weekday: 'short' });
                  const isWeekend = [0, 6].includes(new Date(p.date).getDay());
                  return (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2.5 pr-4 font-medium text-slate-700">{formatDate(p.date)}</td>
                      <td className="py-2.5 pr-4 text-slate-500">
                        {dayName}
                        {isWeekend && <span className="ml-1.5 text-xs text-slate-400">(weekend)</span>}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-slate-800">{formatKwh(p.predictedKwh)}</td>
                      <td className="py-2.5 pr-4 text-right text-slate-500">{formatKwh(p.lowerBound)}</td>
                      <td className="py-2.5 pr-4 text-right text-slate-500">{formatKwh(p.upperBound)}</td>
                      <td className="py-2.5 text-right">
                        <span className={classNames(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          p.confidence >= 85 ? 'bg-emerald-50 text-emerald-600' : p.confidence >= 75 ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
                        )}>
                          {p.confidence.toFixed(0)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Forecast Summary" subtitle="Key predictions">
            <div className="space-y-3">
              <SummaryRow label="Total 7-day consumption" value={formatKwh(totalPredicted)} />
              <SummaryRow label="Daily average" value={formatKwh(avgPredicted)} />
              <SummaryRow label="Peak day" value={peakPredicted ? `${formatDate(peakPredicted.date)}` : '—'} sub={peakPredicted ? formatKwh(peakPredicted.predictedKwh) : ''} />
              <SummaryRow label="Historical average" value={formatKwh(forecast.historicalAvg)} />
              <div className="border-t border-slate-100 pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm text-slate-500">Change vs historical</span>
                  <Badge variant={forecast.trend === 'up' ? 'warning' : forecast.trend === 'down' ? 'success' : 'info'}>
                    {forecast.trend === 'up' ? 'Increasing' : forecast.trend === 'down' ? 'Decreasing' : 'Stable'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-400">
                  {forecast.trend === 'up'
                    ? 'Energy demand is trending upward. Consider pre-cooling strategies and load shifting.'
                    : forecast.trend === 'down'
                    ? 'Energy demand is declining. Current HVAC scheduling appears efficient.'
                    : 'Energy demand is stable. Maintain current operational settings.'}
                </p>
              </div>
            </div>
          </Panel>

          <Panel title="Model Performance" subtitle="Forecast reliability metrics">
            <div className="space-y-3">
              <MetricRow label="Mean Absolute Percentage Error" value={`${forecast.mape.toFixed(1)}%`} good={forecast.mape < 15} />
              <MetricRow label="Accuracy" value={`${forecast.accuracy.toFixed(1)}%`} good={forecast.accuracy > 85} />
              {evaluation.dataPoints > 0 && (
                <>
                  <MetricRow label="MAE (hold-out)" value={`${formatNumber(evaluation.mae, 1)} kWh`} good={evaluation.mae < forecast.historicalAvg * 0.1} />
                  <MetricRow label="RMSE (hold-out)" value={`${formatNumber(evaluation.rmse, 1)} kWh`} good={evaluation.rmse < forecast.historicalAvg * 0.12} />
                  <MetricRow label="R² (hold-out)" value={evaluation.r2.toFixed(2)} good={evaluation.r2 > 0.5} />
                </>
              )}
              <MetricRow label="Method" value="Exponential Smoothing" good={true} />
              <MetricRow label="Seasonality" value="Weekend factor" good={true} />
            </div>
            <div className="mt-3 rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">
                Hold-out metrics use the last 20% of days ({evaluation.evaluationPeriod}) with one-step-ahead predictions. The model uses Holt-Winter exponential smoothing with a weekend seasonal factor (0.7x on weekends, 1.05x on weekdays). Confidence bands widen with forecast horizon.
              </p>
            </div>
          </Panel>
        </div>
      </div>

      <Panel title="Energy Management Recommendations" subtitle="Based on forecast predictions and trend analysis">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {generateForecastRecs(forecast, peakPredicted).map((rec, i) => (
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
    </div>
  );
}

function SummaryRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-500">{label}</span>
      <div className="text-right">
        <span className="text-sm font-semibold text-slate-800">{value}</span>
        {sub && <span className="ml-1.5 text-xs text-slate-400">{sub}</span>}
      </div>
    </div>
  );
}

function MetricRow({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-500">{label}</span>
      <span className={classNames('text-sm font-semibold', good ? 'text-emerald-600' : 'text-amber-600')}>{value}</span>
    </div>
  );
}

function generateForecastRecs(
  forecast: AnalyticsDataset['forecast'],
  peak: AnalyticsDataset['forecast']['points'][0] | undefined
): { title: string; detail: string }[] {
  const recs: { title: string; detail: string }[] = [];
  if (forecast.trend === 'up') {
    recs.push({
      title: 'Prepare for increased demand',
      detail: 'Consumption is trending upward. Consider pre-cooling buildings during off-peak hours and optimizing HVAC setpoints.',
    });
  } else if (forecast.trend === 'down') {
    recs.push({
      title: 'Capitalize on declining demand',
      detail: 'Energy use is decreasing. Review if HVAC can be further optimized during low-occupancy periods.',
    });
  } else {
    recs.push({
      title: 'Maintain current settings',
      detail: 'Consumption is stable. Continue monitoring and look for room-specific optimization opportunities.',
    });
  }
  if (peak) {
    recs.push({
      title: `Plan for peak day (${formatDate(peak.date)})`,
      detail: `Predicted peak of ${formatKwh(peak.predictedKwh)}. Ensure cooling systems are serviced and operating at peak efficiency before this date.`,
    });
  }
  recs.push({
    title: 'Implement load shifting',
    detail: 'Move non-critical HVAC operations to off-peak hours (22:00–06:00) to reduce peak demand charges and strain on equipment.',
  });
  recs.push({
    title: 'Set up automated alerts',
    detail: `Configure alerts when actual consumption deviates more than ${forecast.mape.toFixed(0)}% from forecast — this indicates unexpected changes requiring investigation.`,
  });
  return recs;
}
