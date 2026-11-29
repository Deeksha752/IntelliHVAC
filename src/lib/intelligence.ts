import type { HvacReading, DetectionSettings } from '@/types';
import type {
  ModuleCapability, HvacDoctorResult, FaultFinding,
  ComfortIQResult, ComfortReading,
  EnergyLeakResult, EnergyPredictionPoint,
  VentilationIQResult, CrossModuleInsight,
} from '@/types';
import {
  getCleanReadings, detectAnomalies, detectSensorErrors, getDailyTotals,
} from '@/lib/analytics';
import { FLOORS } from '@/data/generator';
import { forecastCo2 } from '@/lib/mlModels';

// ---- Dataset capability assessment ----

export function assessCapabilities(readings: HvacReading[], settings: DetectionSettings): ModuleCapability[] {
  const clean = getCleanReadings(readings);
  const hasTemp = clean.some((r) => !Number.isNaN(r.temperatureC));
  const hasHumidity = clean.some((r) => !Number.isNaN(r.humidityPct));
  const hasOccupancy = clean.some((r) => !Number.isNaN(r.occupancy) && r.occupancy > 0);
  const hasEnergy = clean.length > 0;
  const hasCO2 = clean.some((r) => Number.isFinite(r.co2Ppm));
  const sufficientData = clean.length >= 50;

  const caps: ModuleCapability[] = [
    {
      id: 'hvac-doctor',
      name: 'HVAC Monitor',
      status: hasEnergy && sufficientData ? 'ready' : 'insufficient_data',
      statusLabel: hasEnergy && sufficientData ? 'Ready' : 'Insufficient data',
      available: hasEnergy && sufficientData,
      missingFeatures: [],
      note: hasEnergy ? undefined : 'Energy data required',
    },
    {
      id: 'comfortiq',
      name: 'ComfortIQ',
      status: hasTemp && hasHumidity ? (sufficientData ? 'ready' : 'insufficient_data') : 'missing_features',
      statusLabel: hasTemp && hasHumidity ? (sufficientData ? 'Ready' : 'Insufficient data') : 'Missing features',
      available: hasTemp && hasHumidity && sufficientData,
      missingFeatures: [
        ...(!hasTemp ? ['temperature'] : []),
        ...(!hasHumidity ? ['humidity'] : []),
      ],
      note: hasTemp && hasHumidity ? undefined : 'Requires temperature and humidity columns',
    },
    {
      id: 'energyleak',
      name: 'EnergyLeak',
      status: hasEnergy && sufficientData ? 'ready' : 'insufficient_data',
      statusLabel: hasEnergy && sufficientData ? 'Ready' : 'Insufficient data',
      available: hasEnergy && sufficientData,
      missingFeatures: [],
      note: hasEnergy ? undefined : 'Energy data required',
    },
    {
      id: 'ventilationiq',
      name: 'VentilationIQ',
      status: hasCO2 ? (sufficientData ? 'ready' : 'insufficient_data') : 'missing_features',
      statusLabel: hasCO2 ? (sufficientData ? 'Ready' : 'Insufficient data') : 'CO₂ unavailable',
      available: hasCO2 && sufficientData,
      missingFeatures: hasCO2 ? [] : ['co2'],
      note: hasCO2
        ? undefined
        : 'No CO₂ column in the current dataset. VentilationIQ requires a co2 / co₂ / carbon_dioxide column to operate. Occupancy-based ventilation is estimated as a secondary signal.',
    },
  ];

  void settings;
  return caps;
}

// ---- MODULE 1: HVAC Monitor ----
// Reuses existing anomaly detection + sensor error detection.
// An anomaly is flagged as an abnormal operating pattern, NOT a confirmed mechanical fault.

export function runHvacDoctor(readings: HvacReading[], settings: DetectionSettings): HvacDoctorResult {
  const anomalies = detectAnomalies(readings);
  const sensorErrors = detectSensorErrors(readings);
  const findings: FaultFinding[] = [];

  for (const a of anomalies) {
    const zScore = Math.abs(a.deviationPct) / 100;
    const score = Math.min(100, 50 + zScore * 25);
    findings.push({
      id: `fault-anom-${a.id}`,
      floor: a.floor,
      zone: a.zone || '—',
      date: a.date,
      hour: a.hour,
      category: a.type === 'spike' ? 'consumption_anomaly' : 'consumption_anomaly',
      condition: 'abnormal',
      anomalyScore: score,
      possibleIssue: a.type === 'spike'
        ? 'Abnormal consumption spike detected — possible HVAC issue requiring inspection. Not a confirmed mechanical fault.'
        : 'Abnormally low consumption detected — possible sensor issue or HVAC shutdown requiring inspection.',
      severity: a.severity,
      contributingSensors: ['electricityKwh', `Z-score: ${(Math.abs(a.electricityKwh - a.expectedKwh) / Math.max(1, a.expectedKwh)).toFixed(2)}`],
      suggestedAction: a.severity === 'high'
        ? `Inspect HVAC equipment in ${a.floor} around ${String(a.hour).padStart(2, '0')}:00. Verify thermostat, filter, and fan operation.`
        : `Monitor ${a.floor}. If pattern repeats, schedule maintenance.`,
    });
  }

  // Add sensor-error-derived findings (temperature)
  for (const e of sensorErrors.slice(0, 30)) {
    const score = e.severity === 'high' ? 85 : e.severity === 'medium' ? 60 : 35;
    findings.push({
      id: `fault-sensor-${e.id}`,
      floor: e.floor,
      zone: e.zone,
      date: e.date,
      hour: e.hour,
      category: e.errorType === 'missing' || e.errorType === 'unrealistic' ? 'sensor_error' :
        e.errorType === 'sudden_change' ? 'rapid_change' : 'temperature_anomaly',
      condition: 'abnormal',
      anomalyScore: score,
      possibleIssue: `${e.errorType.replace('_', ' ')}: ${e.reason}`,
      severity: e.severity,
      contributingSensors: [e.sensorId],
      suggestedAction: e.errorType === 'stuck'
        ? 'Replace or recalibrate the stuck sensor. Verify data acquisition.'
        : e.errorType === 'missing'
        ? 'Check sensor connectivity and wiring. Investigate sensor offline conditions.'
        : 'Cross-check against adjacent sensors and schedule calibration.',
    });
  }

  // Sustained high consumption detection (per floor, sustained over multiple days)
  const clean = getCleanReadings(readings);
  const floorDaily = new Map<string, Map<string, number>>();
  for (const r of clean) {
    if (!floorDaily.has(r.floor)) floorDaily.set(r.floor, new Map());
    const m = floorDaily.get(r.floor)!;
    m.set(r.date, (m.get(r.date) || 0) + r.electricityKwh);
  }
  for (const [floor, daily] of floorDaily) {
    const vals = Array.from(daily.values()).sort((a, b) => a - b);
    if (vals.length < 5) continue;
    const q1 = vals[Math.floor(vals.length * 0.25)];
    const q3 = vals[Math.floor(vals.length * 0.75)];
    const threshold = q3 + (q3 - q1) * 1.5;
    const highDays = Array.from(daily.entries()).filter(([, v]) => v > threshold);
    if (highDays.length >= 3) {
      findings.push({
        id: `fault-sustained-${floor}`,
        floor,
        zone: '—',
        date: highDays[0][0],
        hour: 0,
        category: 'sustained_high',
        condition: 'abnormal',
        anomalyScore: 70,
        possibleIssue: `Sustained high consumption in ${floor} across ${highDays.length} days — possible HVAC performance degradation requiring inspection.`,
        severity: 'medium',
        contributingSensors: ['daily_total'],
        suggestedAction: `Inspect ${floor} HVAC scheduling, setpoints, and filter condition. Sustained over-consumption suggests efficiency loss.`,
      });
    }
  }

  findings.sort((a, b) => {
    const sev = { high: 0, medium: 1, low: 2 };
    if (sev[a.severity] !== sev[b.severity]) return sev[a.severity] - sev[b.severity];
    return b.anomalyScore - a.anomalyScore;
  });

  const highSeverityCount = findings.filter((f) => f.severity === 'high').length;
  const anomalyScoreAvg = findings.length > 0 ? findings.reduce((a, b) => a + b.anomalyScore, 0) / findings.length : 0;
  const equipmentCondition = highSeverityCount > 5 ? 'critical' : findings.length > 0 ? 'attention_required' : 'normal';

  const byFloorMap = new Map<string, { count: number; scoreSum: number }>();
  for (const f of findings) {
    const cur = byFloorMap.get(f.floor) || { count: 0, scoreSum: 0 };
    cur.count++; cur.scoreSum += f.anomalyScore;
    byFloorMap.set(f.floor, cur);
  }
  const byFloor = Array.from(byFloorMap.entries()).map(([floor, v]) => ({
    floor, count: v.count, avgScore: v.scoreSum / v.count,
  })).sort((a, b) => b.count - a.count);

  void settings;
  return { equipmentCondition, findings: findings.slice(0, 60), anomalyScoreAvg, highSeverityCount, byFloor };
}

// ---- MODULE 2: ComfortIQ ----
// Rule-based thermal comfort using temperature + humidity.
// Uses a simplified heat-index approach and ASHRAE-style comfort band (20-26°C, 30-65% RH).
// Clearly labeled as rule-based, not a validated PMV/PPD model.

export function runComfortIQ(readings: HvacReading[], settings: DetectionSettings): ComfortIQResult {
  const clean = getCleanReadings(readings);
  const valid = clean.filter((r) => !Number.isNaN(r.temperatureC) && !Number.isNaN(r.humidityPct));

  if (valid.length === 0) {
    return {
      status: 'missing_features',
      available: false,
      classificationCounts: {},
      avgComfortScore: null,
      worstRooms: [],
      sampleReadings: [],
      note: 'ComfortIQ requires temperature and humidity columns. Neither was detected in the current dataset.',
    };
  }

  const COMFORT_TEMP_MIN = settings.tempMin > 0 ? Math.max(18, settings.tempMin) : 20;
  const COMFORT_TEMP_MAX = Math.min(28, settings.tempMax);
  const COMFORT_HUM_MIN = 30;
  const COMFORT_HUM_MAX = 65;

  // Simplified heat index (Fahrenheit formula converted)
  const heatIndex = (tempC: number, rh: number): number => {
    const f = tempC * 9 / 5 + 32;
    const hiF = 0.5 * (f + 61 + (f - 68) * 1.2 + rh * 0.094);
    return (hiF - 32) * 5 / 9;
  };

  const classify = (tempC: number, rh: number): Omit<ComfortReading, 'floor' | 'date' | 'hour' | 'temperatureC' | 'humidityPct' | 'occupancy'> => {
    const hi = heatIndex(tempC, rh);
    const inTempBand = tempC >= COMFORT_TEMP_MIN && tempC <= COMFORT_TEMP_MAX;
    const inHumBand = rh >= COMFORT_HUM_MIN && rh <= COMFORT_HUM_MAX;

    // Comfort score: 100 at ideal (23°C, 45% RH), decreasing outward
    const tempPenalty = Math.abs(tempC - 23) * 8;
    const humPenalty = Math.abs(rh - 45) * 0.6;
    const hiPenalty = Math.max(0, Math.abs(hi - 23) - 1) * 6;
    const score = Math.max(0, Math.min(100, 100 - tempPenalty - humPenalty - hiPenalty));

    let classification: ComfortReading['classification'] = 'comfortable';
    let warning: string | null = null;
    let recommendedAdjustment: string | null = null;
    let explanation = '';

    if (tempC > COMFORT_TEMP_MAX) {
      classification = 'too_warm';
      warning = `Temperature ${tempC.toFixed(1)}°C exceeds the comfort band (max ${COMFORT_TEMP_MAX}°C)`;
      recommendedAdjustment = `Reduce cooling setpoint by ${(tempC - COMFORT_TEMP_MAX).toFixed(1)}°C`;
      explanation = `High temperature is the dominant discomfort factor. Heat index feels like ${hi.toFixed(1)}°C.`;
    } else if (tempC < COMFORT_TEMP_MIN) {
      classification = 'too_cold';
      warning = `Temperature ${tempC.toFixed(1)}°C is below the comfort band (min ${COMFORT_TEMP_MIN}°C)`;
      recommendedAdjustment = `Raise heating setpoint by ${(COMFORT_TEMP_MIN - tempC).toFixed(1)}°C`;
      explanation = `Low temperature is the dominant discomfort factor.`;
    } else if (rh > COMFORT_HUM_MAX || rh < COMFORT_HUM_MIN) {
      classification = 'potential_discomfort';
      warning = rh > COMFORT_HUM_MAX
        ? `Humidity ${rh.toFixed(0)}% is above the comfort band (max ${COMFORT_HUM_MAX}%)`
        : `Humidity ${rh.toFixed(0)}% is below the comfort band (min ${COMFORT_HUM_MIN}%)`;
      recommendedAdjustment = rh > COMFORT_HUM_MAX ? 'Increase ventilation or dehumidification' : 'Consider humidification';
      explanation = `Temperature is within range but humidity is outside the comfort band.`;
    } else {
      explanation = `Temperature ${tempC.toFixed(1)}°C and humidity ${rh.toFixed(0)}% are within the comfort band. Heat index ${hi.toFixed(1)}°C.`;
    }

    return { classification, comfortScore: Math.round(score), warning, recommendedAdjustment, explanation };
  };

  const classified: ComfortReading[] = valid.map((r) => ({
    floor: r.floor,
    date: r.date,
    hour: r.hour,
    temperatureC: r.temperatureC,
    humidityPct: r.humidityPct,
    occupancy: r.occupancy,
    ...classify(r.temperatureC, r.humidityPct),
  }));

  const classificationCounts: Record<string, number> = {};
  for (const c of classified) {
    classificationCounts[c.classification] = (classificationCounts[c.classification] || 0) + 1;
  }

  const scored = classified.filter((c) => c.comfortScore !== null);
  const avgComfortScore = scored.length > 0 ? scored.reduce((a, b) => a + (b.comfortScore || 0), 0) / scored.length : null;

  const floorStats = new Map<string, { scores: number[]; issues: Record<string, number> }>();
  for (const c of classified) {
    const cur = floorStats.get(c.floor) || { scores: [], issues: {} };
    if (c.comfortScore !== null) cur.scores.push(c.comfortScore);
    cur.issues[c.classification] = (cur.issues[c.classification] || 0) + 1;
    floorStats.set(c.floor, cur);
  }
  const worstRooms = Array.from(floorStats.entries()).map(([floor, v]) => {
    const avgScore = v.scores.length > 0 ? v.scores.reduce((a, b) => a + b, 0) / v.scores.length : null;
    const dominantIssue = Object.entries(v.issues).sort((a, b) => b[1] - a[1])[0]?.[0] || 'none';
    return { floor, avgScore, dominantIssue: dominantIssue.replace('_', ' ') };
  }).sort((a, b) => (a.avgScore ?? 100) - (b.avgScore ?? 100)).slice(0, 5);

  // Sample: most recent readings per floor
  const recent = classified.slice(-Math.min(40, classified.length));

  return {
    status: 'prediction_available',
    available: true,
    classificationCounts,
    avgComfortScore,
    worstRooms,
    sampleReadings: recent,
    note: 'Rule-based comfort assessment using temperature, humidity, and a simplified heat index. This is not a validated PMV/PPD model; a full Fanger PMV calculation requires clothing insulation, metabolic rate, air velocity, and mean radiant temperature.',
  };
}

// ---- MODULE 3: EnergyLeak ----
// Reuses existing daily totals + forecast. Predicts consumption, compares actual vs predicted,
// computes MAE/RMSE/R², flags over-consumption, estimates savings from excess.

export function runEnergyLeak(readings: HvacReading[], settings: DetectionSettings): EnergyLeakResult {
  const daily = getDailyTotals(readings);
  const clean = getCleanReadings(readings);

  if (daily.length < 10 || clean.length < 50) {
    return {
      status: 'insufficient_data',
      available: false,
      predictions: [],
      metrics: { mae: 0, rmse: 0, r2: 0, mape: 0, accuracy: 0 },
      baselineAvg: 0,
      totalOverconsumption: 0,
      estimatedSavingsKwh: 0,
      wastageRooms: [],
      recommendations: [],
      note: 'EnergyLeak requires at least 10 days of data to train and evaluate a prediction model.',
    };
  }

  // Linear regression baseline (trend + day-of-week seasonality)
  const values = daily.map((d) => d.kwh);
  const n = values.length;
  const trainEnd = Math.floor(n * 0.8);

  // Feature: [1, index, isWeekend]
  const features = daily.map((d, i) => {
    const dow = new Date(d.date).getDay();
    return [1, i, dow === 0 || dow === 6 ? 1 : 0];
  });

  // Ordinary least squares for multivariate linear regression (3 features)
  const trainX = features.slice(0, trainEnd);
  const trainY = values.slice(0, trainEnd);
  const beta = olsRegression(trainX, trainY);

  const predictions: EnergyPredictionPoint[] = [];
  const testActual: number[] = [];
  const testPred: number[] = [];
  for (let i = 0; i < n; i++) {
    const pred = features[i].reduce((sum, f, k) => sum + f * beta[k], 0);
    if (i >= trainEnd) {
      testActual.push(values[i]);
      testPred.push(Math.max(0, pred));
    }
    predictions.push({
      date: daily[i].date,
      actualKwh: values[i],
      predictedKwh: Math.max(0, pred),
      difference: values[i] - pred,
      isAbnormal: i >= trainEnd && values[i] > pred * (1 + settings.highEnergyThresholdPct / 100),
    });
  }

  // Metrics on test set
  let mae = 0, mse = 0, mapeSum = 0, mapeCount = 0;
  for (let i = 0; i < testActual.length; i++) {
    const diff = testActual[i] - testPred[i];
    mae += Math.abs(diff);
    mse += diff * diff;
    if (testActual[i] !== 0) { mapeSum += Math.abs(diff / testActual[i]) * 100; mapeCount++; }
  }
  mae /= Math.max(1, testActual.length);
  const rmse = Math.sqrt(mse / Math.max(1, testActual.length));
  const mape = mapeCount > 0 ? mapeSum / mapeCount : 0;
  const accuracy = Math.max(0, 100 - mape);
  const testMean = testActual.reduce((a, b) => a + b, 0) / Math.max(1, testActual.length);
  const ssRes = testActual.reduce((acc, a, i) => acc + (a - testPred[i]) ** 2, 0);
  const ssTot = testActual.reduce((acc, a) => acc + (a - testMean) ** 2, 0);
  const r2 = ssTot !== 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;

  const baselineAvg = values.slice(0, trainEnd).reduce((a, b) => a + b, 0) / Math.max(1, trainEnd);
  const abnormalDays = predictions.filter((p) => p.isAbnormal);
  const totalOverconsumption = abnormalDays.reduce((a, b) => a + Math.max(0, b.difference), 0);

  // Estimated savings = over-consumption that could be reduced to predicted baseline.
  // Clearly labeled as estimated, not confirmed.
  const estimatedSavingsKwh = totalOverconsumption;

  // Per-room overconsumption vs floor-hour baseline
  const floorHourStats = new Map<string, { mean: number; readings: number[] }>();
  for (const r of clean) {
    const key = `${r.floor}-${r.hour}`;
    const cur = floorHourStats.get(key) || { mean: 0, readings: [] };
    cur.readings.push(r.electricityKwh);
    floorHourStats.set(key, cur);
  }
  for (const [key, v] of floorHourStats) {
    v.mean = v.readings.reduce((a, b) => a + b, 0) / v.readings.length;
  }
  const floorOver = new Map<string, number>();
  const floorExpected = new Map<string, number>();
  for (const r of clean) {
    const stat = floorHourStats.get(`${r.floor}-${r.hour}`);
    if (!stat) continue;
    if (r.electricityKwh > stat.mean * (1 + settings.highEnergyThresholdPct / 100)) {
      floorOver.set(r.floor, (floorOver.get(r.floor) || 0) + (r.electricityKwh - stat.mean));
    }
    floorExpected.set(r.floor, (floorExpected.get(r.floor) || 0) + stat.mean);
  }
  const wastageRooms = Array.from(floorOver.entries()).map(([floor, over]) => ({
    floor, overconsumption: over,
    pct: (floorExpected.get(floor) || 0) > 0 ? (over / floorExpected.get(floor)!) * 100 : 0,
  })).sort((a, b) => b.overconsumption - a.overconsumption);

  const recommendations: string[] = [];
  if (abnormalDays.length > 0) {
    recommendations.push(`${abnormalDays.length} days show consumption above the predicted baseline by more than ${settings.highEnergyThresholdPct}%. Investigate scheduling and setpoints on those days.`);
  }
  for (const w of wastageRooms.slice(0, 3)) {
    recommendations.push(`${w.floor} has ${w.overconsumption.toFixed(0)} kWh over-consumption (${w.pct.toFixed(1)}% above baseline). Inspect HVAC scheduling and verify thermostat configuration.`);
  }
  if (r2 < 0.3) {
    recommendations.push(`Model R² is low (${r2.toFixed(2)}), meaning the linear model explains little variance. More features (occupancy, outdoor temp) would improve prediction.`);
  }
  recommendations.push('Estimated savings are derived from over-consumption relative to the predicted baseline. They are not confirmed savings until corrective actions are implemented and measured.');

  return {
    status: 'prediction_available',
    available: true,
    predictions: predictions.slice(-20),
    metrics: { mae, rmse, r2, mape, accuracy },
    baselineAvg,
    totalOverconsumption,
    estimatedSavingsKwh,
    wastageRooms,
    recommendations,
    note: `Linear regression model (trend + weekend flag) trained on ${trainEnd} days, evaluated on ${testActual.length} held-out days. Metrics reflect out-of-sample performance.`,
  };
}

// ---- MODULE 4: VentilationIQ ----
// Checks for CO2 column. The HvacReading type does not carry CO2, so this module
// honestly reports unavailable and explains what is needed. Provides occupancy-based
// ventilation estimation as a clearly-labeled secondary signal.

export function runVentilationIQ(readings: HvacReading[], settings: DetectionSettings): VentilationIQResult {
  const clean = getCleanReadings(readings);
  const hasCO2 = clean.some((r) => Number.isFinite(r.co2Ppm));

  if (!hasCO2) {
    // Secondary signal: occupancy-based ventilation estimation
    const hasOccupancy = clean.some((r) => !Number.isNaN(r.occupancy) && r.occupancy > 0);
    const recs: string[] = [
      'VentilationIQ requires a CO₂ column (co2, co₂, or carbon_dioxide) to provide direct air-quality analysis.',
      'The current dataset does not contain CO₂ measurements. No CO₂ values are generated or assumed.',
    ];
    if (hasOccupancy) {
      const highOcc = clean.filter((r) => r.occupancy > 30);
      const crowdedRooms = new Set(highOcc.map((r) => r.floor));
      recs.push(`As a secondary signal, ${crowdedRooms.size} room(s) show occupancy above 30 people. High occupancy increases CO₂ buildup risk — verify outdoor air damper positions and supply fan operation in these areas.`);
    }
    return {
      status: 'missing_features',
      available: false,
      hasCO2: false,
      co2Readings: [],
      avgCO2: null,
      ventilationStatus: 'No CO₂ sensor data',
      warning: 'CO₂ data unavailable in the selected dataset. Ventilation analysis cannot be performed directly.',
      recommendations: recs,
      note: 'CO₂ data unavailable in the selected dataset. To enable VentilationIQ, upload a dataset containing a co2 / co₂ / carbon_dioxide column. Occupancy-based ventilation is an estimated secondary signal, not a direct measurement.',
    };
  }

  void settings;
  const withCo2 = clean.filter((r) => Number.isFinite(r.co2Ppm));
  const vals = withCo2.map((r) => r.co2Ppm as number);
  const avgCO2 = vals.reduce((a, b) => a + b, 0) / vals.length;
  const peakCO2 = Math.max(...vals);
  const exceedPct = (vals.filter((v) => v > 1000).length / vals.length) * 100;
  const veryHighPct = (vals.filter((v) => v > 1500).length / vals.length) * 100;
  const level = (v: number) => (v < 800 ? 'good' : v < 1000 ? 'acceptable' : v < 1500 ? 'poor' : 'very poor');

  const rooms = new Map<string, number[]>();
  for (const r of withCo2) {
    if (!rooms.has(r.floor)) rooms.set(r.floor, []);
    rooms.get(r.floor)!.push(r.co2Ppm as number);
  }
  const byRoom = Array.from(rooms.entries())
    .map(([floor, v]) => ({
      floor,
      avg: v.reduce((a, b) => a + b, 0) / v.length,
      peak: Math.max(...v),
      pctAbove1000: (v.filter((x) => x > 1000).length / v.length) * 100,
    }))
    .sort((a, b) => b.pctAbove1000 - a.pctAbove1000);

  const co2Readings = [...withCo2]
    .sort((a, b) => (b.co2Ppm as number) - (a.co2Ppm as number))
    .slice(0, 20)
    .map((r) => ({ floor: r.floor, date: r.date, hour: r.hour, co2: r.co2Ppm as number, status: level(r.co2Ppm as number) }));

  const ventilationStatus = exceedPct < 5 ? 'Adequate' : exceedPct < 20 ? 'Marginal' : 'Inadequate';
  const warning = exceedPct >= 5
    ? `${exceedPct.toFixed(1)}% of readings exceed 1,000 ppm${veryHighPct > 0 ? ` (${veryHighPct.toFixed(1)}% exceed 1,500 ppm)` : ''}. Ventilation may be insufficient during occupied hours.`
    : null;

  const recs: string[] = [];
  if (byRoom[0] && byRoom[0].pctAbove1000 >= 5) {
    recs.push(`${byRoom[0].floor} has the highest exposure: ${byRoom[0].pctAbove1000.toFixed(1)}% of readings above 1,000 ppm (peak ${byRoom[0].peak.toFixed(0)} ppm). Check outdoor-air damper position and supply fan operation there.`);
  }
  if (exceedPct >= 5) recs.push('Increase outdoor-air fraction (or enable demand-controlled ventilation) during occupied hours; pre-ventilate before occupancy starts.');
  if (exceedPct < 5) recs.push('CO₂ stays within typical limits. Maintain current ventilation schedule and keep monitoring.');
  recs.push('Treat 1,000 ppm as a screening indicator for ventilation adequacy, not a health limit.');

  const forecast = forecastCo2(withCo2);

  return {
    status: 'ready',
    available: true,
    hasCO2: true,
    co2Readings,
    avgCO2,
    ventilationStatus,
    warning,
    recommendations: recs,
    note: 'CO₂ analysis uses the CO₂ column in the dataset. The 24-hour forecast combines an hour-of-day profile (weekday/weekend) with the recent level and is back-tested on a hold-out window.',
    peakCO2,
    exceedPct,
    byRoom,
    forecast,
  };
}

// ---- Cross-module insights ----

export function generateCrossModuleInsights(
  doctor: HvacDoctorResult,
  comfort: ComfortIQResult,
  energy: EnergyLeakResult,
  ventilation: VentilationIQResult,
): CrossModuleInsight[] {
  const insights: CrossModuleInsight[] = [];

  // Combine HVAC Monitor + EnergyLeak: sustained high energy + equipment anomalies
  const sustainedFindings = doctor.findings.filter((f) => f.category === 'sustained_high');
  if (sustainedFindings.length > 0 && energy.totalOverconsumption > 0) {
    const floors = [...new Set(sustainedFindings.map((f) => f.floor))];
    insights.push({
      id: 'cross-doctor-energy',
      title: 'Sustained over-consumption with equipment anomalies',
      severity: 'high',
      modules: ['HVAC Monitor', 'EnergyLeak'],
      description: `${floors.length} room(s) (${floors.join(', ')}) show sustained high consumption over multiple days, and EnergyLeak detected ${energy.totalOverconsumption.toFixed(0)} kWh of over-consumption relative to the predicted baseline. Combined, these suggest HVAC performance degradation rather than a one-time event.`,
      recommendation: 'Inspect HVAC equipment in the flagged rooms. Check filter condition, coil fouling, and damper operation. Verify that scheduling and setpoints match occupancy.',
    });
  }

  // Comfort + Energy: discomfort combined with high energy often indicates HVAC control issue
  if (comfort.available && energy.available) {
    const tooWarm = (comfort.classificationCounts['too_warm'] || 0);
    const tooCold = (comfort.classificationCounts['too_cold'] || 0);
    if (tooWarm > 0 && energy.totalOverconsumption > 0) {
      insights.push({
        id: 'cross-comfort-energy-warm',
        title: 'High energy use despite warm-room discomfort',
        severity: 'high',
        modules: ['ComfortIQ', 'EnergyLeak'],
        description: `${tooWarm} readings indicate rooms are too warm, while energy consumption is above the predicted baseline. This combination suggests HVAC is consuming energy without delivering effective cooling — possible causes include degraded cooling coils, low refrigerant, or simultaneous heating/cooling.`,
        recommendation: 'Inspect cooling coil condition, refrigerant charge, and zoning controls. Verify there is no simultaneous heating and cooling.',
      });
    }
    if (tooCold > 0 && energy.totalOverconsumption > 0) {
      insights.push({
        id: 'cross-comfort-energy-cold',
        title: 'Over-cooling with excess energy consumption',
        severity: 'medium',
        modules: ['ComfortIQ', 'EnergyLeak'],
        description: `${tooCold} readings indicate over-cooling while energy consumption exceeds the baseline. The HVAC system may be over-sizing cooling output.`,
        recommendation: 'Raise the cooling setpoint and verify thermostat scheduling. Consider staged cooling to avoid over-cooling.',
      });
    }
  }

  // Ventilation + Comfort: when CO2 unavailable but occupancy is high, flag ventilation risk
  if (!ventilation.available && comfort.available) {
    const crowded = comfort.sampleReadings.filter((r) => r.occupancy > 30).length;
    if (crowded > 5) {
      insights.push({
        id: 'cross-vent-comfort',
        title: 'Ventilation risk in high-occupancy areas',
        severity: 'medium',
        modules: ['VentilationIQ', 'ComfortIQ'],
        description: 'CO₂ data is unavailable, so ventilation cannot be assessed directly. However, ComfortIQ detected multiple high-occupancy readings. High occupancy increases CO₂ buildup risk, which cannot be confirmed without a CO₂ sensor.',
        recommendation: 'Install CO₂ sensors in high-occupancy rooms to enable direct ventilation analysis. In the interim, verify outdoor-air damper positions and supply fan operation during occupied hours.',
      });
    }
  }

  // Doctor + Comfort: temperature anomalies + discomfort
  if (comfort.available) {
    const tempAnomalies = doctor.findings.filter((f) => f.category === 'temperature_anomaly' || f.category === 'rapid_change');
    const discomfort = (comfort.classificationCounts['too_warm'] || 0) + (comfort.classificationCounts['too_cold'] || 0);
    if (tempAnomalies.length > 0 && discomfort > 0) {
      insights.push({
        id: 'cross-doctor-comfort',
        title: 'Temperature sensor anomalies align with comfort complaints',
        severity: 'medium',
        modules: ['HVAC Monitor', 'ComfortIQ'],
        description: `${tempAnomalies.length} temperature sensor anomalies were detected, and ${discomfort} readings fall outside the comfort band. Sensor errors may be masking or distorting the true comfort condition.`,
        recommendation: 'Calibrate or replace flagged temperature sensors before relying on comfort predictions. Cross-check against adjacent-room sensors.',
      });
    }
  }

  // Prioritize by severity
  const sevOrder = { high: 0, medium: 1, low: 2 };
  insights.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

  return insights;
}

// ---- Helpers ----

function olsRegression(X: number[][], y: number[]): number[] {
  // Normal equations: beta = (X^T X)^-1 X^T y — for 3 features this is a 3x3 solve.
  const k = X[0].length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let a = 0; a < k; a++) {
      Xty[a] += X[i][a] * y[i];
      for (let b = 0; b < k; b++) {
        XtX[a][b] += X[i][a] * X[i][b];
      }
    }
  }
  // Add small ridge for stability
  for (let i = 0; i < k; i++) XtX[i][i] += 1e-6;
  return solveLinear(XtX, Xty);
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = A.length;
  // Gaussian elimination with partial pivoting
  const aug = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[maxRow][col])) maxRow = r;
    }
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
    if (Math.abs(aug[col][col]) < 1e-12) continue;
    for (let r = col + 1; r < n; r++) {
      const factor = aug[r][col] / aug[col][col];
      for (let c = col; c <= n; c++) aug[r][c] -= factor * aug[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = aug[r][n];
    for (let c = r + 1; c < n; c++) sum -= aug[r][c] * x[c];
    x[r] = Math.abs(aug[r][r]) < 1e-12 ? 0 : sum / aug[r][r];
  }
  return x;
}

export { FLOORS };
