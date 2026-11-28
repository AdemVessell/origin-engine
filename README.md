# Origin Engine

Origin Engine is a local desk that helps a Dubai trader see which goods can claim a UAE CEPA preference, what that preference is worth in dirhams, and what a certificate draft would say.

A model may suggest an HS code and phrase an explanation. It does not decide origin. The tests run in code. The desk never files anything.

This is an original prototype. It can be a contest entry or a reference other builders can run. It is not customs advice and not legal advice.

## Why

Preferential duty under a UAE CEPA is available only for goods that are UAE originating. Goods that are only stored, repacked, or re-exported through the UAE do not become UAE origin. A preferential certificate for UAE-origin goods is issued by the UAE Ministry of Foreign Trade. Dubai Chamber issues non-preferential and re-export certificates. A Chamber certificate does not confer CEPA preference.

The useful work is the arithmetic: classify the line, apply the product-specific rule, and show the dirham gap between the example MFN rate and the example preferential rate. That work should be inspectable, and it should stay on the machine unless the operator deliberately turns a model on.

## Quickstart

Node.js 22.13 or newer. On macOS, install it from [nodejs.org](https://nodejs.org) or with `nvm install 22`.

```bash
git clone https://github.com/AdemVessell/origin-engine.git
cd origin-engine
npm install
npm test
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). No API key is required. The mock model is the default and it does not call the network. `npm start` also sets `NEXT_TELEMETRY_DISABLED=1`.

`npm test` covers the origin engine, the dirham math, the seeded shipment, the CSV template, the Node version gate, the headless CLI, and the rule that a model key alone does not send data.

Reset the example shipment:

```bash
npm start -- --demo
```

Then open [http://127.0.0.1:4317/?demo=1](http://127.0.0.1:4317/?demo=1), or click **Reset demo** in the header. Reload that address to load the example again. Another port: `PORT=4318 npm start`.

An optional Docker image is in `Dockerfile`. The supported path is the npm commands above.

```bash
docker build -t origin-engine .
docker run --rm -p 4317:4317 origin-engine
```

This project is MIT licensed. Copyright 2026 Adem Arkhē. See [LICENSE](LICENSE).

## Headless CLI

Same engine as the desk. The default is the local mock, so this does not call the network unless `ORIGIN_LLM=openai`.

```bash
node cli.mjs demo
node cli.mjs check public/examples/al-noor-lines.csv \
  --bom public/examples/al-noor-bom.csv \
  --markets IN,ID,TR,AU \
  --json out.json \
  --md out.md
```

`demo` prints the seeded market scenarios, every re-export refusal, and HS suggestions under 0.85 that need a person. It can also write files with `--json out.json --md out.md`. `check` reads the CSVs and writes JSON and Markdown. The CLI does not export the desk's evidence pack or certificate draft.

Use one row per destination, with its own quantities and associated material rows, for a combined total. Multi-destination rows show separate full-volume scenarios and withhold the combined headline, even when `--markets` limits the display. A processed line without a BOM is held for material origin and value evidence.

## 80-second demo

1. Open the desk. Point at **EXAMPLE DATA** and **Mock model · local**.
2. Click **Load the Al Noor shipment**.
3. Four codes are at or above 0.85. The bronze regulator is 0.64. Choose **8481.80**, because the sale is the machined valve body. Click **Approve codes at or above 0.85**.
4. Open origin and duty. The matrix shows separate market scenarios and the combined headline says **Allocation needed**. Click **Show the re-export refusal**. The basmati line reads “Not eligible: re-export, no substantial transformation.” Then open aluminum into India: a heading change passes, regional value content fails, and the rule is an OR, so it qualifies. Türkiye does not.
5. Open the evidence pack, then the certificate draft. The draft names the UAE Ministry of Foreign Trade and says it has not been filed. Click **Approve filing pack**, then **Approve, do not file**.
6. Open the weekly re-check and click **Apply this week’s changes**. The luminaire stops qualifying for India and Türkiye. The aluminum profile starts qualifying for Türkiye.

## Architecture

```mermaid
flowchart LR
  upload[CSV or example invoice] --> parse[Local parser]
  parse --> provider[LlmProvider]
  provider --> mock[Mock provider by default]
  provider --> human[Person if confidence is under 0.85]
  human --> engine[Origin engine in code]
  mock --> engine
  rules[(Example rules and tariffs)] --> engine
  engine --> savings[Duty preference in AED]
  savings --> pack[Evidence pack and CoO draft]
  pack --> approve[Human approves the draft]
  approve --> stop[Nothing is filed]
  engine --> week[Weekly re-check]
```

| Piece | Where |
| --- | --- |
| Origin tests | `src/lib/origin-engine.ts` |
| Dirham math | `src/lib/savings.ts` |
| Example markets, rules, tariffs | `src/lib/catalog.ts` |
| Seeded trader | `src/lib/demo-data.ts` |
| Weekly price changes | `src/lib/recheck.ts` |
| Model boundary | `src/lib/llm.ts` |
| CSV parser | `src/lib/parse-csv.ts` |
| Evidence pack and draft | `src/lib/evidence.ts` |
| Desk | `src/components/desk.tsx` |

## How the origin engine works

`evaluateOrigin` is a pure function. The same line, HS code, and rule always return the same verdict. The steps, in order:

1. If the line is only stored, repacked, or re-exported, stop. The summary is “Not eligible: re-export, no substantial transformation.” No product-specific rule runs.
2. If the output HS code has fewer than six digits, stop.
3. If ex-works does not cover materials and direct processing, stop. The value split would make regional value content meaningless.
4. If the line is wholly obtained and the bill of materials has no non-originating value, it qualifies under the example general rule.
5. Otherwise load the longest matching example rule for that market and HS prefix. The line qualifies if any alternative passes. Inside one alternative, every test must pass.
6. A tariff-shift test (chapter, heading, or subheading) looks only at non-originating materials. Originating materials do not have to shift. Materials that fail the shift are ignored when their share of ex-works is at or below the rule’s de minimis. In this dataset that share is 10 percent.
7. Regional value content is build-down, `(ex-works − non-originating materials) / ex-works`, or build-up, `(originating materials + direct processing) / ex-works`. A remainder in the price sits in the denominator only. The threshold passes when the percentage is greater than or equal to the minimum.
8. Savings run only after a pass. Annual preference is `annual quantity × unit customs value × (MFN − preferential rate)`, and never below zero. A failed line shows the same figure as foregone, not as a claim.

Bilateral cumulation is not applied. An input from the destination country is still non-originating here.

## Your own CSV

Two files, parsed in the browser. They are not uploaded.

Templates: [`public/examples/template-lines.csv`](public/examples/template-lines.csv) and [`public/examples/template-bom.csv`](public/examples/template-bom.csv).

Filled sample: [`public/examples/al-noor-lines.csv`](public/examples/al-noor-lines.csv) and [`public/examples/al-noor-bom.csv`](public/examples/al-noor-bom.csv).

Lines columns:

| Column | Meaning |
| --- | --- |
| `line_id` | Stable id, unique in the file |
| `sku` | Display code |
| `description` | What the classifier reads |
| `hs_code` | Optional human-confirmed finished six-digit HS code, such as 7604.29. Leave blank for an unconfirmed code. |
| `shipment_qty` | Units on this invoice |
| `unit_customs_value_aed` | Duty base per unit, AED |
| `annual_qty` | Annual units allocated to the destination, or full volume for each scenario on a multi-destination row |
| `ex_works_aed` | Contracted ex-works per unit |
| `direct_processing_aed` | Labor, energy, and profit treated as originating, per unit |
| `process` | `wholly_obtained`, `substantial_transformation`, or `reexport` |
| `process_note` | Plain sentence about the UAE operation |
| `markets` | One of `IN`, `ID`, `TR`, `AU` for an allocated row. Separate alternative markets by `\|`. |

Bill of materials columns: `line_id`, `material_id`, `description`, `hs_code`, `value_aed` (per finished unit), `originating` (`yes` or `no`), `origin_country`.

Ex-works should equal materials plus direct processing, plus any non-qualifying cost you intentionally leave in the price. The parser names the row when a value is missing, negative, or not one of the allowed codes.

The mock classifier only knows the Al Noor descriptions. An unknown description comes back under 0.85 with HS `0000.00`, and a person has to choose a real code. The weekly re-check only rewrites the two seeded lines `AN-LED-9405` and `AN-ALU-7604`.

## Add a market or a rule

Markets are a closed set so a bad CSV fails closed.

1. Add the id to `MarketId` in `src/lib/types.ts`.
2. Add a row to `MARKETS` in `src/lib/catalog.ts`, and allow the id in `isMarket` inside `src/lib/parse-csv.ts`.
3. Add product rules to `EXAMPLE_RULES`. The longest HS prefix for that market wins. An alternative is a list of tests that all must pass. Two alternatives are OR. Use `CTH`, `CTSH`, `CC`, or `RVC` with `build_down` or `build_up` and `rvcMin`.
4. Add matching rows to `EXAMPLE_TARIFFS`. Rates are percentages, so `10` means 10 percent.
5. Label the citation as example text. Do not paste an official schedule in and present it as complete.

A rule with no row for that HS returns “no example product-specific rule”, and the line does not qualify.

## A real model, off by default

`src/lib/llm.ts` is the only place that can call a model. The default is the mock. A key in the environment is not enough.

```bash
ORIGIN_LLM=openai
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

`LLM_MODEL` is optional. With `ORIGIN_LLM=openai`, descriptions, free-text invoices, and origin traces are sent to `LLM_BASE_URL`. The engine verdict is still computed locally and the prompt tells the model not to change it. The desk shows **External model** after a call that is allowed to leave the machine.

If `ORIGIN_LLM` is unset or `mock`, those variables are ignored and nothing is sent. The code does not log the key or the shipment. Misconfiguration returns an error that says no text was sent.

## Example data

Every company, invoice, rate, and rule in the seeded desk is synthetic.

| Piece | What it is |
| --- | --- |
| Trader | Al Noor Precision Components LLC, Dubai Industrial City. Invented. |
| Shipment | `EXAMPLE-INV-ALNOOR-2026-014`. Five lines. |
| Markets | India, Indonesia, Türkiye, Australia. |
| Rules and rates | Modeled on CEPA structures: CTH, CTSH, regional value content, 10 percent de minimis. Not a gazette. |
| Türkiye | An illustrative schedule. This repo does not reproduce a UAE–Türkiye annex. |

The lines, before the weekly change, using HS 8481.80 for the regulator:

| Line | What happens | India annual scenario |
| --- | --- | --- |
| Dates, wholly obtained | Qualify. Australia’s example MFN rate is already 0. | AED 168,000 |
| Aluminum profiles | India, Indonesia, and Australia qualify. Türkiye needs 45 percent content and the line is at 38.89 percent. | AED 720,000 |
| LED luminaires | All four qualify. India is content-only, at about 45.24 percent. | AED 504,000 |
| Regulator body | Provisional until a person picks 8481.80. | AED 192,000 |
| Repacked basmati | Not eligible. | AED 0 |

The seeded shipment uses the same full volume as an alternative in each destination. The engine withholds the combined headline. In the India scenario, choosing HS 9032.89 instead of 8481.80 changes the regulator's annual figure from AED 192,000 to AED 144,000.

## Limits and disclaimer

This desk does not give customs advice or legal advice. Do not use it for a filing, a ruling, or a certificate.

- Rates, rules, and citations are examples. They are not the UAE CEPA schedules.
- Preferential certificates for UAE-origin goods are issued by the UAE Ministry of Foreign Trade.
- Dubai Chamber issues non-preferential and re-export certificates. Those do not confer CEPA preference.
- The desk never submits an application. Approval marks the local draft only.
- The interface and the documents are in English.
- Cumulation, duty drawback, and third-country materials beyond the bill of materials are out of scope.
- The mock HS map is a keyword list for the demo, not a customs tariff.
- The weekly re-check is a scripted pair of price changes, not a live feed.

## Project layout

- `src/lib` — engine, savings, catalog, parser, model boundary
- `src/components` — the desk
- `src/app/api` — classify, explain, parse, and a boot flag that carries no shipment text
- `public/examples` — template and the Al Noor sample
- `cli.mjs` — headless check and demo
- `tests` — engine, savings, CLI, and the provider gate
- `scripts/start.mjs` — Node check, port check, `npm start` and `--demo`
- `CONTRIBUTING.md` — how to change the engine
- `LICENSE` — MIT. `LICENSE-CHOICE.md` keeps the MIT vs Apache-2.0 notes behind that choice
- `REVIEW.md` — notes for an outside code review
