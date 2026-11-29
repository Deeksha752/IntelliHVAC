import { useMemo } from 'react';

interface DonutProps {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}

export function DonutChart({
  segments,
  size = 180,
  thickness = 28,
  centerLabel,
  centerValue,
}: DonutProps) {
  const { paths, total } = useMemo(() => {
    const total = segments.reduce((a, b) => a + b.value, 0);
    const radius = (size - thickness) / 2;
    const cx = size / 2;
    const cy = size / 2;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const paths = segments.map((s) => {
      const fraction = total > 0 ? s.value / total : 0;
      const dash = fraction * circumference;
      const gap = circumference - dash;
      const rotation = (offset / circumference) * 360 - 90;
      offset += dash;
      return {
        ...s,
        dashArray: `${dash} ${gap}`,
        rotation,
        cx,
        cy,
        radius,
      };
    });

    return { paths, total };
  }, [segments, size, thickness]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={(size - thickness) / 2}
            fill="none"
            stroke="#1e293b"
            strokeWidth={thickness}
          />
          {paths.map((p, i) => (
            <circle
              key={i}
              cx={p.cx}
              cy={p.cy}
              r={p.radius}
              fill="none"
              stroke={p.color}
              strokeWidth={thickness}
              strokeDasharray={p.dashArray}
              strokeDashoffset={0}
              style={{
                transform: `rotate(${p.rotation}deg)`,
                transformOrigin: 'center',
              }}
            />
          ))}
        </svg>
        {(centerLabel || centerValue) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {centerValue && <span className="text-2xl font-bold text-white">{centerValue}</span>}
            {centerLabel && <span className="text-xs text-slate-500">{centerLabel}</span>}
          </div>
        )}
      </div>
      <div className="w-full space-y-1.5">
        {segments.map((s, i) => (
          <div key={i} className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
              <span className="text-slate-400">{s.label}</span>
            </div>
            <span className="font-medium text-slate-200">
              {total > 0 ? `${((s.value / total) * 100).toFixed(1)}%` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
