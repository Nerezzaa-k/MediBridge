# MediBridge — AI Medicine Supply Intelligence

**Preventing medicine stockouts before they happen.**

MediBridge is a regional healthcare supply-chain intelligence platform that predicts medicine stockouts, detects near-expiry surplus using First-Expiry-First-Out (FEFO) batch analysis, recommends constraint-verified inter-facility redistributions, and calculates dynamic supplier procurement schedules.

> **Note:** All facility, medicine, batch, and 90-day consumption datasets in this application are deterministic **Simulated data** (`src/data/seed.ts`).

---

## 1. Problem & Solution

**Problem:** Regional clinics and hospitals frequently suffer simultaneous stockouts of critical medicines at one facility while nearby facilities hold surplus batches that expire unused—caused by fragmented visibility, static reorder rules, and manual transfer coordination.

**Solution:** MediBridge unifies 5 regional facilities and 24 essential medicines into a single deterministic analytical engine (`src/domain/`) paired with an optional Gemini explanation endpoint (`/api/explain`) that translates computed facts into plain-language operational briefs without ever inventing or altering numbers.

---

## 2. Feature-to-Screen & File Mapping

| Required Feature                                                                                          | Primary Screen(s)         | Key Files                                                                                               |
| :-------------------------------------------------------------------------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------ |
| **1. Stockout Forecasting** (WMA + trend, days of cover, stockout date, confidence)                       | Dashboard, Predictions    | `src/domain/forecast.ts`, `src/components/ForecastChart.tsx`, `src/screens/PredictionsScreen.tsx`       |
| **2. FEFO Expiry Detection** (units expiring unused per batch, recommended action)                        | Dashboard, Inventory      | `src/domain/expiry.ts`, `src/screens/InventoryScreen.tsx`                                               |
| **3. Constraint-Verified Redistribution** (safety stock, arrival < stockout, usable < expiry, cold-chain) | Dashboard, Redistribution | `src/domain/redistribution.ts`, `src/components/NetworkMap.tsx`, `src/screens/RedistributionScreen.tsx` |
| **4. Dynamic Procurement** (variability safety stock, reorder point, minus approved transfers, CSV)       | Procurement               | `src/domain/procurement.ts`, `src/screens/ProcurementScreen.tsx`                                        |
| **5. Grounded AI & Rule-Based Fallback** (`/api/explain` + zod validation + offline fallback)             | Predictions               | `api/explain.ts`, `src/domain/explainFallback.ts`, `src/services/explainClient.ts`                      |

---

## 3. Architecture

- **Frontend:** React 18 + TypeScript (`strict: true`) + Vite + Tailwind CSS + Recharts + Lucide Icons.
- **State & Memoisation:** `src/state/SupplyContext.tsx` holds mutable batch/transfer/settings state and memoises `runSupplyEngine()` so approving a transfer updates inventory, KPIs, network map, and procurement live.
- **Lazy Loading:** All 7 screens (`Dashboard`, `Inventory`, `Predictions`, `Redistribution`, `Procurement`, `Reports`, `Settings`) are code-split via `React.lazy` and `Suspense`.
- **Serverless AI Route:** `api/explain.ts` (Vercel Function) validates incoming `ExplainFacts` with `zod`, enforces per-IP rate limiting, calls Gemini with `temperature: 0.1` and JSON schema output, validates the response with `zod`, and automatically falls back to `buildRuleBasedExplanation()` on missing key, timeout, or error.

---

## 4. Mathematical Formulas

### Forecast (`src/domain/forecast.ts`)

- **Weighted Moving Average (WMA):** Linearly weighted over the most recent 14 days:
  $$\text{WMA} = \frac{\sum_{i=1}^{n} i \cdot d_i}{\sum_{i=1}^{n} i}$$
- **Trend:** Ordinary least-squares daily slope $\beta$ over the most recent 21 days, dampened to a 7-day midpoint and scaled by `demandSurgeMultiplier`:
  $$\text{ProjectedDailyDemand} = \max(0.1,\; \text{WMA} + 3.5\beta) \times \text{surgeMultiplier}$$
- **Days of Cover:** $\text{currentStock} / \text{ProjectedDailyDemand}$.

### FEFO Expiry (`src/domain/expiry.ts`)

- Batches are sorted by `expiryDate` ascending. Each batch consumes `floor(availableDays * projectedDailyDemand)` units before expiry; remaining units are flagged as `unitsAtRiskOfExpiry` with actions `EXPIRED`, `URGENT_DISPATCH`, `REDISTRIBUTE`, `USE_FIRST`, or `MONITOR`.

### Redistribution (`src/domain/redistribution.ts`)

A transfer from donor $D$ to recipient $R$ is recommended only if all 4 constraints pass:

1. **Donor Safety Stock:** $D_{\text{stock}} - Q \ge \lceil D_{\text{demand}} \times \text{safetyStockDays} \rceil$
2. **Arrives Before Stockout:** $\text{transitDays} < R_{\text{daysOfCover}}$
3. **Usable Before Expiry:** $\text{batchDaysUntilExpiry} > \text{transitDays} + 2$
4. **Cold-Chain Compatibility:** If `requiresColdChain`, both $D$ and $R$ must have `hasColdChain === true`.

### Procurement (`src/domain/procurement.ts`)

- **Safety Stock:** $\max\big(\lceil \text{demand} \times \text{safetyStockDays} \rceil,\; \lceil 1.65 \times \sigma_{\text{demand}} \times \sqrt{\text{leadTimeDays}} \rceil\big)$
- **Reorder Point (ROP):** $\lceil \text{demand} \times \text{leadTimeDays} \rceil + \text{safetyStock}$
- **Effective Stock:** $\text{currentStock} + \text{inboundApprovedTransfers}$. Orders are triggered when $\text{effectiveStock} \le \text{ROP}$.

---

## 5. Assumptions & Limitations

- **Simulated Dataset:** Uses deterministic seeded data (5 facilities, 24 medicines, 90 days) rather than a live EHR/ERP database.
- **Single-Echelon Network:** Assumes direct point-to-point transit routes between facilities without multi-hop consolidation.
- **In-Memory State:** Changes reset on page reload; no persistence or authentication layer is included by design.
- **Rate Limiter:** `api/explain.ts` uses per-instance in-memory rate limiting suitable for serverless burst protection.

---

## 6. Setup & Verification

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure Gemini API key for /api/explain (app works fully without it)
cp .env.example .env

# 3. Run unit & integration tests
npm test

# 4. Run typecheck + production build
npm run build

# 5. Run ESLint
npm run lint
```
