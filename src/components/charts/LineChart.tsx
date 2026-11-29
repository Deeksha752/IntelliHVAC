import { useMemo, useState } from 'react';
import { formatKwh } from '@/lib/format';

interface LineChartProps {
  data: { label: string; value: number }[];
  height?: number;
  color?: string;
  fill?: boolean;
  yFormat?: (n: number) => string;
  showAxis?: boolean;
}

export function LineChart({
  data,
  height = 240,
  color = '#0ea5e9',
  fill = true,
  yFormat = formatKwh,
  showAxis = true,
}: LineChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 800;
  const padding = { top: 20, right: 20, bottom: 36, left: 70 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const { points, areaPath, linePath, minVal, maxVal } = useMemo(() => {
    if (data.length === 0) {
      return { points: [], areaPath: '', linePath: '', minVal: 0, maxVal: 0 };
    }
    const values = data.map((d) => d.value);
    const minV = Math.min(...values, 0);
    const maxV = Math.max(...values);
    const range = maxV - minV || 1;
    const padded = range * 0.1;
    const min = minV - padded;
    const max = maxV + padded;

    const pts = data.map((d, i) => {
      const x = padding.left + (i / Math.max(1, data.length - 1)) * chartW;
      const y = padding.top + (1 - (d.value - min) / (max - min)) * chartH;
      return { x, y, ...d };
    });

    const line = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${padding.top + chartH} L ${pts[0].x.toFixed(1)} ${padding.top + chartH} Z`;

    return { points: pts, areaPath: area, linePath: line, minVal: min, maxVal: max };
  }, [data, chartW, chartH]);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-slate-500 text-sm" style={{ height }}>
        No data available
      </div>
    );
  }

  const yTicks = 5;
  const yTickValues = Array.from({ length: yTicks + 1 }, (_, i) => minVal + ((maxVal - minVal) * i) / yTicks);
  const xTickStep = Math.max(1, Math.ceil(data.length / 8));

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }}>
        <defs>
          <linearGradient id={`grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {showAxis &&
          yTickValues.map((v, i) => {
            const y = padding.top + (1 - (v - minVal) / (maxVal - minVal)) * chartH;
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

        {showAxis &&
          data.map((d, i) =>
            i % xTickStep === 0 ? (
              <text
                key={i}
                x={padding.left + (i / Math.max(1, data.length - 1)) * chartW}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500"
                fontSize="11"
              >
                {d.label}
              </text>
            ) : null
          )}

        {fill && <path d={areaPath} fill={`url(#grad-${color.replace('#', '')})`} />}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />

        {hover !== null && points[hover] && (
          <g>
            <line
              x1={points[hover].x}
              y1={padding.top}
              x2={points[hover].x}
              y2={padding.top + chartH}
              stroke={color}
              strokeWidth="1"
              strokeDasharray="4 2"
              opacity="0.5"
            />
            <circle cx={points[hover].x} cy={points[hover].y} r="5" fill={color} stroke="#fff" strokeWidth="2" />
          </g>
        )}

        {points.map((p, i) => (
          <rect
            key={i}
            x={p.x - chartW / data.length / 2}
            y={padding.top}
            width={chartW / data.length}
            height={chartH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>

      {hover !== null && points[hover] && (
        <div
          className="absolute pointer-events-none rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white shadow-xl z-10 whitespace-nowrap"
          style={{
            left: `${(points[hover].x / width) * 100}%`,
            top: 4,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-medium">{points[hover].label}</div>
          <div className="text-cyan-400">{yFormat(points[hover].value)}</div>
        </div>
      )}
    </div>
  );
}
