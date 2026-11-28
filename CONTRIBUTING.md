# Contributing

Origin Engine is a small desk. Keep it that way.

## Run

Node.js 22.13 or newer.

```bash
npm install
npm test
npm start
```

`npm test` should pass. If you add a test, mention it in `REVIEW.md`.

The app listens on port 4317. `npm start -- --demo` points you at `/?demo=1`, which reloads the example shipment.

## What to keep true

- Origin and dirham math stay in `src/lib/origin-engine.ts` and `src/lib/savings.ts`. A model must not decide whether a line qualifies.
- The default path makes no network call. `ORIGIN_LLM` must be `openai` before `src/lib/llm.ts` builds a real client. Do not log shipment text, invoices, or API keys.
- New rates and rules are example data. Say so in the citation. Do not paste an official schedule and present it as complete.
- Goods that are only stored, repacked, or re-exported stay ineligible. Preferential drafts name the UAE Ministry of Foreign Trade. Dubai Chamber stays the non-preferential and re-export path.
- The desk never files.
- The interface stays in English unless the project owner asks otherwise.
- The license is MIT, copyright 2026 Adem Arkhē. See `LICENSE`. Do not swap it.

## Adding a market

`MarketId` in `src/lib/types.ts` is a closed union. Add the id there, in `MARKETS` (`src/lib/catalog.ts`), and in the CSV allow-list (`src/lib/parse-csv.ts`). Then add example rules and tariffs. A missing rule must fail closed.

## Checks before you hand it over

```bash
npx tsc --noEmit
npx eslint src tests --max-warnings 0
npm test
```

On macOS the same three commands at the top of this file are the acceptance check: install, test, start.
