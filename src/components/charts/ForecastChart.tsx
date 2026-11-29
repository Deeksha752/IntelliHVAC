import { useMemo, useState } from 'react';

interface ForecastChartProps {
  historical: { label: string; value: number }[];
  forecast: { label: string; value: number; lower: number; upper: number }[];
  height?: number;
}

export function ForecastChart({ historical, forecast, height = 280 }: ForecastChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 800;
  const padding = { top: 20, right: 20, bottom: 36, left: 70 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const all = [...historical, ...forecast.map((f) => ({ label: f.label, value: f.value }))];
  const bounds = useMemo(() => {
    const vals = [
      ...historical.map((h) => h.value),
      ...forecast.flatMap((f) => [f.lower, f.upper, f.value]),
    ];
    if (vals.length === 0) return { min: 0, max: 1 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;
    return { min: min - range * 0.1, max: max + range * 0.1 };
  }, [historical, forecast]);

  const totalLen = all.length;
  const histLen = historical.length;
  const x = (i: number) => padding.left + (i / Math.max(1, totalLen - 1)) * chartW;
  const y = (v: number) => padding.top + (1 - (v - bounds.min) / (bounds.max - bounds.min)) * chartH;

  const histPath = historical
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`)
    .join(' ');

  const forecastStart = histLen - 1;
  const forecastLine = forecast
    .map((d, i) => {
      const idx = forecastStart + i;
      return `${i === 0 ? 'M' : 'L'} ${x(idx).toFixed(1)} ${y(d.value).toFixed(1)}`;
    })
    .join(' ');

  const bandPath = useMemo(() => {
    const top = forecast.map((d, i) => {
      const idx = forecastStart + i;
      return `${i === 0 ? 'M' : 'L'} ${x(idx).toFixed(1)} ${y(d.upper).toFixed(1)}`;
    });
    const bottom = forecast
      .map((d, i) => {
        const idx = forecastStart + (forecast.length - 1 - i);
        return `L ${x(idx).toFixed(1)} ${y(forecast[forecast.length - 1 - i].lower).toFixed(1)}`;
      })
      .join(' ');
    return `${top.join(' ')} ${bottom} Z`;
  }, [forecast, totalLen]);

  const yTicks = 5;
  const xTickStep = Math.max(1, Math.ceil(totalLen / 10));

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }}>
        <defs>
          <linearGradient id="forecast-band" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const v = bounds.min + ((bounds.max - bounds.min) * i) / yTicks;
          const yy = y(v);
          return (
            <g key={i}>
              <line x1={padding.left} y1={yy} x2={width - padding.right} y2={yy} stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />
              <text x={padding.left - 10} y={yy + 4} textAnchor="end" className="fill-slate-500" fontSize="11">
                {v >= 1000 ? `${(v / 1000).toFixed(1)}M` : v.toFixed(0)}
              </text>
            </g>
          );
        })}

        {all.map((d, i) =>
          i % xTickStep === 0 ? (
            <text key={i} x={x(i)} y={height - 10} textAnchor="middle" className="fill-slate-500" fontSize="11">
              {d.label}
            </text>
          ) : null
        )}

        {bandPath && <path d={bandPath} fill="url(#forecast-band)" />}

        <path d={histPath} fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={forecastLine} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeDasharray="6 4" strokeLinejoin="round" />

        {historical.length > 0 && (
          <circle cx={x(histLen - 1)} cy={y(historical[histLen - 1].value)} r="5" fill="#0ea5e9" stroke="#fff" strokeWidth="2" />
        )}

        {hover !== null && all[hover] && (
          <g>
            <line x1={x(hover)} y1={padding.top} x2={x(hover)} y2={padding.top + chartH} stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 2" />
            <circle cx={x(hover)} cy={y(all[hover].value)} r="4" fill={hover >= histLen ? '#f59e0b' : '#0ea5e9'} stroke="#fff" strokeWidth="2" />
          </g>
        )}

        {all.map((d, i) => (
          <rect
            key={i}
            x={x(i) - chartW / totalLen / 2}
            y={padding.top}
            width={chartW / totalLen}
            height={chartH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>

      <div className="mt-2 flex items-center gap-4 text-xs text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded bg-cyan-500" /> Historical
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded bg-amber-500" /> Forecast
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded bg-amber-400/30 border border-amber-400" /> Confidence band
        </span>
      </div>
    </div>
  );
}
