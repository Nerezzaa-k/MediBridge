# MediBridge — Medicine Supply Ledger

**A printed-ledger style supply intelligence tool for healthcare facilities.**

MediBridge predicts medicine stockouts, flags batches nearing expiry, proposes constraint-verified inter-facility transfers (which remain a **PROPOSAL** until authorised staff approve them), calculates supplier purchase orders, and explains why, who is affected, and what action reduces risk.

> **Note:** All facility, medicine, batch, and 90-day consumption datasets are deterministic **Simulated data** (`src/data/seed.ts`):
>
> - **3 Facilities:** Facility A (_Cedar Grove Clinic_), Facility B (_Harborview Health Hub_), Facility C (_Oakridge Community Hospital_).
> - **3 Medicines:** Medicine X (_Insulin Glargine_: 5 / 100 / 20), Medicine Y (_Amoxicillin 500mg_: 80 / 10 / 15), Medicine Z (_Paracetamol 500mg_: 20 / 15 / 120).

---

## 1. Problem & Solution

**Problem:** Facilities experience preventable stockouts while nearby facilities hold surplus stock that expires unused.

**Solution:** MediBridge computes forecasts, FEFO expiry risk, constrained transfer proposals, and supplier orders in a pure TypeScript engine (`src/domain/`), presented in a calm, high-contrast printed-ledger UI:

- **Today:** Computed headline sentence, demand surge control (`0.7x`–`2.0x`), merged & sorted action queue (left ~55%), and live stock table (right ~45%).
- **Review (Transfer Slip):** Side panel (full screen on mobile) with focus trapping, a 14-day dot timeline, cached plain-language explanation (`Explained by Gemini AI` or `Rule-based explanation`), `From → To` details, 4-point safety checklist, and `Approve transfer` / `Reject` actions that stamp the slip `APPROVED`, update the table and timeline live, and provide an `Undo` banner.
- **Stock:** Full batch table with expiry dates, units expiring unused, and FEFO actions.
- **Orders:** Purchase recommendations with estimated cost and CSV export.
- **History:** Approvals, rejections, and prevented-waste impact.

---

## 2. Feature-to-Screen & File Mapping

| Required Feature                                                                | Screen(s)          | Key Files                                                                          |
| :------------------------------------------------------------------------------ | :----------------- | :--------------------------------------------------------------------------------- |
| **1. Predict stockouts & when** (WMA + trend, days left, stockout date)         | Today, Review Slip | `src/domain/forecast.ts`, `src/components/FourteenDayTimeline.tsx`                 |
| **2. Flag nearing expiry & action** (FEFO per batch)                            | Today, Stock       | `src/domain/expiry.ts`, `src/screens/StockScreen.tsx`                              |
| **3. Match surplus to shortage** (safety stock, arrival, expiry, cold-chain)    | Today, Review Slip | `src/domain/redistribution.ts`, `src/components/ReviewSlipDrawer.tsx`              |
| **4. Recommend purchases** (demand, stock, lead time, minus approved)           | Orders             | `src/domain/procurement.ts`, `src/screens/OrdersScreen.tsx`                        |
| **5. Explain why, affected & action** (`/api/explain` + zod + cache + fallback) | Review Slip        | `api/explain.ts`, `src/domain/explainFallback.ts`, `src/services/explainClient.ts` |

---

## 3. Setup & Verification

```bash
npm install
cp .env.example .env   # Optional: GEMINI_API_KEY (defaults to gemini-3.5-flash-lite; works without key)
npm test
npm run build
npm run lint
npm start              # Serves compressed Vite build + /api/explain on PORT (default 8080)
```

---

## 4. Google Cloud Run Deployment

MediBridge includes a production Express server (`server/index.ts`, `server/app.ts`) and multi-stage `Dockerfile` configured for Cloud Run (`PORT=8080`, gzip compression, immutable 1-year `/assets` cache, `no-cache` SPA fallback, `req.ip` rate limiting, security headers, and server-side `GEMINI_API_KEY`).

```bash
# Build and run locally with Docker
docker build -t medibridge .
docker run -p 8080:8080 -e GEMINI_API_KEY=your_key medibridge

# Deploy directly to Google Cloud Run
gcloud run deploy medibridge \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=your_key
```
