# Science Diagram Maker

Udhi Technologies · AI Diagram Review. A reviewer dashboard for five GCSE-style SVG science diagrams. The server asks Gemini for one SVG per concept, validates each SVG programmatically, retries once when validation fails, and stores the result. The dashboard shows the saved results without calling Gemini. Reviewers approve or reject each diagram and add notes, which are saved in their own browser.

**Read this first: manual corrections.** All five saved SVGs were produced by Gemini, but each one was then corrected by hand to fix layout and, in some cases, scientific errors. The correction notes are stored with each result (`manualEdits` in `server/data/results.json`). The "passed" statuses below apply to the corrected SVGs, not to the raw model output. See [Results](#results) and [Manual corrections](#manual-corrections).

## Status

| Area | Status |
|---|---|
| Five diagrams saved in `server/data/results.json` | Done. All five pass automatic validation after manual correction. |
| Live Gemini generation | Model `gemini-3.5-flash` appears in the live model list. A live call returned HTTP 429 (free-tier quota exhausted) at the time of the last test. Photosynthesis was **not regenerated** for this reason. |
| Cost reporting | Shown as **unavailable**. The official pricing page does not list `gemini-3.5-flash`, so no cost is reported. |
| Deployment (Vercel, Render) | **Not done.** Nothing has been deployed. |
| GitHub repository | **Not pushed.** The project has local commits only. |

## Features

- Five concepts defined once in `server/src/config/concepts.ts`.
- Gemini generation: one call per validation attempt, with one validation retry. The retry sends the failed checks back to the model.
- Separate API retries for HTTP 429, 503 and network errors: up to three retries, exponential backoff with jitter, Retry-After honoured when present. A daily-quota 429 is not retried, because backoff cannot clear it.
- SVG validation: XML validity, root element, required 800×500 viewBox, out-of-canvas coordinates, title, at least three visible labels, animation, concept terms, concept-specific scientific rules, and browser geometry (bounds, label-on-label and label-on-outline collisions, header/footer/explanation intrusion).
- Each validation check is shown as PASS, FAIL or NOT RUN, with the error text.
- A failing attempt never replaces a passing result. Every replaced version is archived in `server/data/history/`.
- Dashboard: summary cards, results table, sanitised SVG previews with an enlarge option, per-check validation display, live Generate for one concept, approve/reject with notes saved to localStorage.

## Architecture

```
science-diagram-maker/
  client/                 React 18 + Vite + TypeScript + Tailwind v4 + Lucide
    src/components/       dashboard components (table, previews, validation, review, generate)
    src/pages/Dashboard   loads saved results on mount (no Gemini call)
    src/hooks/useReviews  localStorage reviews
    src/services/api.ts   typed fetch wrapper with error messages
  server/                 Express 4 + TypeScript
    src/config/           concepts.ts (single source), env.ts
    src/services/
      gemini.ts           official @google/genai SDK wrapper; reads usageMetadata only
      svgGenerator.ts     prompt builder, extraction, validation retry, result assembly
      retryHandler.ts     API-level retry (429/503/network)
      svgValidator.ts     XML structure, viewBox, title, labels, animation, terms
      browserGeometry.ts  Playwright/Chromium geometry: bounds and collisions
      conceptRules.ts     concept-specific scientific rules
      costCalculator.ts   pricing table (empty; unverified cost is null)
      resultsStore.ts     atomic results.json writes, history archiving
    src/routes/index.ts   /api/health, /api/concepts, /api/results, /api/generate
    scripts/              generate-initial.ts, revalidate.ts, render-results.ts
    test/                 node:test unit tests (validator, science rules, retry)
    data/results.json     saved results (committed)
    data/history/         archived previous results and failed attempts
```

Routes are in one file rather than three, because each route is a few lines. The client keeps its own copy of the types, so each side builds on its own.

## Technology

Client: React 18, Vite 5, TypeScript, Tailwind CSS v4, Lucide React, DOMPurify (SVG sanitising), Vitest.
Server: Node 22, Express 4, TypeScript, `@google/genai`, fast-xml-parser, express-rate-limit, Playwright (Chromium, for geometry).

## Setup

Requirements: Node 22 or later.

```powershell
cd server
npm install
npx playwright install chromium          # needed for browser geometry checks
Copy-Item ..\.env.example .env           # then edit server\.env and set GEMINI_API_KEY
npm run dev                              # API on http://localhost:8080

cd ..\client
npm install
npm run dev                              # dashboard on http://localhost:5173 (proxies /api)
```

Without `GEMINI_API_KEY`, the dashboard still loads the saved results. Only Generate and the initial-generation script need the key.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | `server/.env` | Gemini API key. Server-side only. Never sent to the browser. Git-ignored. |
| `GEMINI_MODEL` | `server/.env` | Model ID. Default `gemini-3.5-flash`. |
| `GEMINI_TIMEOUT_MS` | `server/.env` | Per-request timeout. Default 60000; 180000 is needed for this model. |
| `PORT` | `server/.env` | API port. Default 8080. |
| `CORS_ORIGIN` | `server/.env` | Allowed browser origin(s), comma-separated, for example the Vercel URL. `http://localhost:5173` is always allowed. Rejected origins are logged. |
| `TRUST_PROXY` | `server/.env` | Proxy hops to trust for client IPs, so rate limits are per client behind Render. Default `1`. |
| `RATE_LIMIT_PER_MINUTE`, `GENERATE_RATE_LIMIT_PER_HOUR` | `server/.env` | Rate limits. |
| `VITE_API_URL` | client build | Backend origin for production, for example `https://science-diagram-maker-9u90.onrender.com` (no `/api`). Inlined at build time, so a change needs a rebuild. Empty in development (Vite proxy). |
| `CONCEPT_IDS` | command line only | Comma-separated concept IDs to regenerate, for example `CONCEPT_IDS=circle npm run generate:initial`. |

Security notes: `.env` files are in `.gitignore`. `.env.example` contains no secret. The key is read only by the server, and the server does not log it. The key must not appear in the client bundle, README, or Git history; these were checked (see [Security checks](#security-checks)).

## Scripts (server)

| Command | What it does |
|---|---|
| `npm run dev` | Start the API with reload. |
| `npm test` | Unit tests (35). |
| `npm run typecheck` / `npm run build` | Type check / compile to `dist/`. |
| `npm run generate:initial` | Call Gemini for all five concepts and save results. Refuses to run without a key. |
| `CONCEPT_IDS=... npm run generate:initial` | Regenerate only the listed concepts. |
| `npm run revalidate` (via `tsx scripts/revalidate.ts`) | Re-run validation on saved SVGs without a Gemini call; archives the previous file first. |
| `npm run render:results` | Render saved SVGs to PNG in `server/review/` for visual review (git-ignored). |

## How SVG validation works

Each attempt is checked in two stages.

1. **Structural (`svgValidator.ts`, `conceptRules.ts`).** The XML is parsed with fast-xml-parser. Checks: a well-formed `<svg>` root; the exact `0 0 800 500` viewBox; no declared coordinates outside the canvas; a title of at least five characters; at least three visible, non-empty text labels; a CSS or SMIL animation; the concept's required terms; and the concept's scientific rule.
2. **Geometry (`browserGeometry.ts`, Chromium).** Each drawn element is measured in SVG user space with `getBBox()` and `getCTM()`. Text uses its bounding box. Other shapes are sampled along their outline every 3 units, so a label on a stroke is detected, but a label inside a filled square is not. Checks: bounds; text-on-text overlap; text-on-outline collision; non-text geometry in the header, footer or explanation region. Marker and clip definitions are excluded.

Concept-specific rules (`conceptRules.ts`):
- **Pythagoras:** a right-angled triangle exists whose sides satisfy a² + b² = c² within 3%.
- **Circle:** a diameter line passes through the centre with length 2r, and a radius runs from the centre to the circumference.
- **Series circuit:** current values are all equal; component voltages (for example `V₁ = 3.0 V`, `Lamp 1 (3 V)`) sum to the cell voltage within 0.05 V.
- **States of matter:** each state has at least five particles; solid and liquid spacing are within 25%; gas spacing is at least 1.8 times solid.
- **Photosynthesis:** at least one labelled input and one labelled output.

A diagram passes only when every applicable check is true. A check that cannot run is reported as NOT RUN, never as a pass.

**Limitations.** Geometry uses axis-aligned boxes, so rotated text is approximated. Outline sampling can miss a corner clip. Animation is measured at its initial state. The concept rules check numbers and relationships, not the whole science. A human review is still needed for scientific accuracy; the reviews in this project were done by looking at renders.

## How retries work

- **Validation retry.** At most two generation attempts per concept. If the first fails validation, its failed-check messages are appended to the second prompt. The result records both attempts.
- **API retry.** Separate from validation. Up to three retries after the first call, only for HTTP 429, 503 and network errors. Delay: exponential backoff with full jitter, or the Retry-After value if given (capped at 30 seconds). Daily-quota errors are not retried.

Both counts are stored per result (`validationRetries`, `apiRetries`), with per-attempt records.

## Tokens and cost

- **Tokens** are read only from Gemini's `usageMetadata` (`promptTokenCount`, `candidatesTokenCount`). If the metadata is missing, the call fails instead of estimating.
- **Cost** is computed only from a price table in `costCalculator.ts` that has been checked against the official pricing page. The table is currently **empty**: the pricing page (aistudio.google.com/docs/pricing, read on 2026-12-12) has no `gemini-3.5-flash` row. An unknown price is stored as `null`, and the UI shows "unavailable". No cost figure has been invented.

## Results

Saved in `server/data/results.json`. Token counts come from the Gemini run that first produced each SVG. The status and checks come from re-validating the **corrected** SVG.

| Concept | Status | Validation retries | API retries | Input / output tokens (Gemini run) | Cost | Manual edits |
|---|---|---|---|---|---|---|
| Pythagoras' theorem | passed (corrected) | 1 | 0 | 1483 / 5890 | unavailable | 2 |
| Parts of a circle | passed (corrected) | 1 | 0 | 1522 / 4456 | unavailable | 3 |
| Series circuit | passed (corrected) | 1 | 0 | 1463 / 7839 | unavailable | 2 |
| Photosynthesis | passed (corrected) | 1 | 3 | 662 / 3796 | unavailable | 2 |
| States of matter | passed (corrected) | 1 | 0 | 1411 / 11574 | unavailable | 2 |

Photosynthesis's API retries (3) come from a quota error during the original run. Its record also keeps the quota error and the earlier validation report, in `attempts` and `history/`.

## Manual corrections

Every saved SVG was hand-edited after generation. Nothing was generated by hand. Each edit is recorded in the result's `manualEdits` list, and every earlier version is kept in `server/data/history/`.

- **Pythagoras:** removed 18 decorative grid lines that labels sat on; moved the side labels into clear space; set the area labels to 12px so they fit their squares. The 3-4-5 geometry was checked and left unchanged.
- **Circle:** moved the header divider from y=98 to y=104 (it was inside the header region); corrected the definition "equidistant from all edges" to "equidistant from every point on the edge".
- **Series circuit:** repaired one malformed attribute (`text-anchor="middle font-weight="bold""`); removed two decorative cards; added an open switch on the top-right wire; split the voltmeter leads so they stop at the meter; moved the cell label and battery signs clear of the wire. Current and voltage values were not changed.
- **Photosynthesis:** moved the header divider; removed the explanation card and formula box (their text is kept); moved the chlorophyll label below the leaf; shortened the CO₂ label to clear the stem. The plant, arrows and input/output labels are unchanged.
- **States of matter:** re-laid the liquid as four rows with a level top surface, keeping the particle style.

A repair to the Series circuit output is also in the generator, so the same malformed attribute is fixed automatically if it recurs.

## Photosynthesis: not regenerated

Photosynthesis was **not regenerated with Gemini**. The free-tier daily request quota ran out during regeneration attempts. The quota error is recorded in the result. The corrected SVG is the original Gemini output with the manual edits listed above. Its validation checks pass, but a regeneration with the updated layout hints is still needed to confirm the diagram comes out correctly without manual edits.

## Persistence

- **Results:** `server/data/results.json` is written atomically (temp file, then rename). It is committed to the repository. Each replacement archives the previous file in `server/data/history/`.
- **Reviews:** approve, reject and notes are stored in `localStorage` under the key `sdm.reviews.v1`. This is browser-specific and does not sync between reviewers. Clearing browser data clears the reviews.
- **Render hosts:** on Render, the filesystem can be ephemeral. A regeneration done at runtime will not survive a redeploy unless the new `results.json` is committed. Generate locally, commit, then deploy.

## Testing

| Suite | Count | Command | Result |
|---|---|---|---|
| Server unit tests (validator, science rules, geometry evaluation, retry, repair, cost) | 35 | `npm test` in `server/` | all pass |
| Client unit tests (review persistence) | 4 | `npm test` in `client/` | all pass |
| Server type check | — | `npm run typecheck` | pass |
| Client type check | — | `npx tsc -b` in `client/` | pass |
| Server build | — | `npm run build` | pass |
| Client production build | — | `npm run build` in `client/` | pass |

Browser QA results are listed in the final report. The live Gemini tests are blocked by quota (see Status).

## Security checks

- `.env` is listed in `.gitignore`, and `git check-ignore` confirms `server/.env` is ignored.
- `.env` is not tracked by Git. Only `.env.example` is tracked, and it has no secret.
- A search of the repository, the history and Git history for the key found it only in `server/.env`, which is ignored.
- The key is not in any client source file, the built bundle, the README or the results.
- **The key was pasted into a chat during this project. Rotate it.**

## Deployment

| | Render (server) | Vercel (client) |
|---|---|---|
| Root Directory | `server` | `client` |
| Install | (part of build) | `npm install` |
| Build Command | `npm install --include=dev && npm run build` | `npm run build` |
| Start / Output | `npm start` (runs `node dist/index.js`) | Output Directory `dist` |
| Environment | `GEMINI_API_KEY` (secret), `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `CORS_ORIGIN=https://science-diagram-maker-seven.vercel.app` | `VITE_API_URL=https://science-diagram-maker-9u90.onrender.com` only |

- `dist/` is git-ignored, so the Render build command must compile TypeScript. `--include=dev` keeps `typescript` and the type packages installed even when `NODE_ENV=production` is set. Without the build step, `npm start` fails with `Cannot find module .../server/dist/index.js`.
- The server listens on `process.env.PORT` and `0.0.0.0`.
- `VITE_API_URL` is compiled into the bundle. If it is missing at build time, the client calls `/api/*` on the Vercel domain and gets 404. The build prints a warning in that case.
- Never set `GEMINI_API_KEY` on Vercel.
- Saved diagrams are read from `server/data/results.json`, which is deployed with the code. Reviews live in each browser's `localStorage`, per origin, so reviews made on `localhost:5173` do not appear on the Vercel site.

## What could be improved with one more day

- Regenerate Photosynthesis when quota allows, and try to get all five diagrams without manual edits.
- Confirm the pricing for `gemini-3.5-flash` and add it to the cost table.
- Add browser end-to-end tests for approval, refresh and Generate.
- Strengthen geometry checks for rotated text and stroke clipping.
- Replace the manual layout fixes with better prompts and a repair loop.
- Move reviews to a shared store if more than one reviewer is needed.

## AI tools used

Claude Code wrote the application code, tests, validation logic and this README. Gemini generated the original SVG diagrams.
