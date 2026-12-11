# Science Diagram Maker

Udhi Technologies · AI Diagram Review. A reviewer dashboard for five AI-generated GCSE-style SVG science diagrams. The server asks Gemini for one SVG per concept, validates it programmatically, retries once on validation failure, and stores the result. The dashboard shows saved results without calling Gemini, and reviewers approve or reject each diagram in their own browser.

## Status: what is and is not done

**Honest status.** This build was produced without a Gemini API key. Therefore:

- `server/data/results.json` is **empty** (`results: []`). No diagrams were generated and none were invented. Running `npm run generate:initial` with a key fills it.
- The Gemini model ID (`gemini-2.5-flash` default) has **not** been checked against the live model list. Set `GEMINI_MODEL` after checking.
- Pricing table is empty, so cost is recorded as `0` with `pricingKnown: false` internally. No cost figures have been verified.
- Browser geometry checks (Playwright) are implemented but **have not been run** in this environment. When Playwright cannot launch, the `noLayoutCollisions` check is reported as `NOT RUN` (`null`), never as a pass.
- Nothing is deployed. Vercel and Render were not configured.
- Live Gemini 429/503 handling is covered by unit tests of the retry function with simulated errors, not by real API responses.

## Features

- Five concepts defined once in `server/src/config/concepts.ts`.
- Gemini generation with one validation retry (feedback included in the next prompt) and separate API retries (429/503/network) with exponential backoff, jitter and Retry-After support, max 3 retries.
- SVG validation: XML validity, root element, required 800×500 viewBox, out-of-canvas coordinates, title, ≥3 visible labels, CSS/SMIL animation, concept-specific required terms, and browser geometry (bounds, label overlaps, header/footer/explanation intrusion).
- Each validation check is shown individually as PASS / FAIL / NOT RUN with error details.
- Results API (reads a file, never calls Gemini), generate API (one concept, rate-limited), health and concepts endpoints.
- Reviewer dashboard: stats, results table, sanitised SVG previews with enlarge, approve/reject with notes, saved in localStorage.

## Architecture

```
science-diagram-maker/
  client/          React + Vite + TypeScript + Tailwind + Lucide (dashboard)
  server/          Express + TypeScript (API, Gemini, validation)
    src/config     concepts, env
    src/services   gemini, svgGenerator, svgValidator, browserGeometry,
                   retryHandler, costCalculator, resultsStore
    src/routes     index.ts (health, concepts, results, generate)
    src/middleware errors.ts (centralised error handler)
    scripts/       generate-initial.ts
    test/          unit tests (node:test)
    data/          results.json
```

Deviation from the requested layout: routes are in one `routes/index.ts` rather than three files, because each route is 3–10 lines. The client keeps its own copy of the types rather than a shared package, so each side builds alone.

## Technology stack

Client: React 18, Vite 5, TypeScript, Tailwind CSS v4, Lucide React, DOMPurify, Vitest.
Server: Node 22, Express 4, TypeScript, `@google/genai` (official SDK), fast-xml-parser, express-rate-limit, Playwright (optional, for geometry).

## Local setup

```powershell
cd server
npm install
Copy-Item ..\.env.example .env   # then set GEMINI_API_KEY
npm run dev                      # http://localhost:8080

cd ..\client
npm install
npm run dev                      # http://localhost:5173 (proxies /api)
```

To use Playwright geometry checks: `npx playwright install chromium` in `server/`.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | server | Gemini key. Server-side only, never sent to the browser. |
| `GEMINI_MODEL` | server | Model ID. Verify against the live list before use. |
| `GEMINI_TIMEOUT_MS` | server | Per-request timeout. |
| `PORT` | server | Listen port (Render sets this). |
| `CORS_ORIGIN` | server | Single allowed origin (the Vercel URL in production). |
| `RATE_LIMIT_PER_MINUTE`, `GENERATE_RATE_LIMIT_PER_HOUR` | server | API rate limits. |
| `VITE_API_URL` | client build | Backend origin for production. Empty in development. |

## How SVG validation works

`svgValidator.ts` runs first on the XML tree (`fast-xml-parser`, `preserveOrder`), then `browserGeometry.ts` runs in Chromium via Playwright, measuring each shape with `getBBox()` and `getScreenCTM()` so transforms are included. Each result is a field in the validation report. A diagram passes only if every required check is `true`; a `null` (not run) fails the pass rule.

Limitations: bounds use the geometry box plus a 2px stroke margin, not glyph ink. Collisions are axis-aligned boxes, so rotated text is approximated. Animation is measured at its initial state. The educational check is term-based per concept, which is a proxy for correctness, not proof of it. A human reviewer is still needed for scientific accuracy.

## How retries work

- **Validation retry:** at most two generation attempts per concept. The second prompt includes the first attempt's failed-check messages.
- **API retry:** separate from validation. Up to three retries after the first call, only for 429, 503 and network errors. Delay = exponential backoff with full jitter, or the Retry-After value when given. An API failure does not consume the validation retry.

Both counts are stored per result (`validationRetries`, `apiRetries`) with per-attempt records.

## Token and cost calculation

Tokens come only from Gemini's `usageMetadata` (`promptTokenCount`, `candidatesTokenCount`). If the metadata is missing, the call fails rather than estimating. Cost = tokens × the model's price per million tokens. The pricing table in `costCalculator.ts` is **empty** until prices are checked on the official pricing page; unknown models cost `0`. Date of last pricing check: not yet done.

## Results

Not available yet. `results.json` contains no diagrams because no key was available. See the status section.

## What failed and how it was fixed

- A validator test initially passed a "conceptually incorrect" fixture that still contained the Pythagoras terms. The fixture was corrected so the test checks a genuinely different concept, and the validator was correct.
- The first animation check wrongly required a `prefers-reduced-motion` query; it was removed because the requirement is "where practical", not a hard failure.

## Persistence and limitations

- `results.json` is committed in the repository. On Render, the filesystem can be ephemeral, so a runtime write (via `generate:initial`) will not survive a redeploy unless it is committed again. Generate locally, commit, then deploy.
- Reviews live in each browser's localStorage. They are browser-specific and do not sync between reviewers.
- The API rate limiter is in memory, so it resets on restart and does not coordinate across instances.
- This is a small assignment application. It is not built for many concurrent users. Future work: a shared database for reviews and results, a job queue for generation, and a Playwright validator run in a worker pool.

## Deployment URLs

Not deployed.

## AI tools used

Claude Code was used to write the application code, tests and this README.

## What I would improve with one more day

- Run the live generation, check the model list and pricing, then commit the five results.
- Run Playwright geometry checks on real output and tune the collision thresholds.
- Add HTTP-level tests for the endpoints (currently verified by manual curl smoke tests).
- Add browser (Playwright) tests of the dashboard, including refresh-after-review.
- Deploy to Vercel and Render and verify no Gemini call happens on load.
