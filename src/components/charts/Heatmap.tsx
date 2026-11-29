import { useMemo, useState } from 'react';
import { formatKwh } from '@/lib/format';

interface HeatmapProps {
  data: { floor: string; hour: number; value: number }[];
  floors: string[];
}

function colorScale(value: number, min: number, max: number): string {
  if (max === min) return '#0e293f';
  const t = (value - min) / (max - min);
  if (t < 0.25) return '#0c2d3f';
  if (t < 0.5) return '#0e7490';
  if (t < 0.7) return '#06b6d4';
  if (t < 0.85) return '#22d3ee';
  return '#67e8f9';
}

export function Heatmap({ data, floors }: HeatmapProps) {
  const [hover, setHover] = useState<{ floor: string; hour: number; value: number } | null>(null);

  const { min, max } = useMemo(() => {
    if (data.length === 0) return { min: 0, max: 0 };
    const values = data.map((d) => d.value);
    return { min: Math.min(...values), max: Math.max(...values) };
  }, [data]);

  if (data.length === 0) {
    return <div className="flex items-center justify-center text-slate-500 text-sm h-48">No data available</div>;
  }

  const cellW = 28;
  const cellH = 32;
  const labelW = 70;
  const labelH = 24;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        width={labelW + 24 * cellW + 20}
        height={labelH + floors.length * cellH + 20}
        className="max-w-full"
      >
        {Array.from({ length: 24 }, (_, h) => (
          <text
            key={h}
            x={labelW + h * cellW + cellW / 2}
            y={labelH - 8}
            textAnchor="middle"
            className="fill-slate-500"
            fontSize="10"
          >
            {h}h
          </text>
        ))}

        {floors.map((floor, fi) => (
          <text
            key={floor}
            x={labelW - 8}
            y={labelH + fi * cellH + cellH / 2 + 4}
            textAnchor="end"
            className="fill-slate-400"
            fontSize="11"
          >
            {floor}
          </text>
        ))}

        {data.map((cell, i) => {
          const fi = floors.indexOf(cell.floor);
          if (fi < 0) return null;
          return (
            <rect
              key={i}
              x={labelW + cell.hour * cellW}
              y={labelH + fi * cellH}
              width={cellW - 2}
              height={cellH - 2}
              rx="3"
              fill={colorScale(cell.value, min, max)}
              stroke="#0c121f"
              strokeWidth="1"
              className="cursor-pointer transition-transform"
              opacity={hover === null || (hover.floor === cell.floor && hover.hour === cell.hour) ? 1 : 0.7}
              onMouseEnter={() => setHover(cell)}
              onMouseLeave={() => setHover(null)}
            >
              <title>{`${cell.floor} at ${cell.hour}:00 — ${formatKwh(cell.value)}`}</title>
            </rect>
          );
        })}
      </svg>

      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
        <span>Low</span>
        <div className="h-3 w-32 rounded-full bg-gradient-to-r from-[#0c2d3f] via-[#06b6d4] to-[#67e8f9]" />
        <span>High</span>
        <span className="ml-3 text-slate-500">
          Range: {formatKwh(min)} – {formatKwh(max)}
        </span>
      </div>

      {hover && (
        <div className="mt-2 text-sm text-slate-400">
          <span className="font-medium text-slate-200">{hover.floor}</span> at{' '}
          <span className="font-medium text-slate-200">{hover.hour}:00</span> —{' '}
          <span className="font-medium text-cyan-400">{formatKwh(hover.value)}</span>
        </div>
      )}
    </div>
  );
}
