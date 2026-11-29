import type { HvacReading, DetectionSettings } from '@/types';
import { getCleanReadings, detectAnomalies, analyzeDataQuality, analyzeWastage, analyzeOccupancyWastage, detectSensorErrors } from '@/lib/analytics';

export interface PerformanceFactor {
  name: string;
  score: number;
  weight: number;
  contribution: number;
  description: string;
  improvement: string;
}

export interface PerformanceScore {
  overall: number;
  category: string;
  factors: PerformanceFactor[];
  formula: string;
}

export function computePerformanceScore(readings: HvacReading[], settings: DetectionSettings): PerformanceScore {
  const clean = getCleanReadings(readings);
  const quality = analyzeDataQuality(readings);
  const anomalies = detectAnomalies(readings);
  const wastage = analyzeWastage(readings);
  const occupancy = analyzeOccupancyWastage(readings);
  const sensorErrors = detectSensorErrors(readings);
  const days = new Set(clean.map((r) => r.date)).size || 1;

  // Factor 1: Energy efficiency (wastage relative to total)
  const totalKwh = clean.reduce((a, b) => a + b.electricityKwh, 0);
  const wastageRatio = totalKwh > 0 ? wastage.totalWastedKwh / totalKwh : 0;
  const energyScore = Math.max(0, 100 - wastageRatio * 200);
  const f1: PerformanceFactor = {
    name: 'Energy Efficiency',
    score: energyScore,
    weight: 0.3,
    contribution: energyScore * 0.3,
    description: `Wastage is ${wastageRatio.toFixed(1)}% of total consumption (${wastage.totalWastedKwh.toFixed(0)} kWh of ${totalKwh.toFixed(0)} kWh)`,
    improvement: 'Reduce consumption in high-waste rooms and optimize peak-hour scheduling.',
  };

  // Factor 2: Anomaly rate
  const anomalyRate = anomalies.length / days;
  const anomalyScore = Math.max(0, 100 - anomalyRate * 10);
  const f2: PerformanceFactor = {
    name: 'Anomaly Rate',
    score: anomalyScore,
    weight: 0.2,
    contribution: anomalyScore * 0.2,
    description: `${anomalies.length} anomalies over ${days} days (${anomalyRate.toFixed(1)} per day)`,
    improvement: 'Investigate consumption spikes and schedule preventative maintenance.',
  };

  // Factor 3: Occupancy efficiency
  const occWastageRatio = totalKwh > 0 ? occupancy.totalWastedKwh / totalKwh : 0;
  const occScore = Math.max(0, 100 - occWastageRatio * 150);
  const f3: PerformanceFactor = {
    name: 'Occupancy Efficiency',
    score: occScore,
    weight: 0.2,
    contribution: occScore * 0.2,
    description: `${occupancy.totalWastedKwh.toFixed(0)} kWh wasted from unnecessary AC (${(occWastageRatio * 100).toFixed(1)}% of total)`,
    improvement: 'Install occupancy-based controls and reduce off-hours operation.',
  };

  // Factor 4: Sensor reliability
  const sensorErrorRate = sensorErrors.length / Math.max(1, readings.length);
  const sensorScore = Math.max(0, 100 - sensorErrorRate * 1000);
  const f4: PerformanceFactor = {
    name: 'Sensor Reliability',
    score: sensorScore,
    weight: 0.15,
    contribution: sensorScore * 0.15,
    description: `${sensorErrors.length} sensor errors detected across ${readings.length} readings`,
    improvement: 'Calibrate or replace faulty sensors and verify data transmission.',
  };

  // Factor 5: Data quality
  const f5: PerformanceFactor = {
    name: 'Data Quality',
    score: quality.overallScore,
    weight: 0.15,
    contribution: quality.overallScore * 0.15,
    description: `Overall quality score: ${quality.overallScore.toFixed(1)}% (${quality.missingValueCount} missing, ${quality.duplicateCount} duplicates)`,
    improvement: 'Address missing values, remove duplicates, and validate sensor data at source.',
  };

  const factors = [f1, f2, f3, f4, f5];
  const overall = factors.reduce((a, b) => a + b.contribution, 0);
  const category = overall >= 85 ? 'Excellent' : overall >= 70 ? 'Good' : overall >= 55 ? 'Fair' : 'Poor';

  return {
    overall,
    category,
    factors,
    formula: 'Score = (Energy Efficiency × 0.30) + (Anomaly Rate × 0.20) + (Occupancy Efficiency × 0.20) + (Sensor Reliability × 0.15) + (Data Quality × 0.15)',
  };
}

// ---- Correlation Analysis ----

export function pearsonCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 2) return 0;
  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  let num = 0, denX = 0, denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den === 0 ? 0 : num / den;
}

export interface CorrelationResult {
  varA: string;
  varB: string;
  correlation: number;
  strength: string;
  direction: string;
  explanation: string;
}

export function computeCorrelations(readings: HvacReading[]): CorrelationResult[] {
  const clean = getCleanReadings(readings);
  const elec = clean.map((r) => r.electricityKwh);
  const temp = clean.map((r) => r.temperatureC);
  const occ = clean.map((r) => r.occupancy);
  const hour = clean.map((r) => r.hour);
  const outdoor = clean.map((r) => r.outdoorTempC);
  const humidity = clean.map((r) => r.humidityPct);

  const pairs: { a: number[]; b: number[]; varA: string; varB: string }[] = [
    { a: temp, b: elec, varA: 'Temperature', varB: 'Energy' },
    { a: occ, b: elec, varA: 'Occupancy', varB: 'Energy' },
    { a: hour, b: elec, varA: 'Hour of Day', varB: 'Energy' },
    { a: outdoor, b: elec, varA: 'Outdoor Temp', varB: 'Energy' },
    { a: humidity, b: elec, varA: 'Humidity', varB: 'Energy' },
    { a: occ, b: temp, varA: 'Occupancy', varB: 'Temperature' },
    { a: outdoor, b: temp, varA: 'Outdoor Temp', varB: 'Temperature' },
    { a: hour, b: occ, varA: 'Hour of Day', varB: 'Occupancy' },
    { a: humidity, b: temp, varA: 'Humidity', varB: 'Temperature' },
    { a: outdoor, b: humidity, varA: 'Outdoor Temp', varB: 'Humidity' },
  ];

  return pairs.map(({ a, b, varA, varB }) => {
    const corr = pearsonCorrelation(a, b);
    const abs = Math.abs(corr);
    const strength = abs > 0.7 ? 'Strong' : abs > 0.4 ? 'Moderate' : abs > 0.2 ? 'Weak' : 'Negligible';
    const direction = corr > 0 ? 'positive' : 'negative';
    let explanation = '';
    if (varB === 'Energy') {
      if (corr > 0.5) explanation = `Higher ${varA.toLowerCase()} is associated with higher energy consumption. This makes physical sense — ${varA.toLowerCase() === 'occupancy' ? 'more people means more cooling demand' : varA.toLowerCase() === 'temperature' ? 'warmer rooms trigger more AC' : 'this variable tracks energy use'}.`;
      else if (corr < -0.3) explanation = `Higher ${varA.toLowerCase()} is associated with lower energy consumption.`;
      else explanation = `No strong relationship between ${varA.toLowerCase()} and energy consumption.`;
    } else {
      explanation = `${strength} ${direction} correlation (${corr.toFixed(2)}) between ${varA} and ${varB}.`;
    }
    return { varA, varB, correlation: corr, strength, direction, explanation };
  }).sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
}
