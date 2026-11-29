import type { HvacReading } from '@/types';

const FLOORS = ['Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105'];
const ZONES = ['HVAC Unit A', 'HVAC Unit B', 'HVAC Unit C'];

const DAY_MS = 24 * 60 * 60 * 1000;

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export interface GenerationOptions {
  days: number;
  startDate: string;
  seed?: number;
  injectIssues?: boolean;
}

export function generateHvacData(opts: GenerationOptions): HvacReading[] {
  const { days, startDate, seed = 42, injectIssues = true } = opts;
  const rand = seededRandom(seed);
  // Separate stream for the extended signals so the original simulated values are unchanged
  const rand2 = seededRandom(seed + 7919);
  const start = new Date(startDate).getTime();
  const readings: HvacReading[] = [];
  const seenKeys = new Set<string>();

  for (let d = 0; d < days; d++) {
    const dayMs = start + d * DAY_MS;
    const dateStr = new Date(dayMs).toISOString().slice(0, 10);
    const dayOfWeek = new Date(dayMs).getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const outdoorBase = 18 + 8 * Math.sin((d / days) * Math.PI * 2);

    for (const floor of FLOORS) {
      const floorIdx = FLOORS.indexOf(floor);
      const floorBase = 40 + floorIdx * 12;

      for (const zone of ZONES) {
        for (let h = 0; h < 24; h++) {
          const isNight = h < 6 || h > 20;
          const isPeak = h >= 13 && h <= 17;
          const occupancy = isWeekend
            ? Math.max(0, Math.round((isNight ? 2 : 12) * (0.4 + rand() * 0.4)))
            : Math.max(0, Math.round((isNight ? 4 : 35) * (0.7 + rand() * 0.5)));

          let electricity = floorBase;
          if (isPeak) electricity *= 1.5;
          else if (!isNight) electricity *= 1.2;
          else electricity *= 0.45;
          electricity += occupancy * 0.8;
          electricity += (outdoorBase - 20) * 1.5;
          electricity *= 0.85 + rand() * 0.3;

          const temperatureC = 21 + (occupancy > 20 ? 1.5 : 0) + (rand() - 0.5) * 2;
          const humidityPct = 45 + (rand() - 0.5) * 10;
          const outdoorTempC = outdoorBase + (h - 12) * 0.3 + (rand() - 0.5) * 2;

          let hasMissingValue = false;
          let isDuplicate = false;
          let isInconsistent = false;

          if (injectIssues) {
            if (rand() < 0.018) hasMissingValue = true;
            if (rand() < 0.006) isDuplicate = true;
            if (rand() < 0.008) isInconsistent = true;
          }

          // Extended simulated signals: CO₂, air speed and thermal-sensation votes (-3..+3)
          const airSpeedMs = 0.05 + rand2() * 0.3;
          const co2Ppm = 410 + occupancy * 13 + (isNight ? 0 : 60) + floorIdx * 25 + (rand2() - 0.5) * 70;
          const voteRaw = (temperatureC - 21.6) * 1.6 - (airSpeedMs - 0.2) * 2.5 + (humidityPct - 45) * 0.04 + (rand2() - 0.5) * 1.2;
          const comfortVote = Math.max(-3, Math.min(3, Math.round(voteRaw)));

          const ts = new Date(dayMs + h * 60 * 60 * 1000).toISOString();
          const key = `${dateStr}-${h}-${floor}-${zone}`;

          let elecValue = electricity;
          if (hasMissingValue) elecValue = NaN;
          if (isInconsistent) elecValue *= 4.5;
          if (isPeak && !isWeekend && rand() < 0.03) elecValue *= 2.4;

          const tempVal = hasMissingValue && rand() < 0.3 ? NaN : temperatureC;
          const humidVal = hasMissingValue && rand() < 0.2 ? NaN : humidityPct;
          const occVal = hasMissingValue && rand() < 0.15 ? NaN : occupancy;

          if (!isDuplicate || !seenKeys.has(key)) {
            seenKeys.add(key);
            readings.push({
              id: `${key}-${readings.length}`,
              timestamp: ts,
              date: dateStr,
              hour: h,
              floor,
              zone,
              electricityKwh: elecValue,
              temperatureC: tempVal,
              humidityPct: humidVal,
              occupancy: occVal,
              outdoorTempC,
              hasMissingValue,
              isDuplicate,
              isInconsistent,
              co2Ppm,
              airSpeedMs,
              comfortVote,
            });
          }
        }
      }
    }
  }

  if (injectIssues) {
    const anomalyReadings = readings.filter(
      (r) => !r.hasMissingValue && r.hour >= 9 && r.hour <= 18
    );
    for (let i = 0; i < 8; i++) {
      const idx = Math.floor(rand() * anomalyReadings.length);
      const r = anomalyReadings[idx];
      if (r && !r.isInconsistent) {
        r.electricityKwh *= 2.8;
        r.isInconsistent = true;
      }
    }
  }

  return readings;
}

export { FLOORS, ZONES };
