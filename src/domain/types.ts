export interface Coordinates {
  x: number;
  y: number;
}

export interface Facility {
  id: string;
  code: string;
  name: string;
  type: 'Hospital' | 'Regional Center' | 'Community Clinic' | 'Rural Post' | 'Urgent Care';
  coordinates: Coordinates;
  hasColdChain: boolean;
  region: string;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  category:
    'Endocrine' | 'Antibiotic' | 'Cardiovascular' | 'Emergency' | 'Respiratory' | 'Analgesic';
  unit: string;
  requiresColdChain: boolean;
  unitCostUsd: number;
  supplierLeadTimeDays: number;
}

export interface Batch {
  id: string;
  facilityId: string;
  medicineId: string;
  lotNumber: string;
  quantity: number;
  expiryDate: string; // YYYY-MM-DD
}

export interface ConsumptionSeries {
  facilityId: string;
  medicineId: string;
  /** 90 days of daily usage, oldest first, most recent last */
  dailyHistory: number[];
}

export interface TransportRoute {
  fromFacilityId: string;
  toFacilityId: string;
  transitDays: number;
  distanceKm: number;
}

export interface EngineSettings {
  forecastWindowDays: number; // default 14
  safetyStockDays: number; // default 7
  demandSurgeMultiplier: number; // default 1.0 (range 0.7 to 2.0)
  asOfDate: string; // YYYY-MM-DD
}

export type RiskStatus = 'stockout' | 'expiry' | 'healthy' | 'low';

export interface ForecastResult {
  facilityId: string;
  medicineId: string;
  currentStock: number;
  weightedDailyDemand: number;
  dailyTrend: number;
  projectedDailyDemand: number;
  demandStdDev: number;
  daysOfCover: number;
  stockoutDate: string | null;
  confidence: 'high' | 'medium' | 'low';
  status: RiskStatus;
  /** Daily projected remaining stock for the next forecastWindowDays */
  projectionSeries: Array<{
    day: number;
    date: string;
    projectedStock: number;
    isStockoutDay: boolean;
  }>;
}

export type ExpiryAction = 'USE_FIRST' | 'REDISTRIBUTE' | 'URGENT_DISPATCH' | 'MONITOR' | 'EXPIRED';

export interface BatchExpiryAnalysis {
  batchId: string;
  lotNumber: string;
  facilityId: string;
  medicineId: string;
  quantity: number;
  expiryDate: string;
  daysUntilExpiry: number;
  unitsConsumedBeforeExpiry: number;
  unitsAtRiskOfExpiry: number;
  recommendedAction: ExpiryAction;
}

export interface ExpirySummary {
  facilityId: string;
  medicineId: string;
  totalUnitsAtRisk: number;
  expiringWithin30Days: number;
  batches: BatchExpiryAnalysis[];
}

export interface TransferConstraintCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface RedistributionRecommendation {
  id: string;
  medicineId: string;
  fromFacilityId: string;
  toFacilityId: string;
  batchId: string;
  lotNumber: string;
  quantity: number;
  transitDays: number;
  batchDaysUntilExpiry: number;
  recipientBeforeDaysOfCover: number;
  recipientAfterDaysOfCover: number;
  donorBeforeDaysOfCover: number;
  donorAfterDaysOfCover: number;
  unitsSavedFromExpiry: number;
  score: number;
  constraints: TransferConstraintCheck[];
  allConstraintsPassed: boolean;
  reason: string;
}

export interface ProcurementRecommendation {
  id: string;
  facilityId: string;
  medicineId: string;
  currentStock: number;
  inboundApprovedUnits: number;
  safetyStockUnits: number;
  reorderPointUnits: number;
  recommendedOrderQty: number;
  orderByDate: string;
  leadTimeDays: number;
  urgency: 'immediate' | 'soon' | 'planned';
  estimatedCostUsd: number;
}

export interface ApprovedTransfer {
  id: string;
  recommendationId: string;
  medicineId: string;
  fromFacilityId: string;
  toFacilityId: string;
  batchId: string;
  quantity: number;
  transitDays: number;
  approvedAt: string;
  unitsSavedFromExpiry: number;
  preventedStockout: boolean;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  type:
    'TRANSFER_APPROVED' | 'TRANSFER_REJECTED' | 'DEMO_EXECUTED' | 'SETTINGS_CHANGED' | 'DATA_RESET';
  title: string;
  detail: string;
}

export interface ExplainFacts {
  facilityName: string;
  medicineName: string;
  currentStock: number;
  projectedDailyDemand: number;
  daysOfCover: number;
  stockoutDate: string | null;
  expiringUnitsAtNetwork: number;
  suggestedTransfer?: {
    fromFacilityName: string;
    toFacilityName: string;
    quantity: number;
    transitDays: number;
    recipientAfterDaysOfCover: number;
  };
}

export interface ExplainResponse {
  cause: string;
  affectedFacilities: string[];
  action: string;
  riskIfIgnored: string;
  source: 'gemini' | 'rule-based';
}
