# MoneyOS

Financial exception management for Indian MSMEs. MoneyOS lines up a business's bank statement, gateway and UPI settlements, sales invoices, GSTR-1 and loan EMI schedule, then lists every rupee that doesn't add up, ranked by impact, with evidence and a drafted letter to recover it.

## What it detects

| Check | Needs |
| --- | --- |
| Settlements that never reached the bank | Bank + settlements |
| Gateway fees above the agreed MDR (grouped by month and method) | Settlements |
| Duplicate debits (same amount and narration/ref within 2 days) | Bank |
| Bank charges and bounce charges, by month | Bank |
| Overdue invoices, with MSMED Act s.16 interest and the 45-day / s.43B(h) context | Bank + invoices |
| Short payments, with TDS (1%, 2%, 10%) told apart | Bank + invoices |
| Credits with no matching invoice or settlement | Bank |
| Missed EMIs and EMIs collected at a different amount | Bank + loans |
| Invoices missing from GSTR-1, value mismatches, GSTR-1 entries not in books | Invoices + GSTR-1 |
| Cash shortfall in the next 60 days | Bank (+ invoices, settlements, loans) |

Each finding has a status (open, in progress, resolved, set aside) and a note. The full list exports as CSV.

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind CSS 4
- Upstash Redis for storage (falls back to in-memory storage when not configured, with a warning banner)
- Email/password auth: bcrypt hashes, signed HTTP-only session cookie (jose)
- CSV parsing in the browser (papaparse) with automatic column matching for common Indian bank, gateway, Tally/Zoho/Vyapar and GSTR-1 exports

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # engine tests against the built-in sample business
```

Sign up, then choose **Load the sample business** to see every check fire on four months of fictional data.

## Deploy on Vercel

1. Import this repo in Vercel (framework: Next.js).
2. Add `SESSION_SECRET` (any random string of 32+ characters).
3. Storage → connect an **Upstash Redis** database to the project. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` also work.)
4. Redeploy.

## Ingest API

Every workspace has an API key (Settings). Push data from a script or accounting system:

```bash
curl -X POST https://<your-app>/api/ingest/bank \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: text/csv" \
  --data-binary @statement.csv
```

Endpoints: `/api/ingest/{bank|settlements|invoices|gst|loans}`. Rows are appended (deduplicated by ID); add `?mode=replace` to overwrite. JSON bodies of the form `{"rows": [...], "mode": "append"}` with normalized rows are also accepted.

## Project layout

```
src/lib/engine.ts      detection engine (pure, tested)
src/lib/importers.ts   CSV column matching and normalization
src/lib/sample.ts      seeded sample business with known problems
src/lib/letters.ts     reminder, gateway, bank and lender drafts
src/lib/store.ts       Redis / in-memory storage
src/app/api/*          auth, sources, findings, settings, report, ingest
src/app/app/*          overview, findings, cash flow, data sources, settings
```

## Limits

- MoneyOS reads files you give it. It does not connect to banks, move money or hold funds. Live bank feeds would need an Account Aggregator (FIU) arrangement.
- CSV only; save Excel exports as CSV first.
- Findings are prompts to check, not legal or tax advice.
