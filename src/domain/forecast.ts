import { addDays, formatIsoDate, parseIsoDate, round1, round2 } from './dateUtils';
import type { Batch, ConsumptionSeries, EngineSettings, ForecastResult } from './types';

/**
 * Computes linearly weighted moving average over the most recent `window` days.
 * More recent days receive higher weights (1, 2, ..., n).
 */
export function computeWeightedMovingAverage(history: number[], window = 14): number {
  if (history.length === 0) return 0;
  const slice = history.slice(-Math.min(window, history.length));
  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < slice.length; i++) {
    const weight = i + 1;
    weightedSum += (slice[i] ?? 0) * weight;
    weightTotal += weight;
  }
  return weightTotal > 0 ? weightedSum / weightTotal : 0;
}

/**
 * Computes daily demand trend (units/day change) using ordinary least squares
 * over the recent `window` days.
 */
export function computeDailyTrend(history: number[], window = 21): number {
  const slice = history.slice(-Math.min(window, history.length));
  const n = slice.length;
  if (n < 2) return 0;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    const y = slice[i] ?? 0;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

export function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function forecastDemandAndStockout(
  facilityId: string,
  medicineId: string,
  batches: Batch[],
  series: ConsumptionSeries | undefined,
  settings: EngineSettings,
): ForecastResult {
  const currentStock = batches
    .filter((b) => b.facilityId === facilityId && b.medicineId === medicineId && b.quantity > 0)
    .reduce((sum, b) => sum + b.quantity, 0);

  const history = series?.dailyHistory ?? [];
  const wma = computeWeightedMovingAverage(history, 14);
  const rawTrend = computeDailyTrend(history, 21);
  // Dampen trend projection to 7-day forward midpoint to avoid runaway extrapolation
  const baseDemand = Math.max(0.1, wma + rawTrend * 3.5);
  const projectedDailyDemand = round2(baseDemand * settings.demandSurgeMultiplier);

  const recent30 = history.slice(-30);
  const demandStdDev = round2(computeStdDev(recent30.length > 0 ? recent30 : history));
  const meanRecent =
    recent30.length > 0
      ? recent30.reduce((a, b) => a + b, 0) / recent30.length
      : projectedDailyDemand;
  const cv = meanRecent > 0 ? demandStdDev / meanRecent : 1;

  const confidence: ForecastResult['confidence'] =
    history.length >= 30 && cv < 0.25
      ? 'high'
      : history.length >= 14 && cv < 0.55
        ? 'medium'
        : 'low';

  const daysOfCover =
    projectedDailyDemand > 0
      ? round1(currentStock / projectedDailyDemand)
      : currentStock > 0
        ? 999
        : 0;

  const stockoutDayIndex =
    projectedDailyDemand > 0 ? Math.max(0, Math.ceil(currentStock / projectedDailyDemand)) : null;

  const stockoutDate =
    stockoutDayIndex !== null && stockoutDayIndex <= 60
      ? addDays(settings.asOfDate, stockoutDayIndex)
      : null;

  const status: ForecastResult['status'] =
    daysOfCover <= 7 ? 'stockout' : daysOfCover <= 10 ? 'low' : 'healthy';

  const projectionSeries: ForecastResult['projectionSeries'] = [];
  let markedStockout = false;
  const cursorDate = parseIsoDate(settings.asOfDate);
  for (let day = 0; day <= settings.forecastWindowDays; day++) {
    const remaining = Math.max(0, round1(currentStock - projectedDailyDemand * day));
    const isStockoutDay = !markedStockout && remaining === 0;
    if (isStockoutDay) {
      markedStockout = true;
    }
    projectionSeries.push({
      day,
      date: formatIsoDate(cursorDate),
      projectedStock: remaining,
      isStockoutDay,
    });
    cursorDate.setUTCDate(cursorDate.getUTCDate() + 1);
  }

  return {
    facilityId,
    medicineId,
    currentStock,
    weightedDailyDemand: round2(wma),
    dailyTrend: round2(rawTrend),
    projectedDailyDemand,
    demandStdDev,
    daysOfCover,
    stockoutDate,
    confidence,
    status,
    projectionSeries,
  };
}
