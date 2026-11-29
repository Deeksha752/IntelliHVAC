import { useMemo, useState } from 'react';
import { formatKwh } from '@/lib/format';

interface BarChartProps {
  data: { label: string; value: number; color?: string }[];
  height?: number;
  color?: string;
  yFormat?: (n: number) => string;
  horizontal?: boolean;
}

export function BarChart({
  data,
  height = 240,
  color = '#0ea5e9',
  yFormat = formatKwh,
  horizontal = false,
}: BarChartProps) {
  const [hover, setHover] = useState<number | null>(null);

  const { bars, maxVal } = useMemo(() => {
    if (data.length === 0) return { bars: [], maxVal: 0 };
    const maxV = Math.max(...data.map((d) => d.value), 1);
    return { bars: data, maxVal: maxV * 1.1 };
  }, [data]);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-slate-500 text-sm" style={{ height }}>
        No data available
      </div>
    );
  }

  if (horizontal) {
    return (
      <div className="w-full space-y-2">
        {bars.map((d, i) => (
          <div
            key={i}
            className="group relative"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-slate-400">{d.label}</span>
              <span className="text-sm font-medium text-slate-200">{yFormat(d.value)}</span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${(d.value / maxVal) * 100}%`,
                  backgroundColor: d.color || color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const width = 800;
  const padding = { top: 20, right: 20, bottom: 40, left: 70 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const barW = chartW / bars.length;
  const yTicks = 5;

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }}>
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const v = (maxVal * i) / yTicks;
          const y = padding.top + (1 - v / maxVal) * chartH;
          return (
            <g key={i}>
              <line
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <text x={padding.left - 10} y={y + 4} textAnchor="end" className="fill-slate-500" fontSize="11">
                {yFormat(v)}
              </text>
            </g>
          );
        })}

        {bars.map((d, i) => {
          const barH = (d.value / maxVal) * chartH;
          const x = padding.left + i * barW + barW * 0.15;
          const y = padding.top + chartH - barH;
          const w = barW * 0.7;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect
                x={x}
                y={y}
                width={w}
                height={barH}
                rx="4"
                fill={d.color || color}
                opacity={hover === null || hover === i ? 1 : 0.5}
                className="transition-opacity duration-200"
              />
              <text
                x={x + w / 2}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400"
                fontSize="11"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hover !== null && bars[hover] && (
        <div
          className="absolute pointer-events-none rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white shadow-xl z-10"
          style={{
            left: `${((padding.left + hover * barW + barW / 2) / width) * 100}%`,
            top: 4,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-medium">{bars[hover].label}</div>
          <div className="text-cyan-400">{yFormat(bars[hover].value)}</div>
        </div>
      )}
    </div>
  );
}
