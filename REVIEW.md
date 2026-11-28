# Review notes

This file is for an outside reviewer, including a Codex pass the owner points at the repo. It states what the project claims, where that claim lives, how to check it, and what is still open. It is not a score.

Clone URL, without credentials:

```text
https://github.com/AdemVessell/origin-engine.git
```

A fresh macOS checkout:

```bash
git clone https://github.com/AdemVessell/origin-engine.git
cd origin-engine
npm install && npm test && npm start
```

Node.js must be 22.13 or newer (`engines` in `package.json`, `.nvmrc`, and `scripts/node-version.mjs`). `npm start` refuses an older Node with a message that names the installed version. It listens on [http://127.0.0.1:4317](http://127.0.0.1:4317) and sets `NEXT_TELEMETRY_DISABLED=1`.

## What it claims

| Claim | Where to read it | How to verify |
| --- | --- | --- |
| A person loads a shipment from the example button, a CSV pair, or the bundled invoice text. | `src/components/steps/upload-step.tsx`, `src/lib/parse-csv.ts`, `src/lib/demo-data.ts` | Click **Load the Al Noor shipment**, or upload `public/examples/template-lines.csv` with `template-bom.csv`. |
| HS suggestions have a confidence. Under 0.85 the desk waits for a person. | `CONFIDENCE_THRESHOLD` in `src/lib/types.ts`, `src/lib/llm.ts` (`mockProvider`), `src/components/steps/classify-step.tsx` | The regulator line `AN-REG-8481` is 0.64 and offers 8481.80 and 9032.89. The other four seeded lines are at or above 0.85. |
| Origin is decided in code, not by a model. | `src/lib/origin-engine.ts` (`evaluateOrigin`), called from `src/lib/portfolio.ts` | `tests/origin-engine.test.ts`. The explain route only narrates a verdict the engine already returned (`src/lib/narrate.ts`, `src/app/api/explain/route.ts`). |
| Re-exported goods do not gain UAE origin. | Early return in `evaluateOrigin` when `process === "reexport"` | Seeded line `AN-RIC-1006`. Summary is exactly `Not eligible: re-export, no substantial transformation.` |
| Preferential drafts name the Ministry of Foreign Trade. Dubai Chamber is the non-preferential and re-export path. | `src/lib/origin-engine.ts` certificate steps, `src/lib/evidence.ts` (`renderCooDraft`) | Open the certificate draft. `tests/demo-flow.test.ts` asserts both phrases. |
| The desk never files. | Approve dialog in `src/components/steps/evidence-step.tsx`. Copy in `renderCooDraft` and `renderEvidencePack`. | The confirm button is **Approve, do not file**. No route posts to a government host. |
| Annual preference is quantity × customs value × the rate gap, in AED, and zero when the line does not qualify. A combined headline requires destination allocations. | `src/lib/savings.ts`, `src/lib/portfolio.ts` | `tests/savings.test.ts`, `tests/demo-flow.test.ts`, `tests/cli.test.ts`. |
| A weekly re-check shows lines that stop and start qualifying. | `src/lib/recheck.ts`, `qualificationChanges` in `src/lib/portfolio.ts` | LED `AN-LED-9405` stops for India and Türkiye. Aluminum `AN-ALU-7604` starts for Türkiye. Indonesia’s luminaire stays on CTSH. |
| Default mode sends nothing off the machine. A real model is opt-in. | `getProvider` in `src/lib/llm.ts` | `ORIGIN_LLM` unset or `mock` returns the mock even if `LLM_API_KEY` and `LLM_BASE_URL` are set. `ORIGIN_LLM=openai` without both of those throws before any fetch, and the error says no text was sent. Covered in `tests/demo-flow.test.ts`. |
| CSV errors name the row and the template. | `fail()` in `src/lib/parse-csv.ts` | `tests/csv.test.ts`. |
| `npm start` checks Node and the port. | `scripts/start.mjs`, `scripts/node-version.mjs` | `tests/node-version.test.ts`. An occupied 4317 prints `Port 4317 is already in use.` |

The license is MIT, copyright 2026 Adem Arkhē (`LICENSE`).

A headless check uses the same engine: `node cli.mjs demo` and `node cli.mjs check <lines.csv> --bom <bom.csv> --json out.json --md out.md` (`cli.mjs`). It prints the grid, AED savings, re-export refusals, and HS lines under 0.85. It does not call the network unless `ORIGIN_LLM=openai`.

## Expected test count

`npm test` runs **33 tests** across these files:

- `tests/origin-engine.test.ts` — shift, de minimis, build-down versus build-up, OR and AND, re-export, wholly obtained
- `tests/savings.test.ts` — dirham formula and percent formatting
- `tests/demo-flow.test.ts` — seeded shipment, drafts, provider gate
- `tests/cli.test.ts` — `node cli.mjs demo` and `check`, including an India-only total of AED 1,584,000
- `tests/csv.test.ts` — template pair and a bad process code
- `tests/node-version.test.ts` — Node 22.13 gate

`npx tsc --noEmit` and `npx eslint src tests --max-warnings 0` should both exit 0.

## Expected demo numbers

Using the seeded shipment and HS **8481.80** for the regulator, before **Apply this week’s changes**:

| Check | Value |
| --- | --- |
| Combined annual preference | Withheld pending allocation. Market scenarios are separate. |
| Qualifying cells | 15 |
| Re-export refusals | 4 |
| Rule failures | 1 (aluminum into Türkiye, RVC 38.89% against 45%) |
| HS in review | 1, then 0 after 8481.80 is chosen and the other codes are approved |

After the weekly change (LED modules AED 160 → 220, billets AED 110 → 80, ex-works unchanged):

| Check | Value |
| --- | --- |
| Combined annual preference | Withheld pending allocation. |
| Stopped | `AN-LED-9405` India and Türkiye. Content is 30.95%, below 40%. |
| Started | `AN-ALU-7604` Türkiye, under RVC 45% build-down. |
| Qualifying cells | 14 |
| Rule failures | 2 |

In the India scenario, choosing **9032.89** instead of 8481.80 changes the regulator result from AED 192,000 to AED 144,000. The demo script uses 8481.80.

## Example data and limits

All of `src/lib/demo-data.ts`, `EXAMPLE_RULES`, and `EXAMPLE_TARIFFS` are synthetic. Citations say `EXAMPLE` and “not an official schedule.” The Türkiye rows are illustrative and are not a UAE–Türkiye annex.

Not implemented, on purpose:

- Bilateral cumulation
- A live tariff feed
- Filing to the Ministry, Dubai Chamber, or customs
- Arabic UI
- An official HS engine. The mock is a keyword list in `src/lib/llm.ts`. Unknown text returns HS `0000.00` at confidence 0.40.
- The weekly re-check changing any line other than `AN-LED-9405` and `AN-ALU-7604`

The app is not customs advice and not legal advice.

## Data-leakage protection

- CSV parsing runs in the browser (`parseShipmentCsv`).
- `getProvider` returns the mock unless `ORIGIN_LLM=openai`.
- The OpenAI-compatible adapter is `createOpenAiProvider` in `src/lib/llm.ts`. It is the only `fetch` to a model. Errors include the HTTP status, not the response body, and the code does not log the key or the shipment.
- `npm start` sets `NEXT_TELEMETRY_DISABLED=1`.
- `/api/boot` returns only `{ demo: true | false }`.
- Fonts are loaded through `next/font` at build or dev startup. They are not a per-shipment call.
- There is no analytics SDK in `package.json`.

A reviewer who wants to prove the default path is local can grep for `fetch(` under `src/`. The model call is the `fetchImpl` inside `complete`. Routes call `getProvider()` and do not construct a URL themselves.

## Contest fit — open questions

No contest rubric is in this repo. Do not invent a score.

- **Original work.** The tree was written for this prototype. History starts at “Initialize project” and the Origin Engine commit. The reviewer can look for copied origin-engine projects; this one does not vendor a rules engine from elsewhere. The product-specific numbers are invented and labeled example.
- **English only.** UI, drafts, tests, and docs are English. If the contest requires Arabic, that is unmet.
- **Data leakage.** The default path is local, as above. Turning on `ORIGIN_LLM=openai` does send descriptions and traces to the configured host. The contest rule, if it forbids any external model even as an opt-in, would mean deleting `createOpenAiProvider` rather than leaving it behind a flag. That choice is the owner’s.
- **Not a filing tool.** If the rubric wants a live submission to the Ministry or the Chamber, this project refuses that on purpose.
- **License.** MIT (`LICENSE`, copyright 2026 Adem Arkhē). The pinned v0.1.0 tarball predates this wording fix and still has the old README and REVIEW lines saying no license was chosen; its LICENSE file is MIT.
- **Docker.** `Dockerfile` is optional. The acceptance path is `npm install && npm test && npm start`, including on macOS.

## Files a reviewer should open first

1. `src/lib/origin-engine.ts`
2. `src/lib/savings.ts`
3. `src/lib/llm.ts`
4. `src/lib/catalog.ts` and `src/lib/demo-data.ts`
5. `tests/demo-flow.test.ts`
6. `README.md`
