interface ScoreRingProps {
  score: number;
  size?: number;
  thickness?: number;
  label?: string;
}

export function ScoreRing({ score, size = 120, thickness = 10, label }: ScoreRingProps) {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (score / 100) * circumference;
  const color = score >= 85 ? '#34d399' : score >= 70 ? '#fbbf24' : '#fb7185';
  const trackColor = '#1e293b';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={thickness} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeDasharray={`${dash} ${circumference - dash}`}
            strokeLinecap="round"
            className="transition-all duration-700"
            style={{ filter: `drop-shadow(0 0 6px ${color}40)` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-white">{score.toFixed(0)}</span>
          <span className="text-[10px] text-slate-500">/ 100</span>
        </div>
      </div>
      {label && <span className="text-sm font-medium text-slate-400">{label}</span>}
    </div>
  );
}
