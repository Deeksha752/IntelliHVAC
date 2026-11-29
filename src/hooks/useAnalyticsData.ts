import { useMemo } from 'react';
import type { HvacReading, DataQualityReport, Anomaly, ForecastResult, FloorSummary } from '@/types';
import { generateHvacData } from '@/data/generator';
import {
  analyzeDataQuality,
  detectAnomalies,
  forecastEnergy,
  getFloorSummaries,
  getDailyTotals,
  getHourlyAverages,
  getHeatmapData,
} from '@/lib/analytics';

export interface AnalyticsDataset {
  readings: HvacReading[];
  quality: DataQualityReport;
  anomalies: Anomaly[];
  forecast: ForecastResult;
  floors: FloorSummary[];
  dailyTotals: { date: string; kwh: number }[];
  hourlyAverages: { hour: number; kwh: number }[];
  heatmapData: { floor: string; hour: number; value: number }[];
}

export function useAnalyticsData(days = 30): AnalyticsDataset {
  return useMemo(() => {
    const readings = generateHvacData({
      days,
      startDate: '2025-10-20',
      seed: 1234,
      injectIssues: true,
    });

    return {
      readings,
      quality: analyzeDataQuality(readings),
      anomalies: detectAnomalies(readings),
      forecast: forecastEnergy(readings, 7),
      floors: getFloorSummaries(readings),
      dailyTotals: getDailyTotals(readings),
      hourlyAverages: getHourlyAverages(readings),
      heatmapData: getHeatmapData(readings),
    };
  }, [days]);
}
