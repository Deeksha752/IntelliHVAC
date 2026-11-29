import type { HvacReading, AlertRecord, DetectionSettings } from '@/types';
import { getCleanReadings, detectAnomalies, analyzeDataQuality, detectSensorErrors, analyzeWastage, analyzeOccupancyWastage, forecastEnergy } from '@/lib/analytics';

export function generateAlerts(readings: HvacReading[], settings: DetectionSettings): AlertRecord[] {
  const alerts: AlertRecord[] = [];
  const clean = getCleanReadings(readings);
  const quality = analyzeDataQuality(readings);
  const anomalies = detectAnomalies(readings);
  const sensorErrors = detectSensorErrors(readings);
  const wastage = analyzeWastage(readings);
  const occupancy = analyzeOccupancyWastage(readings);
  const forecast = forecastEnergy(readings, 7);

  // High energy consumption
  for (const room of wastage.roomSummaries.slice(0, 2)) {
    if (room.wastedPct > settings.highEnergyThresholdPct) {
      alerts.push({
        id: `alert-high-energy-${room.floor}`,
        title: 'High energy consumption detected',
        type: 'high_energy',
        severity: room.wastedPct > 50 ? 'high' : 'medium',
        detectedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        affectedRoom: room.floor,
        evidence: `${room.wastedPct.toFixed(1)}% above baseline (${room.wastedKwh.toFixed(0)} kWh wasted)`,
        recommendedAction: 'Inspect HVAC scheduling and setpoints for this room.',
      });
    }
  }

  // Severe anomalies (spikes)
  const highAnomalies = anomalies.filter((a) => a.severity === 'high');
  if (highAnomalies.length > 0) {
    const top = highAnomalies[0];
    alerts.push({
      id: 'alert-spike',
      title: 'Severe energy consumption spike',
      type: 'spike',
      severity: 'high',
      detectedAt: `${top.date} ${String(top.hour).padStart(2, '0')}:00`,
      affectedRoom: top.floor,
      evidence: `${top.deviationPct.toFixed(0)}% above expected (${top.electricityKwh.toFixed(1)} vs ${top.expectedKwh.toFixed(1)} kWh)`,
      recommendedAction: 'Review equipment startup sequences and investigate potential faults.',
    });
  }

  // Unoccupied HVAC
  if (settings.unoccupiedDetection) {
    for (const room of occupancy.roomSummaries.slice(0, 2)) {
      if (room.unoccupiedHours > 10) {
        alerts.push({
          id: `alert-unoccupied-${room.floor}`,
          title: 'AC running during unoccupied periods',
          type: 'unoccupied_hvac',
          severity: room.unoccupiedHours > 30 ? 'high' : 'medium',
          detectedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          affectedRoom: room.floor,
          evidence: `${room.unoccupiedHours} unoccupied hours with AC active, ${room.totalWastedKwh.toFixed(0)} kWh wasted`,
          recommendedAction: 'Install occupancy-based controls or schedule setbacks for unoccupied periods.',
        });
      }
    }
  }

  // Sensor faults
  const highSensorErrors = sensorErrors.filter((e) => e.severity === 'high');
  if (highSensorErrors.length > 0) {
    alerts.push({
      id: 'alert-sensor-fault',
      title: 'Critical temperature sensor fault',
      type: 'sensor_fault',
      severity: 'high',
      detectedAt: highSensorErrors[0].detectedAt,
      affectedRoom: highSensorErrors[0].floor,
      evidence: `${highSensorErrors.length} high-severity sensor errors. Types: ${[...new Set(highSensorErrors.map((e) => e.errorType.replace('_', ' ')))].join(', ')}`,
      recommendedAction: 'Calibrate or replace flagged sensors. Verify wiring and data transmission.',
    });
  }

  // Overnight energy
  const overnightReadings = clean.filter((r) => r.hour < 6 || r.hour >= 22);
  const overnightTotal = overnightReadings.reduce((a, b) => a + b.electricityKwh, 0);
  const dayTotal = clean.reduce((a, b) => a + b.electricityKwh, 0);
  if (dayTotal > 0 && overnightTotal / dayTotal > 0.3) {
    alerts.push({
      id: 'alert-overnight',
      title: 'Unusual overnight energy consumption',
      type: 'overnight_energy',
      severity: 'medium',
      detectedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      affectedRoom: 'All rooms',
      evidence: `Overnight usage is ${((overnightTotal / dayTotal) * 100).toFixed(0)}% of total consumption`,
      recommendedAction: 'Review nighttime HVAC schedules. Enable setback mode during unoccupied overnight hours.',
    });
  }

  // Forecasted high energy
  if (forecast.points.length > 0) {
    const avgPredicted = forecast.points.reduce((a, b) => a + b.predictedKwh, 0) / forecast.points.length;
    const historicalAvg = forecast.historicalAvg;
    if (historicalAvg > 0 && avgPredicted > historicalAvg * (1 + settings.forecastWarningPct / 100)) {
      alerts.push({
        id: 'alert-forecast-high',
        title: 'Forecasted high energy consumption',
        type: 'forecast_high',
        severity: 'medium',
        detectedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        affectedRoom: 'All rooms',
        evidence: `Next 7 days predicted avg ${avgPredicted.toFixed(0)} kWh/day vs historical ${historicalAvg.toFixed(0)} kWh/day`,
        recommendedAction: 'Prepare load-shedding strategies and review HVAC schedules for upcoming period.',
      });
    }
  }

  // Poor data quality
  if (quality.overallScore < 80) {
    alerts.push({
      id: 'alert-data-quality',
      title: 'Poor data quality detected',
      type: 'poor_data_quality',
      severity: quality.overallScore < 70 ? 'high' : 'medium',
      detectedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      affectedRoom: 'Multiple',
      evidence: `Data quality score is ${quality.overallScore.toFixed(1)}% (${quality.missingValueCount} missing, ${quality.duplicateCount} duplicates)`,
      recommendedAction: 'Address missing values and duplicates before relying on analytics results.',
    });
  }

  return alerts;
}
