# MediBridge — Medicine Supply Intelligence

**A calm, 10-second decision tool for busy pharmacists.**

MediBridge predicts medicine stockouts, detects near-expiry surplus using First-Expiry-First-Out (FEFO) batch analysis, recommends constraint-verified inter-clinic transfers, and calculates supplier order lists.

> **Note:** All clinic, medicine, batch, and 90-day consumption datasets are deterministic **Simulated data** (`src/data/seed.ts`: 4 clinics/hubs, 8 essential medicines).

---

## 1. Problem & Solution

**Problem:** Clinics run out of essential medicines while nearby clinics hold surplus batches that expire unused—because pharmacists lack a simple, trustworthy view of what is running out today and what can be safely moved.

**Solution:** MediBridge turns 90 days of usage and batch expiry dates into plain-English daily actions:

- **Today:** One headline, at most 3 urgent action cards, demand surge check, impact metrics, and activity history.
- **Decision View:** A 4-step workflow (_1. Problem → 2. Why → 3. Fix → 4. Decide_) showing days of stock left, a simple 14-day projection chart, a 2-sentence AI/rule-based summary, safety checks, and one-click Approve/Reject.
- **All Stock:** An 8 × 4 medicine-by-clinic grid showing days of stock left (`Urgent`, `Watch`, `OK`, `Surplus`) with click-to-inspect batch details.
- **Order List:** Supplier orders adjusted for approved transfers, with CSV export.

---

## 2. Feature-to-Screen & File Mapping

| Required Feature                                                                                          | Screen(s)            | Key Files                                                                          |
| :-------------------------------------------------------------------------------------------------------- | :------------------- | :--------------------------------------------------------------------------------- |
| **1. Stockout Forecasting** (WMA + trend, days of stock left, stockout date, confidence)                  | Today, Decision View | `src/domain/forecast.ts`, `src/components/ForecastChart.tsx`                       |
| **2. FEFO Expiry Detection** (units expiring unused per batch, guidance)                                  | Today, All Stock     | `src/domain/expiry.ts`, `src/screens/AllStockScreen.tsx`                           |
| **3. Constraint-Verified Redistribution** (safety stock, arrival < stockout, usable < expiry, cold-chain) | Today, Decision View | `src/domain/redistribution.ts`, `src/screens/DecisionView.tsx`                     |
| **4. Dynamic Procurement** (variability safety stock, reorder point, minus approved transfers, CSV)       | Order List           | `src/domain/procurement.ts`, `src/screens/OrderListScreen.tsx`                     |
| **5. Grounded AI & Rule-Based Fallback** (`/api/explain` + zod validation + offline fallback)             | Decision View        | `api/explain.ts`, `src/domain/explainFallback.ts`, `src/services/explainClient.ts` |

---

## 3. Architecture

- **Frontend:** React 18 + TypeScript (`strict: true`) + Vite + Tailwind CSS + Recharts + Lucide Icons.
- **State & Memoisation:** `src/state/SupplyContext.tsx` memoises `runSupplyEngine()` so approving a transfer updates stock, action cards, All Stock, and Order List live.
- **Lazy Loading:** `TodayScreen`, `DecisionView`, `AllStockScreen`, and `OrderListScreen` are code-split with `React.lazy` and `Suspense`.
- **Serverless AI Route:** `api/explain.ts` validates facts with `zod`, enforces per-IP rate limiting, calls Gemini with `temperature: 0.1`, validates the JSON output with `zod`, and falls back to `buildRuleBasedExplanation()` on missing key, timeout, or error.

---

## 4. Mathematical Formulas

- **Forecast (`src/domain/forecast.ts`):** 14-day linearly weighted moving average plus dampened 21-day OLS trend, scaled by `demandSurgeMultiplier`. Days of stock left = `currentStock / projectedDailyDemand`.
- **FEFO Expiry (`src/domain/expiry.ts`):** Batches sorted by `expiryDate` ascending; consumes `floor(availableDays * projectedDailyDemand)` per batch and flags remaining units as expiring unused.
- **Redistribution (`src/domain/redistribution.ts`):** Enforces 4 checks: donor keeps 7-day safety stock, `transitDays < daysOfCover`, `daysUntilExpiry > transitDays + 2`, and cold-chain compatibility.
- **Procurement (`src/domain/procurement.ts`):** Safety stock = $\max(\lceil \text{demand} \times \text{safetyStockDays} \rceil, \lceil 1.65 \times \sigma \times \sqrt{\text{leadTime}} \rceil)$; Reorder Point = $\lceil \text{demand} \times \text{leadTime} \rceil + \text{safetyStock}$, minus inbound approved transfers.

---

## 5. Assumptions & Limitations

- Uses deterministic simulated data in memory (resets on page reload).
- Assumes direct point-to-point clinic transport routes.
- Per-instance in-memory rate limiting in `api/explain.ts`.

---

## 6. Setup & Verification

```bash
npm install
cp .env.example .env   # Optional: GEMINI_API_KEY (app works fully without it)
npm test
npm run build
npm run lint
```
