import { formatIsoDate, parseIsoDate, round1, round2 } from './dateUtils';
import type { Batch, ConsumptionSeries, EngineSettings, ForecastResult } from './types';

/**
 * Computes linearly weighted moving average over the most recent `window` days.
 * More recent days receive higher weights (1, 2, ..., n).
 */
export function computeWeightedMovingAverage(history: number[], window = 14): number {
  const len = history.length;
  if (len === 0) return 0;
  const count = Math.min(window, len);
  const start = len - count;
  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < count; i++) {
    const weight = i + 1;
    weightedSum += (history[start + i] ?? 0) * weight;
    weightTotal += weight;
  }
  return weightTotal > 0 ? weightedSum / weightTotal : 0;
}

/**
 * Computes daily demand trend (units/day change) using ordinary least squares
 * over the recent `window` days.
 */
export function computeDailyTrend(history: number[], window = 21): number {
  const len = history.length;
  const n = Math.min(window, len);
  if (n < 2) return 0;
  const start = len - n;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    const y = history[start + i] ?? 0;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function computeMeanAndStdDev(
  values: number[],
  window = 30,
): { mean: number; stdDev: number; count: number } {
  const len = values.length;
  if (len === 0) return { mean: 0, stdDev: 0, count: 0 };
  const count = Math.min(window, len);
  const start = len - count;

  let sum = 0;
  for (let i = start; i < len; i++) {
    sum += values[i] ?? 0;
  }
  const mean = sum / count;
  if (count < 2) return { mean, stdDev: 0, count };

  let sqDiffSum = 0;
  for (let i = start; i < len; i++) {
    const diff = (values[i] ?? 0) - mean;
    sqDiffSum += diff * diff;
  }
  return { mean, stdDev: Math.sqrt(sqDiffSum / count), count };
}

export function computeStdDev(values: number[]): number {
  return computeMeanAndStdDev(values, values.length).stdDev;
}

export function forecastDemandAndStockout(
  facilityId: string,
  medicineId: string,
  batches: Batch[],
  series: ConsumptionSeries | undefined,
  settings: EngineSettings,
): ForecastResult {
  let currentStock = 0;
  for (const b of batches) {
    if (b.facilityId === facilityId && b.medicineId === medicineId && b.quantity > 0) {
      currentStock += b.quantity;
    }
  }

  const history = series?.dailyHistory ?? [];
  const wma = computeWeightedMovingAverage(history, 14);
  const rawTrend = computeDailyTrend(history, 21);
  // Dampen trend projection to 7-day forward midpoint to avoid runaway extrapolation
  const baseDemand = Math.max(0.1, wma + rawTrend * 3.5);
  const projectedDailyDemand = round2(baseDemand * settings.demandSurgeMultiplier);

  const stats = computeMeanAndStdDev(history, 30);
  const demandStdDev = round2(stats.stdDev);
  const meanRecent = stats.count > 0 ? stats.mean : projectedDailyDemand;
  const cv = meanRecent > 0 ? demandStdDev / meanRecent : 1;

  const confidence: ForecastResult['confidence'] =
    history.length >= 30 && cv < 0.25 ? 'high' : history.length >= 14 && cv < 0.55 ? 'medium' : 'low';

  const daysOfCover =
    projectedDailyDemand > 0 ? round1(currentStock / projectedDailyDemand) : currentStock > 0 ? 999 : 0;

  const stockoutDayIndex =
    projectedDailyDemand > 0 ? Math.max(0, Math.ceil(currentStock / projectedDailyDemand)) : null;

  const cursorDate = parseIsoDate(settings.asOfDate);
  let stockoutDate: string | null = null;
  if (stockoutDayIndex !== null && stockoutDayIndex <= 60) {
    const stockoutDt = new Date(cursorDate.getTime());
    stockoutDt.setUTCDate(stockoutDt.getUTCDate() + stockoutDayIndex);
    stockoutDate = formatIsoDate(stockoutDt);
  }

  const status: ForecastResult['status'] =
    daysOfCover <= 7 ? 'stockout' : daysOfCover <= 10 ? 'low' : 'healthy';

  const projectionSeries: ForecastResult['projectionSeries'] = [];
  let markedStockout = false;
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
