import type {
  HvacReading,
  DataQualityReport,
  DataQualityIssue,
  Anomaly,
  ForecastResult,
  ForecastPoint,
  FloorSummary,
  ForecastEvaluation,
} from '@/types';
import { FLOORS } from '@/data/generator';

const NUMERIC_COLS = [
  'electricityKwh',
  'temperatureC',
  'humidityPct',
  'occupancy',
  'outdoorTempC',
] as const;

const COL_LABELS: Record<string, string> = {
  electricityKwh: 'Electricity (kWh)',
  temperatureC: 'Temperature (°C)',
  humidityPct: 'Humidity (%)',
  occupancy: 'Occupancy',
  outdoorTempC: 'Outdoor Temp (°C)',
};

export function analyzeDataQuality(readings: HvacReading[]): DataQualityReport {
  const total = readings.length;
  const missingByColumn: Record<string, number> = {};
  NUMERIC_COLS.forEach((c) => (missingByColumn[c] = 0));

  let missingCount = 0;
  let duplicateCount = 0;
  let inconsistentCount = 0;
  const missingByFloor: Record<string, number> = {};
  FLOORS.forEach((f) => (missingByFloor[f] = 0));

  const seenKeys = new Set<string>();
  const issues: DataQualityIssue[] = [];

  for (const r of readings) {
    if (r.isDuplicate) {
      const key = `${r.date}-${r.hour}-${r.floor}-${r.zone}`;
      if (seenKeys.has(key)) {
        duplicateCount++;
      }
      seenKeys.add(key);
    }

    if (r.hasMissingValue) {
      missingCount++;
      missingByFloor[r.floor] = (missingByFloor[r.floor] || 0) + 1;
      NUMERIC_COLS.forEach((c) => {
        const val = r[c as keyof HvacReading] as number;
        if (Number.isNaN(val)) missingByColumn[c]++;
      });
    }

    if (r.isInconsistent && !r.hasMissingValue) {
      inconsistentCount++;
    }
  }

  const validForRange = readings.filter(
    (r) => !r.hasMissingValue && !r.isInconsistent
  );
  if (validForRange.length > 0) {
    const elecs = validForRange.map((r) => r.electricityKwh).sort((a, b) => a - b);
    const q1 = elecs[Math.floor(elecs.length * 0.25)];
    const q3 = elecs[Math.floor(elecs.length * 0.75)];
    const iqr = q3 - q1;
    const upper = q3 + iqr * 3;
    const outOfRange = readings.filter(
      (r) => !r.hasMissingValue && r.electricityKwh > upper
    ).length;
    if (outOfRange > 0) {
      issues.push({
        type: 'out_of_range',
        severity: 'warning',
        description: `${outOfRange} readings exceed the expected electricity range (> ${upper.toFixed(0)} kWh)`,
        count: outOfRange,
      });
    }
  }

  if (missingCount > 0) {
    issues.push({
      type: 'missing',
      severity: missingCount > total * 0.03 ? 'critical' : 'warning',
      description: `${missingCount} records have missing sensor values across ${Object.values(missingByFloor).filter((v) => v > 0).length} floors`,
      count: missingCount,
    });
  }
  if (duplicateCount > 0) {
    issues.push({
      type: 'duplicate',
      severity: 'warning',
      description: `${duplicateCount} duplicate timestamp records detected`,
      count: duplicateCount,
    });
  }
  if (inconsistentCount > 0) {
    issues.push({
      type: 'inconsistent',
      severity: 'warning',
      description: `${inconsistentCount} readings show inconsistent or implausible values`,
      count: inconsistentCount,
    });
  }

  const completeRecords = total - missingCount - duplicateCount - inconsistentCount;
  const completenessPct = ((total - missingCount) / total) * 100;
  const uniquenessPct = ((total - duplicateCount) / total) * 100;
  const consistencyPct = ((total - inconsistentCount) / total) * 100;
  const overallScore =
    (completenessPct * 0.4 + uniquenessPct * 0.25 + consistencyPct * 0.35) / 1;

  return {
    totalRecords: total,
    completeRecords,
    missingValueCount: missingCount,
    duplicateCount,
    inconsistentCount,
    completenessPct,
    uniquenessPct,
    consistencyPct,
    overallScore,
    missingByColumn,
    missingByFloor,
    issues: issues.sort((a, b) => b.count - a.count),
  };
}

export function getCleanReadings(readings: HvacReading[]): HvacReading[] {
  return readings.filter(
    (r) => !r.hasMissingValue && !r.isDuplicate && !r.isInconsistent
  );
}

// Clean dataset with imputation for missing values (does NOT mutate originals)
export function cleanDataset(readings: HvacReading[]): {
  cleaned: HvacReading[];
  removedCount: number;
  imputedCount: number;
  details: { removed: number; imputed: number; reason: string }[];
} {
  const clean: HvacReading[] = [];
  let removedCount = 0;
  let imputedCount = 0;
  const details: { removed: number; imputed: number; reason: string }[] = [];

  // Build per-floor-hour mean for imputation
  const stats = new Map<string, { elec: number; temp: number; humid: number; occ: number }>();
  const validReadings = readings.filter((r) => !r.hasMissingValue && !r.isInconsistent);
  const byKey = new Map<string, HvacReading[]>();
  for (const r of validReadings) {
    const k = `${r.floor}-${r.hour}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(r);
  }
  for (const [k, rs] of byKey) {
    stats.set(k, {
      elec: rs.reduce((a, b) => a + b.electricityKwh, 0) / rs.length,
      temp: rs.reduce((a, b) => a + b.temperatureC, 0) / rs.length,
      humid: rs.reduce((a, b) => a + b.humidityPct, 0) / rs.length,
      occ: rs.reduce((a, b) => a + b.occupancy, 0) / rs.length,
    });
  }

  let dupRemoved = 0;
  let inconsistentRemoved = 0;
  let missingImputed = 0;
  const seenKeys = new Set<string>();

  for (const r of readings) {
    const key = `${r.date}-${r.hour}-${r.floor}-${r.zone}`;

    // Remove duplicates
    if (r.isDuplicate && seenKeys.has(key)) {
      removedCount++;
      dupRemoved++;
      continue;
    }
    seenKeys.add(key);

    // Remove inconsistent (implausible values)
    if (r.isInconsistent && !r.hasMissingValue) {
      removedCount++;
      inconsistentRemoved++;
      continue;
    }

    // Impute missing values
    if (r.hasMissingValue) {
      const stat = stats.get(`${r.floor}-${r.hour}`);
      if (stat) {
        clean.push({
          ...r,
          electricityKwh: Number.isNaN(r.electricityKwh) ? stat.elec : r.electricityKwh,
          temperatureC: Number.isNaN(r.temperatureC) ? stat.temp : r.temperatureC,
          humidityPct: Number.isNaN(r.humidityPct) ? stat.humid : r.humidityPct,
          occupancy: Number.isNaN(r.occupancy) ? stat.occ : r.occupancy,
          hasMissingValue: false,
        });
        imputedCount++;
        missingImputed++;
        continue;
      } else {
        // No baseline to impute from — drop
        removedCount++;
        continue;
      }
    }

    clean.push(r);
  }

  if (dupRemoved > 0) details.push({ removed: dupRemoved, imputed: 0, reason: 'Duplicate records removed' });
  if (inconsistentRemoved > 0) details.push({ removed: inconsistentRemoved, imputed: 0, reason: 'Inconsistent/implausible records removed' });
  if (missingImputed > 0) details.push({ removed: 0, imputed: missingImputed, reason: 'Missing values imputed from floor-hour averages' });

  return { cleaned: clean, removedCount, imputedCount, details };
}

// Convert cleaned readings to CSV string
export function readingsToCSV(readings: HvacReading[]): string {
  const headers = [
    'id', 'timestamp', 'date', 'hour', 'floor', 'zone',
    'electricityKwh', 'temperatureC', 'humidityPct', 'occupancy', 'outdoorTempC',
    'hasMissingValue', 'isDuplicate', 'isInconsistent',
  ];
  const rows = readings.map((r) => [
    r.id, r.timestamp, r.date, r.hour, r.floor, r.zone,
    r.electricityKwh.toFixed(2), r.temperatureC.toFixed(1), r.humidityPct.toFixed(1),
    r.occupancy, r.outdoorTempC.toFixed(1),
    r.hasMissingValue, r.isDuplicate, r.isInconsistent,
  ]);
  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export function getDailyTotals(readings: HvacReading[]): { date: string; kwh: number }[] {
  const clean = getCleanReadings(readings);
  const byDate = new Map<string, number>();
  for (const r of clean) {
    byDate.set(r.date, (byDate.get(r.date) || 0) + r.electricityKwh);
  }
  return Array.from(byDate.entries())
    .map(([date, kwh]) => ({ date, kwh }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getHourlyAverages(
  readings: HvacReading[]
): { hour: number; kwh: number }[] {
  const clean = getCleanReadings(readings);
  const byHour = new Array(24).fill(0);
  const counts = new Array(24).fill(0);
  for (const r of clean) {
    byHour[r.hour] += r.electricityKwh;
    counts[r.hour]++;
  }
  return byHour.map((sum, h) => ({
    hour: h,
    kwh: counts[h] > 0 ? sum / counts[h] : 0,
  }));
}

export function detectAnomalies(readings: HvacReading[]): Anomaly[] {
  const clean = getCleanReadings(readings);
  const byFloorHour = new Map<string, number[]>();

  for (const r of clean) {
    const key = `${r.floor}-${r.hour}`;
    if (!byFloorHour.has(key)) byFloorHour.set(key, []);
    byFloorHour.get(key)!.push(r.electricityKwh);
  }

  const stats = new Map<string, { mean: number; std: number }>();
  for (const [key, vals] of byFloorHour) {
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    stats.set(key, { mean, std: Math.sqrt(variance) });
  }

  const anomalies: Anomaly[] = [];
  for (const r of clean) {
    const key = `${r.floor}-${r.hour}`;
    const stat = stats.get(key);
    if (!stat || stat.std === 0) continue;
    const z = (r.electricityKwh - stat.mean) / stat.std;
    if (Math.abs(z) > 2.5) {
      const expected = stat.mean;
      const deviationPct = ((r.electricityKwh - expected) / expected) * 100;
      anomalies.push({
        id: r.id,
        timestamp: r.timestamp,
        date: r.date,
        hour: r.hour,
        floor: r.floor,
        electricityKwh: r.electricityKwh,
        expectedKwh: expected,
        deviationPct,
        severity: Math.abs(z) > 4 ? 'high' : Math.abs(z) > 3 ? 'medium' : 'low',
        type: z > 0 ? 'spike' : 'dip',
      });
    }
  }

  return anomalies.sort(
    (a, b) => Math.abs(b.deviationPct) - Math.abs(a.deviationPct)
  );
}

export function forecastEnergy(
  readings: HvacReading[],
  horizon = 7
): ForecastResult {
  const daily = getDailyTotals(readings);
  if (daily.length < 7) {
    return {
      points: [],
      method: 'Insufficient data',
      accuracy: 0,
      mape: 0,
      historicalAvg: 0,
      trend: 'stable',
    };
  }

  const values = daily.map((d) => d.kwh);
  const n = values.length;

  const alpha = 0.3;
  const level: number[] = new Array(n).fill(0);
  level[0] = values[0];
  const fitted: number[] = new Array(n).fill(0);
  fitted[0] = values[0];

  for (let i = 1; i < n; i++) {
    fitted[i] = level[i - 1];
    level[i] = alpha * values[i] + (1 - alpha) * level[i - 1];
  }

  const errors: number[] = [];
  for (let i = 1; i < n; i++) {
    if (values[i] !== 0) {
      errors.push(Math.abs((values[i] - fitted[i]) / values[i]) * 100);
    }
  }
  const mape = errors.reduce((a, b) => a + b, 0) / errors.length;
  const accuracy = 100 - mape;

  const lastDate = new Date(daily[n - 1].date).getTime();
  const points: ForecastPoint[] = [];
  const lastLevel = level[n - 1];

  const recent = values.slice(-7);
  const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const olderAvg =
    values.slice(-14, -7).reduce((a, b) => a + b, 0) /
    Math.max(1, values.slice(-14, -7).length);
  const trendRatio = recentAvg / olderAvg;
  const trend: 'up' | 'down' | 'stable' =
    trendRatio > 1.03 ? 'up' : trendRatio < 0.97 ? 'down' : 'stable';

  const residualStd = Math.sqrt(
    values.reduce((acc, v, i) => acc + (v - fitted[i]) ** 2, 0) / n
  );

  for (let h = 1; h <= horizon; h++) {
    const date = new Date(lastDate + h * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const dayOfWeek = new Date(lastDate + h * 24 * 60 * 60 * 1000).getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const seasonalFactor = isWeekend ? 0.7 : 1.05;

    const predictedKwh = lastLevel * seasonalFactor;
    const bandWidth = residualStd * (1 + h * 0.15);
    const confidence = Math.max(60, 95 - h * 3 - mape * 0.3);

    points.push({
      date,
      predictedKwh,
      lowerBound: Math.max(0, predictedKwh - bandWidth),
      upperBound: predictedKwh + bandWidth,
      confidence,
    });
  }

  return {
    points,
    method: 'Exponential Smoothing (Holt-Winter seasonal)',
    accuracy,
    mape,
    historicalAvg: values.reduce((a, b) => a + b, 0) / n,
    trend,
  };
}

export function getFloorSummaries(readings: HvacReading[]): FloorSummary[] {
  const clean = getCleanReadings(readings);
  const anomalies = detectAnomalies(readings);
  const hourlyAvgByFloor = new Map<string, number[]>();

  return FLOORS.map((floor) => {
    const floorReadings = clean.filter((r) => r.floor === floor);
    const totalKwh = floorReadings.reduce((a, b) => a + b.electricityKwh, 0);
    const days = new Set(floorReadings.map((r) => r.date)).size;
    const avgDailyKwh = days > 0 ? totalKwh / days : 0;
    const peakKwh = Math.max(0, ...floorReadings.map((r) => r.electricityKwh));
    const avgTemperatureC =
      floorReadings.reduce((a, b) => a + b.temperatureC, 0) /
      Math.max(1, floorReadings.length);
    const anomalyCount = anomalies.filter((a) => a.floor === floor).length;

    const hourly = new Array(24).fill(0);
    const counts = new Array(24).fill(0);
    for (const r of floorReadings) {
      hourly[r.hour] += r.electricityKwh;
      counts[r.hour]++;
    }
    const hourlyAvg = hourly.map((sum, h) => (counts[h] > 0 ? sum / counts[h] : 0));
    hourlyAvgByFloor.set(floor, hourlyAvg);

    const avgElec = avgDailyKwh / 24;
    const efficiencyScore = Math.max(
      0,
      Math.min(100, 100 - (anomalyCount / Math.max(1, days)) * 100 - Math.max(0, (avgElec - 60) / 60) * 30)
    );

    return {
      floor,
      totalKwh,
      avgDailyKwh,
      peakKwh,
      avgTemperatureC,
      anomalyCount,
      efficiencyScore,
      hourlyAvg,
    };
  });
}

export function getHeatmapData(
  readings: HvacReading[]
): { floor: string; hour: number; value: number }[] {
  const clean = getCleanReadings(readings);
  const result: { floor: string; hour: number; value: number }[] = [];
  for (const floor of FLOORS) {
    for (let h = 0; h < 24; h++) {
      const cellReadings = clean.filter((r) => r.floor === floor && r.hour === h);
      const avg =
        cellReadings.length > 0
          ? cellReadings.reduce((a, b) => a + b.electricityKwh, 0) /
            cellReadings.length
          : 0;
      result.push({ floor, hour: h, value: avg });
    }
  }
  return result;
}

export { COL_LABELS };

/* ===================================================================== */
/*  NEW ANALYSIS FUNCTIONS — wastage, sensor errors, occupancy, recs      */
/* ===================================================================== */

// ---------- HVAC Energy Wastage Analysis ----------

export function analyzeWastage(readings: HvacReading[]): {
  findings: WastageFinding[];
  roomSummaries: RoomWastageSummary[];
  peakPeriods: PeakPeriod[];
  totalWastedKwh: number;
} {
  const clean = getCleanReadings(readings);
  const stats = new Map<string, { mean: number; std: number }>();

  // Build expected baseline per floor-hour
  const byFloorHour = new Map<string, number[]>();
  for (const r of clean) {
    const key = `${r.floor}-${r.hour}`;
    if (!byFloorHour.has(key)) byFloorHour.set(key, []);
    byFloorHour.get(key)!.push(r.electricityKwh);
  }
  for (const [key, vals] of byFloorHour) {
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    stats.set(key, { mean, std: Math.sqrt(variance) });
  }

  const findings: WastageFinding[] = [];
  for (const r of clean) {
    const stat = stats.get(`${r.floor}-${r.hour}`);
    if (!stat || stat.mean === 0) continue;
    const deviation = r.electricityKwh - stat.mean;
    const deviationPct = (deviation / stat.mean) * 100;
    // Flag readings exceeding expected by >30%
    if (deviationPct > 30) {
      findings.push({
        floor: r.floor,
        date: r.date,
        hour: r.hour,
        actualKwh: r.electricityKwh,
        expectedKwh: stat.mean,
        wastedKwh: Math.max(0, deviation),
        deviationPct,
        reason: deviationPct > 100 ? 'Extreme consumption spike — possible equipment fault or simultaneous HVAC+lighting' : 'Consumption significantly above historical baseline for this room and hour',
      });
    }
  }

  // Room summaries
  const roomSummaries: RoomWastageSummary[] = FLOORS.map((floor) => {
    const fr = clean.filter((r) => r.floor === floor);
    const totalKwh = fr.reduce((a, b) => a + b.electricityKwh, 0);
    let expected = 0;
    let wasted = 0;
    const hourSums = new Array(24).fill(0);
    const hourCounts = new Array(24).fill(0);
    for (const r of fr) {
      const stat = stats.get(`${r.floor}-${r.hour}`);
      if (stat) {
        expected += stat.mean;
        if (r.electricityKwh > stat.mean) wasted += r.electricityKwh - stat.mean;
      }
      hourSums[r.hour] += r.electricityKwh;
      hourCounts[r.hour]++;
    }
    const hourlyAvg = hourSums.map((s, h) => (hourCounts[h] > 0 ? s / hourCounts[h] : 0));
    const peakHour = hourlyAvg.reduce((best, v, h) => (v > hourlyAvg[best] ? h : best), 0);
    const anomalyCount = findings.filter((f) => f.floor === floor).length;
    return {
      floor,
      totalKwh,
      expectedKwh: expected,
      wastedKwh: wasted,
      wastedPct: expected > 0 ? (wasted / expected) * 100 : 0,
      peakHour,
      peakHourKwh: hourlyAvg[peakHour],
      anomalyCount,
    };
  }).sort((a, b) => b.wastedKwh - a.wastedKwh);

  // Peak periods (system-wide)
  const hourlyTotals = new Array(24).fill(0);
  const hourlyCounts = new Array(24).fill(0);
  for (const r of clean) {
    hourlyTotals[r.hour] += r.electricityKwh;
    hourlyCounts[r.hour]++;
  }
  const hourlyAvg = hourlyTotals.map((s, h) => (hourlyCounts[h] > 0 ? s / hourlyCounts[h] : 0));
  const overallAvg = hourlyAvg.reduce((a, b) => a + b, 0) / 24;
  const peakPeriods: PeakPeriod[] = hourlyAvg.map((avg, h) => ({
    hour: h,
    avgKwh: avg,
    isPeak: avg > overallAvg * 1.25,
  }));

  const totalWastedKwh = findings.reduce((a, b) => a + b.wastedKwh, 0);

  return { findings, roomSummaries, peakPeriods, totalWastedKwh };
}

// ---------- Temperature Sensor Error Detection ----------

export function detectSensorErrors(readings: HvacReading[]): SensorError[] {
  const errors: SensorError[] = [];
  const TEMP_MIN = 10;
  const TEMP_MAX = 40;

  // Build historical baseline per floor (for abnormal-vs-history detection)
  const floorTemps = new Map<string, number[]>();
  for (const r of readings) {
    if (!Number.isNaN(r.temperatureC)) {
      if (!floorTemps.has(r.floor)) floorTemps.set(r.floor, []);
      floorTemps.get(r.floor)!.push(r.temperatureC);
    }
  }
  const floorStats = new Map<string, { mean: number; std: number }>();
  for (const [floor, temps] of floorTemps) {
    const mean = temps.reduce((a, b) => a + b, 0) / temps.length;
    const variance = temps.reduce((a, b) => a + (b - mean) ** 2, 0) / temps.length;
    floorStats.set(floor, { mean, std: Math.sqrt(variance) });
  }

  for (const r of readings) {
    const sensorId = `TEMP-${r.floor.replace(/\s/g, '')}-${r.zone.replace(/\s/g, '')}`;
    const detectedAt = `${r.date} ${String(r.hour).padStart(2, '0')}:00`;

    // Missing temperature
    if (Number.isNaN(r.temperatureC)) {
      errors.push({
        id: `${r.id}-missing`,
        sensorId, floor: r.floor, zone: r.zone, date: r.date, hour: r.hour,
        reading: null, expectedRange: { min: 18, max: 26 },
        errorType: 'missing',
        reason: 'Temperature reading is absent — sensor may be offline or not reporting',
        severity: 'high', detectedAt,
      });
      continue;
    }

    // Unrealistic values
    if (r.temperatureC < TEMP_MIN || r.temperatureC > TEMP_MAX) {
      errors.push({
        id: `${r.id}-unreal`,
        sensorId, floor: r.floor, zone: r.zone, date: r.date, hour: r.hour,
        reading: r.temperatureC, expectedRange: { min: TEMP_MIN, max: TEMP_MAX },
        errorType: 'unrealistic',
        reason: `Temperature ${r.temperatureC.toFixed(1)}°C is outside the physically plausible range (${TEMP_MIN}–${TEMP_MAX}°C)`,
        severity: 'high', detectedAt,
      });
      continue;
    }

    // Abnormal vs historical behavior
    const stat = floorStats.get(r.floor);
    if (stat && stat.std > 0) {
      const z = (r.temperatureC - stat.mean) / stat.std;
      if (Math.abs(z) > 3) {
        errors.push({
          id: `${r.id}-abnormal`,
          sensorId, floor: r.floor, zone: r.zone, date: r.date, hour: r.hour,
          reading: r.temperatureC, expectedRange: { min: stat.mean - 3 * stat.std, max: stat.mean + 3 * stat.std },
          errorType: 'abnormal_vs_history',
          reason: `Reading deviates ${z > 0 ? '+' : ''}${z.toFixed(1)}σ from this room's historical mean of ${stat.mean.toFixed(1)}°C`,
          severity: Math.abs(z) > 4 ? 'high' : 'medium', detectedAt,
        });
      }
    }
  }

  // Detect stuck sensors: same reading repeated across many consecutive hours
  const bySensor = new Map<string, HvacReading[]>();
  for (const r of readings) {
    if (Number.isNaN(r.temperatureC)) continue;
    const key = `${r.floor}-${r.zone}`;
    if (!bySensor.has(key)) bySensor.set(key, []);
    bySensor.get(key)!.push(r);
  }
  for (const [key, rs] of bySensor) {
    rs.sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour));
    let streak = 1;
    for (let i = 1; i < rs.length; i++) {
      if (Math.abs(rs[i].temperatureC - rs[i - 1].temperatureC) < 0.01) {
        streak++;
        if (streak >= 6) {
          const sensorId = `TEMP-${rs[i].floor.replace(/\s/g, '')}-${rs[i].zone.replace(/\s/g, '')}`;
          const existing = errors.some((e) => e.sensorId === sensorId && e.date === rs[i].date && e.errorType === 'stuck');
          if (!existing) {
            errors.push({
              id: `${rs[i].id}-stuck`,
              sensorId, floor: rs[i].floor, zone: rs[i].zone, date: rs[i].date, hour: rs[i].hour,
              reading: rs[i].temperatureC, expectedRange: { min: 18, max: 26 },
              errorType: 'stuck',
              reason: `Sensor stuck at ${rs[i].temperatureC.toFixed(1)}°C for ${streak} consecutive readings — possible sensor malfunction`,
              severity: 'medium', detectedAt: `${rs[i].date} ${String(rs[i].hour).padStart(2, '0')}:00`,
            });
          }
        }
      } else {
        streak = 1;
      }
    }
  }

  // Detect sudden changes (>8°C jump hour-over-hour)
  for (const [key, rs] of bySensor) {
    rs.sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour));
    for (let i = 1; i < rs.length; i++) {
      const delta = Math.abs(rs[i].temperatureC - rs[i - 1].temperatureC);
      if (delta > 8) {
        const sensorId = `TEMP-${rs[i].floor.replace(/\s/g, '')}-${rs[i].zone.replace(/\s/g, '')}`;
        const existing = errors.some((e) => e.sensorId === sensorId && e.date === rs[i].date && e.hour === rs[i].hour && e.errorType === 'sudden_change');
        if (!existing) {
          errors.push({
            id: `${rs[i].id}-sudden`,
            sensorId, floor: rs[i].floor, zone: rs[i].zone, date: rs[i].date, hour: rs[i].hour,
            reading: rs[i].temperatureC, expectedRange: { min: rs[i - 1].temperatureC - 3, max: rs[i - 1].temperatureC + 3 },
            errorType: 'sudden_change',
            reason: `Temperature jumped ${delta.toFixed(1)}°C in one hour (from ${rs[i - 1].temperatureC.toFixed(1)}°C) — abnormal rate of change`,
            severity: 'medium', detectedAt: `${rs[i].date} ${String(rs[i].hour).padStart(2, '0')}:00`,
          });
        }
      }
    }
  }

  return errors.sort((a, b) => {
    const sevOrder = { high: 0, medium: 1, low: 2 };
    return sevOrder[a.severity] - sevOrder[b.severity];
  });
}

// ---------- Occupancy-Based AC Wastage ----------

export function analyzeOccupancyWastage(readings: HvacReading[]): {
  records: OccupancyWastage[];
  roomSummaries: OccupancyRoomSummary[];
  totalWastedKwh: number;
} {
  const clean = getCleanReadings(readings);
  const WORK_START = 8;
  const WORK_END = 18;

  const records: OccupancyWastage[] = clean.map((r) => {
    const isWeekend = new Date(r.date).getDay() === 0 || new Date(r.date).getDay() === 6;
    const isOffHours = r.hour < WORK_START || r.hour >= WORK_END;
    const occ = Number.isNaN(r.occupancy) ? 0 : r.occupancy;

    let issue: OccupancyWastage['issue'] = 'none';
    let wastedKwh = 0;
    const kwhPerPerson = occ > 0 ? r.electricityKwh / occ : r.electricityKwh;

    if (occ === 0 && r.electricityKwh > 10) {
      issue = 'unoccupied';
      wastedKwh = r.electricityKwh * 0.7;
    } else if (occ > 0 && occ <= 5 && r.electricityKwh > 50) {
      issue = 'low_occupancy';
      wastedKwh = r.electricityKwh * 0.35;
    } else if (isOffHours && !isWeekend && r.electricityKwh > 30) {
      issue = 'off_hours';
      wastedKwh = r.electricityKwh * 0.4;
    }

    return {
      floor: r.floor, date: r.date, hour: r.hour,
      occupancy: occ, kwh: r.electricityKwh, kwhPerPerson,
      issue, wastedKwh, isWeekend,
    };
  }).filter((r) => r.issue !== 'none');

  const roomSummaries: OccupancyRoomSummary[] = FLOORS.map((floor) => {
    const fr = records.filter((r) => r.floor === floor);
    const totalWastedKwh = fr.reduce((a, b) => a + b.wastedKwh, 0);
    const unoccupiedHours = fr.filter((r) => r.issue === 'unoccupied').length;
    const lowOccupancyHours = fr.filter((r) => r.issue === 'low_occupancy').length;
    const offHoursKwh = fr.filter((r) => r.issue === 'off_hours').reduce((a, b) => a + b.kwh, 0);
    const avgKwhPerPerson = fr.length > 0 ? fr.reduce((a, b) => a + b.kwhPerPerson, 0) / fr.length : 0;
    const issueCounts = { unoccupied: 0, low_occupancy: 0, off_hours: 0 };
    for (const r of fr) issueCounts[r.issue]++;
    const worstIssue = Object.entries(issueCounts).sort((a, b) => b[1] - a[1])[0][0];
    return {
      floor, totalWastedKwh, unoccupiedHours, lowOccupancyHours, offHoursKwh,
      avgKwhPerPerson,
      worstIssue: worstIssue.replace('_', ' '),
    };
  }).sort((a, b) => b.totalWastedKwh - a.totalWastedKwh);

  const totalWastedKwh = records.reduce((a, b) => a + b.wastedKwh, 0);
  return { records, roomSummaries, totalWastedKwh };
}

// ---------- Intelligent Recommendations ----------

export function generateRecommendations(readings: HvacReading[]): Recommendation[] {
  const recs: Recommendation[] = [];
  const wastage = analyzeWastage(readings);
  const sensorErrors = detectSensorErrors(readings);
  const occupancy = analyzeOccupancyWastage(readings);
  const anomalies = detectAnomalies(readings);

  // Wastage-based recommendations (top 3 rooms by wasted energy)
  for (const room of wastage.roomSummaries.slice(0, 3)) {
    if (room.wastedKwh > 0) {
      recs.push({
        id: `wastage-${room.floor}`,
        category: 'wastage',
        title: 'Excessive AC consumption detected',
        affectedRoom: room.floor,
        severity: room.wastedPct > 20 ? 'high' : 'medium',
        issue: `${room.floor} is consuming ${room.wastedKwh.toFixed(0)} kWh above the expected baseline (${room.wastedPct.toFixed(1)}% overage).`,
        supportingData: `Total: ${room.totalKwh.toFixed(0)} kWh · Expected: ${room.expectedKwh.toFixed(0)} kWh · Peak hour: ${String(room.peakHour).padStart(2, '0')}:00`,
        suggestedAction: 'Inspect HVAC scheduling and setpoints for this room. Verify thermostat configuration and check for simultaneous heating/cooling.',
        estimatedSavingKwh: room.wastedKwh,
      });
    }
  }

  // Occupancy-based recommendations
  for (const room of occupancy.roomSummaries.slice(0, 3)) {
    if (room.totalWastedKwh > 0) {
      recs.push({
        id: `occupancy-${room.floor}`,
        category: 'occupancy',
        title: `AC running during ${room.worstIssue} periods`,
        affectedRoom: room.floor,
        severity: room.totalWastedKwh > 500 ? 'high' : 'medium',
        issue: `${room.floor}: ${room.unoccupiedHours} unoccupied hours, ${room.lowOccupancyHours} low-occupancy hours with AC active.`,
        supportingData: `Estimated wasted energy: ${room.totalWastedKwh.toFixed(0)} kWh · Avg kWh/person: ${room.avgKwhPerPerson.toFixed(1)}`,
        suggestedAction: 'Install occupancy-based controls or schedule setbacks. Reduce cooling during unoccupied and low-occupancy periods.',
        estimatedSavingKwh: room.totalWastedKwh,
      });
    }
  }

  // Sensor error recommendations
  const sensorByFloor = new Map<string, SensorError[]>();
  for (const e of sensorErrors) {
    if (!sensorByFloor.has(e.floor)) sensorByFloor.set(e.floor, []);
    sensorByFloor.get(e.floor)!.push(e);
  }
  for (const [floor, errs] of sensorByFloor) {
    const high = errs.filter((e) => e.severity === 'high');
    if (high.length > 0 || errs.length > 5) {
      recs.push({
        id: `sensor-${floor}`,
        category: 'sensor',
        title: 'Abnormal temperature sensor readings',
        affectedRoom: floor,
        severity: high.length > 0 ? 'high' : 'medium',
        issue: `${errs.length} sensor anomalies detected (${high.length} high severity). Types: ${[...new Set(errs.map((e) => e.errorType.replace('_', ' ')))].join(', ')}.`,
        supportingData: `Affected sensors: ${[...new Set(errs.map((e) => e.sensorId))].slice(0, 3).join(', ')}`,
        suggestedAction: 'Calibrate or replace flagged sensors. Verify wiring and data transmission. Cross-check against adjacent room sensors.',
      });
    }
  }

  // Anomaly spike recommendations
  const spikeAnomalies = anomalies.filter((a) => a.type === 'spike' && a.severity === 'high');
  if (spikeAnomalies.length > 0) {
    const topFloor = [...spikeAnomalies].sort((a, b) => b.deviationPct - a.deviationPct)[0];
    recs.push({
      id: 'anomaly-spike',
      category: 'scheduling',
      title: 'Investigate energy consumption spikes',
      affectedRoom: topFloor.floor,
      severity: 'high',
      issue: `${spikeAnomalies.length} high-severity consumption spikes detected. Largest: ${topFloor.deviationPct.toFixed(0)}% above expected in ${topFloor.floor}.`,
      supportingData: `Spike on ${topFloor.date} at ${String(topFloor.hour).padStart(2, '0')}:00 — ${topFloor.electricityKwh.toFixed(1)} kWh vs expected ${topFloor.expectedKwh.toFixed(1)} kWh`,
      suggestedAction: 'Review equipment startup sequences and load-shedding. Stagger HVAC startups to avoid simultaneous demand peaks.',
    });
  }

  // Scheduling recommendation (off-hours operation)
  const offHoursRooms = occupancy.roomSummaries.filter((r) => r.offHoursKwh > 200);
  if (offHoursRooms.length > 0) {
    recs.push({
      id: 'scheduling-offhours',
      category: 'scheduling',
      title: 'Reduce unnecessary AC operating hours',
      affectedRoom: offHoursRooms.map((r) => r.floor).join(', '),
      severity: 'medium',
      issue: `${offHoursRooms.length} rooms show significant AC usage outside working hours (08:00–18:00).`,
      supportingData: `Combined off-hours energy: ${offHoursRooms.reduce((a, b) => a + b.offHoursKwh, 0).toFixed(0)} kWh`,
      suggestedAction: 'Program HVAC to power down outside business hours. Enable weekend setback mode and timer-based startup 30 min before occupancy.',
    });
  }

  // Data quality recommendation
  const missingCount = readings.filter((r) => r.hasMissingValue).length;
  if (missingCount > readings.length * 0.02) {
    recs.push({
      id: 'data-quality',
      category: 'data_quality',
      title: 'Address missing sensor records',
      affectedRoom: 'Multiple rooms',
      severity: 'medium',
      issue: `${missingCount} records have missing values, affecting analysis accuracy.`,
      supportingData: `Missing rate: ${((missingCount / readings.length) * 100).toFixed(1)}% of ${readings.length} total records`,
      suggestedAction: 'Check sensor connectivity and data pipeline. Apply imputation for short gaps and investigate sensor failures for persistent missing data.',
    });
  }

  return recs.sort((a, b) => {
    const sevOrder = { high: 0, medium: 1, low: 2 };
    return sevOrder[a.severity] - sevOrder[b.severity];
  });
}

export function evaluateForecast(readings: HvacReading[]): ForecastEvaluation {
  const daily = getDailyTotals(readings);
  if (daily.length < 10) {
    return {
      mae: 0, rmse: 0, r2: 0, mape: 0, accuracy: 0,
      actual: [], predicted: [], evaluationPeriod: 'Insufficient data (need 10+ days)', dataPoints: 0,
    };
  }

  const values = daily.map((d) => d.kwh);
  const n = values.length;
  const trainEnd = Math.floor(n * 0.8);

  const alpha = 0.3;
  const level: number[] = new Array(n).fill(0);
  level[0] = values[0];
  const fitted: number[] = new Array(n).fill(0);
  fitted[0] = values[0];

  for (let i = 1; i < n; i++) {
    fitted[i] = level[i - 1];
    level[i] = alpha * values[i] + (1 - alpha) * level[i - 1];
  }

  const actual: { date: string; value: number }[] = [];
  const predicted: { date: string; value: number }[] = [];
  const errors: number[] = [];

  for (let i = trainEnd; i < n; i++) {
    actual.push({ date: daily[i].date, value: values[i] });
    predicted.push({ date: daily[i].date, value: fitted[i] });
    errors.push(values[i] - fitted[i]);
  }

  const testDataPoints = actual.length;
  let mae = 0;
  let mse = 0;
  let mapeSum = 0;
  let mapeCount = 0;

  for (let i = 0; i < testDataPoints; i++) {
    const diff = errors[i];
    mae += Math.abs(diff);
    mse += diff * diff;
    if (actual[i].value !== 0) {
      mapeSum += Math.abs(diff / actual[i].value) * 100;
      mapeCount++;
    }
  }

  mae /= testDataPoints;
  const rmse = Math.sqrt(mse / testDataPoints);
  const mape = mapeCount > 0 ? mapeSum / mapeCount : 0;
  const accuracy = 100 - mape;

  const testMean = actual.reduce((a, b) => a + b.value, 0) / testDataPoints;
  const ssRes = errors.reduce((a, b) => a + b * b, 0);
  const ssTot = actual.reduce((a, b) => a + (b.value - testMean) ** 2, 0);
  const r2 = ssTot !== 0 ? 1 - ssRes / ssTot : 0;

  return {
    mae,
    rmse,
    r2: Math.max(0, r2),
    mape,
    accuracy,
    actual,
    predicted,
    evaluationPeriod: `${daily[trainEnd].date} to ${daily[n - 1].date}`,
    dataPoints: testDataPoints,
  };
}
