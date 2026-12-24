# AI Job Copilot: Specification

Written December 22, 2026, updated December 23. Build: December 23, 2026 to January 9, 2027. Fixes and demo: January 11–16, 2027.

## Brief

AI Job Copilot helps developers find jobs that fit their CV. A user uploads a CV and gets a ranked list of real job offers. Opening an offer shows why it fits, backed by exact quotes from the CV and the offer. The user can then generate a cover letter adapted to that offer, edit it and copy it.

- **Users:** AI engineers and full-stack, frontend or backend developers who work with TypeScript or JavaScript and are looking in Spain, the rest of the EU or the US.
- **Demo audience:** employers viewing it as a portfolio project. They should understand it within a minute, without uploading their own CV, and find tests, CI and measured results in the repo.
- **Success means:**
  - The full flow works at a public URL.
  - Ranking beats keyword search on a hand-labelled test set.
  - Every quote shown is real.
  - Claude spending never passes the limit.

## Scope

1. **Job offers:** daily import of remote jobs from Himalayas.
2. **Browsing:** search offers and filter them by the countries where the user can work.
3. **CV upload:** PDF or DOCX, with no account. Only the extracted text is stored. It is deleted after 24 hours, or at once with a delete button.
4. **Matching:** the 10 best offers for the CV, ranked by embedding similarity, with matching skills shown.
5. **Explanations:** written by Claude when an offer is opened, with strengths and gaps backed by checked quotes, then saved.
6. **Cover letter:** 200–300 words in English, editable, saved while the CV exists, with a copy button. Skills that aren't in the CV are flagged.
7. **Sample CV:** a "Try with a sample CV" button with saved results. It costs nothing per visit and works even when the spending limit is reached.
8. **Spending guard:** hard daily and monthly limits on Claude calls.
9. **Match evaluation:** a labelled test set that runs in CI.
10. **MCP server:** runs locally and lets Claude search offers, rank them for your CV and explain a match.

## Assumptions

Decisions from the interview are marked **(decided)**. The rest are my defaults; change any of them before the phase that uses them.

**Product**
- **(decided)** The UI, CVs and letters are in English. Offers and their quotes stay in their original language.
- **(decided)** Region priority is Spain, then the rest of the EU, then the US. Users pick the countries where they can work; Spain is selected by default.
- **(decided)** There are no accounts. A CV belongs to an anonymous browser session.
- A CV is limited to 5 MB, 10 pages and 30,000 characters.

**Job sources**
- **(decided)** Himalayas is the only source, so every offer is remote. It is free, needs no key, returns full descriptions and allows caching. Its terms require a visible link back, its own apply link, removal of closed jobs and no passing offers on to other job boards.
- **(decided)** InfoJobs is dropped without a replacement. On December 23 its developer site said that registration of new apps was unavailable.
- About 3,000 active offers are enough. The import keeps only offers whose title and skills fit the target roles, because Himalayas keyword search also returns unrelated jobs.

**AI and budget**
- **(decided)** Embeddings use Voyage `voyage-4` with 1,024 dimensions. The first 200M tokens are free; the first full import should use about 3M. Standard rate limits need a payment card on the Voyage account.
- **(decided)** The Claude limit is $5 a month and $0.50 a day, covering development, tests and visitors.
- **(decided)** Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6 are compared on January 6. Haiku, the cheapest, is used until then.
- My cost estimates for five explanations plus one letter are under $0.01 on Haiku 5.5, $0.05–0.08 on Sonnet 5.6 and $0.10–0.15 on Opus 5.6.

**Working method**
- **(decided)** You build with Claude Code, 4 hours a day for 15 days (60 hours). January 6 is a working day. Each phase plans about 3 hours of building and 1 hour of checks and review.
- **(decided)** The GitHub repo is public. Your own CV stays in `private/`, which git ignores.
- **(decided)** Hosting uses free tiers only. After 15 idle minutes, the first visit waits about a minute for the API to wake.
- Vercel's free plan is for personal, non-commercial use, which fits a portfolio.
- Drizzle is the database layer, because it supports pgvector columns directly. npm workspaces hold the monorepo.

## Architecture

### Overview

```mermaid
flowchart LR
  U[Browser] --> W[React + Vite<br/>Vercel]
  W -->|/api proxy| A[NestJS API<br/>Docker on Render]
  C[Claude Code or Desktop] --> M[MCP server<br/>local, stdio]
  M --> A
  A --> P[(PostgreSQL + pgvector<br/>Neon)]
  A --> R[(Redis<br/>Render Key Value)]
  A --> V[Voyage embeddings]
  A --> L[Claude API]
  G[GitHub Actions<br/>daily and hourly jobs] --> P
  G --> V
  G --> L
  G --> J[Himalayas]
```

### Repository

- `apps/web`: React, Vite, React Query, TypeScript.
- `apps/api`: NestJS API plus the command-line jobs (import, purge, sample refresh).
- `apps/mcp`: MCP server using the TypeScript SDK.
- `packages/shared`: Zod schemas and types shared by all three apps.
- `eval/`: invented CVs, labels and evaluation scripts.
- `private/`: your CV, its labels and local notes. Ignored by git.

### Hosting

- **Web:** Vercel serves the site and proxies `/api/*` to Render. The browser sees one domain, so the session cookie is first-party and no CORS setup is needed. Vercel allows proxied requests 120 seconds, enough for a cold start.
- **API:** a Docker image on a free Render web service. Render deploys a pushed commit only after its CI checks pass.
- **Database:** Neon Free with pgvector and 1 GB of storage. Render's free Postgres isn't used because it expires after 30 days.
- **Redis:** Render's free Key Value. It loses its data on restart, so it holds only caches and rate-limit counters.
- **Scheduled jobs:** GitHub Actions, because Render has no free background workers and its free API sleeps. The import and sample refresh run daily; the purge runs hourly.

### Data model

- `offers`: source, external ID, title, company, plain-text description, eligible countries, skills, salary, source link, apply link, published, expiry and closed dates, content hash, `embedding vector(1024)`. Unique on source plus external ID.
- `cvs`: hashed session ID, extracted text, skills, embedding, `is_sample`, `expires_at`.
- `explanations`: CV, offer, model, items with their quotes and positions. Unique on CV plus offer.
- `letters`: CV, offer, model, generated text, edited text. Unique on CV plus offer.
- `llm_usage`: time, purpose, model, tokens, reserved cost, actual cost, status.
- `ingest_runs`: source, start, end, counts, status, error.

Deleting a CV also deletes its explanations and letters.

### How each part works

**Import**
1. Fetch offers from a source through a shared `JobSource` interface.
2. Keep those that fit the target roles and are open to Spain, the EU or the US. An offer with no country restriction counts as open everywhere.
3. Convert HTML to plain text and extract skills with a fixed dictionary.
4. Insert or update by source and external ID. Embed only new or changed offers, detected by content hash.
5. Mark expired or closed offers as closed. If a source fails, its existing offers stay until they expire.

**Matching**
- The CV is embedded as a query and offers as documents, then compared by cosine similarity in Postgres.
- Closed offers and offers outside the chosen countries are removed before ranking.
- Search is exact, without a vector index. At about 3,000 offers that is fast and never misses a match. Add an HNSW index above 20,000 offers.

**Explanations**
- Claude receives the CV and the offer as two plain-text documents with citations turned on. Claude's citations can't be combined with schema-enforced JSON, so it answers in lines starting `STRENGTH:`, `GAP:` or `SUMMARY:`, and code parses them.
- Code compares each quote with the stored text at the position Claude cites. A strength needs a valid quote from both the CV and the offer; a gap needs one from the offer. Items that fail are dropped.
- If no strength survives, the page says "No strong match found".
- CVs and offers are untrusted input: Claude gets no tools, and its output is shown as plain text, never as HTML.

**Cover letter**
- The prompt allows only facts from the CV and the offer.
- After generation, any dictionary skill in the letter that isn't in the CV is flagged for the user to check.

**Claude calls**
- One wrapper around the official TypeScript SDK handles every call. The model comes from `LLM_MODEL`, and effort is set explicitly: low for explanations, medium for letters.
- A refusal, a cut-off answer or a timeout is an error and is never saved. There is no fallback model, so costs stay predictable.

**Spending guard**
- Before each call, the guard reserves the highest possible cost in Postgres inside a transaction. If that would pass the daily or monthly limit, the call isn't made.
- After the call, the reservation is replaced by the actual cost. If the outcome is unknown, such as a timeout, the full reservation counts as spent.
- Days and months follow Madrid time.
- A $5 monthly limit on a dedicated Claude Console workspace is the second barrier.
- Each session gets 10 explanations and 2 letters a day, and each IP address gets 20 paid calls a day.

**MCP server**
- It runs on your machine over stdio and calls the same API, so every limit applies.
- Its tools are `search_offers`, `rank_offers_for_my_cv` and `explain_match`. The last two use the CV at `COPILOT_CV_PATH`.

### Match evaluation

- **CVs:** four invented ones (AI engineer, full-stack, frontend, backend) plus yours.
- **Pool:** 20 offers per CV, taken from the top 10 of each method and topped up with random eligible offers. You label them without seeing which method picked them.
- **Labels:** "good match" or "not a match", 100 in total.
- **Measure:** precision@5, the share of the top 5 that you marked good, averaged over the CVs. Both methods rank the same 20 offers.
- **Baseline:** Postgres full-text search on the CV's skills and job titles. Those terms are mostly the same in English and Spanish, so the comparison is fair.
- **Pass:** the app's ranking scores higher than the baseline. CI checks the four invented CVs; all five run locally.
- **Stored in the repo:** offer IDs, labels, keywords and embeddings. Offer text is left out because of Himalayas' terms.

### Testing

- **Jest** covers parsing, costs, quote checks and evaluation maths.
- **Jest with supertest** covers the API against real Postgres and Redis in Docker.
- **Playwright** covers the main flows in a browser.
- Automated tests use fake Voyage and Claude clients, so CI makes no paid calls. Live checks are separate `smoke:*` commands that you run by hand.

## API

All routes start with `/api`. The session is an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.

**Status**
- `GET /health`: API, database and Redis status, plus the deployed commit. 503 if the database is down.
- `GET /status`: current model and whether Claude calls are available today.

**Offers**
- `GET /offers?q=&country=ES,DE&page=1`: open offers, 20 per page, with the total.
- `GET /offers/:id`: one offer.

**CV**
- `POST /cvs`: multipart upload. Returns 201 with the CV ID, skills and expiry time.
- `GET /cvs/current`: the session's CV summary.
- `DELETE /cvs/current`: deletes the CV and everything made from it. Returns 204.

**Matching**
- `GET /matches?country=ES&limit=10`: ranked offers with score and matching skills.
- `POST /matches/:offerId/explanation`: 201 when created, 200 when already saved.
- `POST /matches/:offerId/letter`: 201 when created, 200 when already saved.
- `PUT /letters/:id`: saves the user's edits.

**Sample**
- `GET /sample`: the sample CV with its saved matches, explanations and letter.

**Errors** use one format: `{ "code": "…", "message": "…", "requestId": "…" }`

- 400 `INVALID_INPUT`: bad parameter or body.
- 404 `NOT_FOUND`, `CV_NOT_FOUND`: also used for another session's data, so nothing is revealed.
- 410 `OFFER_CLOSED`: the offer is no longer open.
- 413 `FILE_TOO_LARGE`, `CV_TOO_LONG`: over the size, page or character limit.
- 415 `UNSUPPORTED_FILE`: not really a PDF or DOCX.
- 422 `CV_NO_TEXT`, `CV_ENCRYPTED`: scanned or password-protected file.
- 429 `RATE_LIMITED`: includes `Retry-After`.
- 500 `INTERNAL_ERROR`: unexpected error; the details go only to the log.
- 502 `EMBEDDINGS_FAILED`, `LLM_FAILED`: provider error; the user can retry.
- 503 `LLM_BUDGET_REACHED`: spending limit reached; browsing, ranking and the sample still work.

## Risks and Mitigations

- **Himalayas, the only source, changes, limits or stops its API.** Imported offers stay until they expire, failed runs are logged, and another source can be added through `JobSource`.
- **Ranking doesn't beat keyword search.** Blend both rankings and measure again. The result is known on December 31, before any Claude feature is built.
- **Claude invents something.** Quotes are checked by code and unsupported items dropped. Letters flag skills missing from the CV, and the user edits before sending.
- **A visitor uses up the budget.** Session and IP limits, the daily stop and the Console limit all apply. The sample CV keeps working.
- **The best model is too expensive.** If Sonnet or Opus wins, we review the limit or the number of calls per session on January 6.
- **Slow first visit.** The page shows a "Waking up the server" message at once. Open the site a few minutes before a demo.
- **CVs contain personal data.** The upload page names Voyage and Anthropic as processors. Original files are never stored, logs never contain CV text, and CVs expire after 24 hours.
- **The hourly purge runs late.** Expired CVs are refused at exactly 24 hours, whether or not the purge has run.
- **An offer or CV contains hidden instructions for Claude.** Claude has no tools, quotes are checked and output is shown as plain text.
- **The schedule slips.** Cut in this order: visual polish, then every MCP tool except `search_offers`. Never cut the spending guard, the quote check or CV deletion.

## Out of scope

- User accounts, payments and saved job searches or alerts.
- Applying to jobs on the user's behalf, or tracking applications.
- LinkedIn, which has no open job search API, and scraping any site.
- On-site and hybrid jobs, InfoJobs, and Adzuna, which returns only snippets.
- Scanned CVs (no text recognition) and CVs in other languages. Those aren't blocked, but quality isn't tested.
- A UI in other languages, and translating offers.
- Letter downloads, tone or length options.
- A public MCP server, native mobile apps and paid hosting.

## Build order

1. **Foundations:** repo, Docker, database, tests and CI.
2. **Public URL (December 26):** a minimal version goes live before any feature, so deployment problems show up early.
3. **Offers:** import, then browsing. Everything else needs real offers.
4. **CV upload:** needs only the foundations, and matching depends on it.
5. **Ranking, then its evaluation:** quality is measured before anything is built on top.
6. **Spending guard:** finished before the first paid feature.
7. **Explanations, then letters:** the least predictable work starts once everything beneath it is tested.
8. **Model test, then sample CV:** the sample is generated with the chosen model.
9. **MCP server, then polish:** the web app is complete without them, so they come last.

**Commits and pushes**
- Never commit without your explicit approval. Work stays uncommitted until you have reviewed it.
- Never push without your explicit approval, which is separate from approval to commit. Phases that need code on GitHub include a step to ask for it.
- Criteria marked *(after push)* can only pass once you approve. Until then, the phase stays open.

## Build phases

**Closing a phase:** a phase is done only when all its criteria pass and earlier tests still pass. Run `npm run verify` before closing each one; it runs linting, type checks and every Jest, supertest and Playwright test so far, plus the evaluation from phase 8 on.

**Shared commands:** `npm run test:unit -- <name>` (Jest), `npm run test:api -- <name>` (Jest with supertest) and `npm run test:e2e -- <file>` (Playwright). `$WEB_URL` is the public address. API and browser tests need `docker compose up -d --wait` first.

### Phase 1: Project skeleton

**Date and goal:** Wednesday, December 23. The web page talks to the API, and the API talks to Postgres and Redis, all on your machine.

**Tasks**
- Commit this spec once you approve it.
- Set up npm workspaces, strict TypeScript, linting and the shared package.
- Add Docker Compose with Postgres plus pgvector, and Redis.
- Build `GET /health` in NestJS and a React page that shows it through React Query.
- Validate environment variables at startup; add `.env.example` and ignore `private/` and `.env`.
- You: create the Voyage, Neon, Render and Vercel accounts.

**Acceptance criteria**
1. *Works:* Postgres and Redis start healthy.
   - Check: `docker compose up -d --wait` exits 0.
2. *Works:* the API reports everything up.
   - Check: with `npm run dev` running, `curl -s localhost:3000/api/health | jq -e '.status=="ok" and .db=="up" and .redis=="up"'` exits 0.
3. *Works:* the page shows the API status.
   - Check: open `http://localhost:5173`; it reads "API: ok".
4. *Failure:* with Redis stopped, the API keeps running and reports `degraded`.
   - Check: `docker compose stop redis`, then `curl -s localhost:3000/api/health | jq -e '.status=="degraded" and .redis=="down"'` exits 0. Restart with `docker compose start redis`.
5. *Failure:* without `DATABASE_URL`, the API refuses to start and names the missing variable.
   - Check: `npm run test:unit -- env` passes.
6. *Edge:* files in `private/` can't be committed by accident.
   - Check: `git check-ignore private/cv.pdf` prints the path.

**Demo:** the page showing live API, database and Redis status, changing when you stop Redis.

### Phase 2: Database, tests and CI

**Date and goal:** Thursday, December 24. Every later change is tested automatically, locally and on GitHub.

**Tasks**
- Add Drizzle migrations: enable pgvector, then create `offers` and `ingest_runs`.
- Set up supertest with a separate test database, and Playwright.
- Add the shared error format and request IDs.
- Write the GitHub Actions workflow with Postgres and Redis services, and the `verify` script.
- Create the public GitHub repo and **ask for approval to push**.

**Acceptance criteria**
1. *Works:* migrations build an empty database with pgvector enabled.
   - Check: `npm run db:reset && npm run db:migrate` exits 0, then `docker compose exec -T postgres psql -U app -d app -tAc "select count(*) from pg_extension where extname='vector'"` prints `1`.
2. *Edge:* running migrations again changes nothing.
   - Check: a second `npm run db:migrate` exits 0 and prints `0 applied`.
3. *Failure:* unknown routes and bad input return the shared error format with a request ID.
   - Check: `npm run test:api -- errors` passes.
4. *Failure:* with the database down, `/health` returns 503 within 5 seconds instead of hanging.
   - Check: `npm run test:api -- health` passes.
5. *Works:* the full local check passes.
   - Check: `npm run verify` exits 0.
6. *Works (after push):* CI passes on GitHub.
   - Check: `gh run watch --exit-status $(gh run list -L1 --json databaseId -q '.[0].databaseId')` exits 0.

**Demo:** a green CI run on GitHub covering all three kinds of test.

### Phase 3: Public URL

**Date and goal:** Saturday, December 26. A minimal version is live for anyone.

**Tasks**
- Write the API Dockerfile. Migrations run before the API starts.
- Create the Neon database, Render web service and Key Value, and Vercel project, all in EU regions where offered.
- Set Render to deploy only after CI passes. Proxy `/api/*` through Vercel.
- Build the landing page and the "Waking up the server" state, with a retry button after 120 seconds.
- Start the README with the public URL, and **ask for approval to push**.

**Acceptance criteria**
1. *Works (after push):* the public API is healthy through the web address.
   - Check: `curl -sf --max-time 120 $WEB_URL/api/health | jq -e '.status=="ok"'` exits 0.
2. *Works (after push):* the live version is the latest commit.
   - Check: `[ "$(curl -s $WEB_URL/api/health | jq -r .commit)" = "$(git rev-parse HEAD)" ]` exits 0.
3. *Works (after push):* the landing page works in a real browser.
   - Check: `BASE_URL=$WEB_URL npm run test:e2e -- smoke.spec.ts` passes.
4. *Edge (after push):* after a cold start, the page shows the waking message, then recovers by itself.
   - Check: leave the site unused for 20 minutes and open `$WEB_URL`. The message appears within 2 seconds, and "API: ok" within 120.
5. *Failure:* if the API never answers, the page shows an error and a working retry button.
   - Check: `npm run test:e2e -- waking.spec.ts` passes, using a simulated clock.
6. *Failure:* no secrets are in the git history.
   - Check: `docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:latest git /repo` exits 0.

**Demo:** the public URL, opened on your phone.

### Phase 4: Import from Himalayas

**Date and goal:** Sunday, December 27. Real offers for the target roles are in the database.

**Tasks**
- Define `JobSource` and build the Himalayas adapter with paging, retries and rate limiting.
- Search the target skills and roles, hiding AI training gigs, and add extra Spain searches so its coverage is good.
- Build the role filter, skills dictionary, HTML-to-text conversion and country mapping.
- Insert or update offers, close expired ones and log each run.
- Add `npm run ingest` and `npm run stats:offers`. Write test fixtures by hand rather than copying real offers.

**Acceptance criteria**
1. *Works:* a live import stores at least 300 open offers, with at least 50 open to Spain.
   - Check: `npm run ingest -- --source=himalayas && npm run stats:offers -- --min=300 --min-es=50` exits 0.
2. *Works:* unrelated jobs are filtered out.
   - Check: `npm run test:unit -- role-filter` passes; its cases include a Salesforce consultant and an SAP developer, both rejected.
3. *Edge:* importing the same offers twice creates no duplicates.
   - Check: `npm run test:api -- ingest-idempotent` passes.
4. *Failure:* on a 429 the import waits as told. After three 5xx errors it marks the run failed and keeps existing offers.
   - Check: `npm run test:unit -- himalayas-adapter` and `npm run test:api -- ingest-failure` pass.
5. *Edge:* no country restriction means open everywhere, and an unknown country name is logged without stopping the import.
   - Check: `npm run test:unit -- country-map` passes.
6. *Edge:* scripts and HTML in a description become safe plain text.
   - Check: `npm run test:unit -- html-to-text` passes.
7. *Edge:* expired offers are marked closed.
   - Check: `npm run test:api -- ingest-expiry` passes.

**Demo:** run the import, then show the counts by country and role.

### Phase 5: Browse offers

**Date and goal:** Monday, December 28. Visitors can search real offers on the public site, refreshed daily.

**Tasks**
- Build `GET /offers` and `GET /offers/:id` with country and keyword filters.
- Build the offers and offer pages, keeping filters in the URL.
- Show the Himalayas link and its apply link on every offer.
- Cache lists in Redis for 10 minutes.
- Add the daily import workflow with a manual trigger, add its secrets, and **ask for approval to push**.

**Acceptance criteria**
1. *Works:* the country filter returns only offers open to that country.
   - Check: `npm run test:api -- offers-filter` passes.
2. *Works:* every offer shows its source link and the unchanged apply link.
   - Check: `npm run test:e2e -- offers.spec.ts` passes.
3. *Edge:* a search with no results shows "No offers match" and a button to clear filters.
   - Check: `npm run test:e2e -- offers-empty.spec.ts` passes.
4. *Failure:* an invalid country code returns 400 `INVALID_INPUT`.
   - Check: `npm run test:api -- offers-validation` passes.
5. *Failure:* with Redis down, offers still load from Postgres.
   - Check: `npm run test:api -- offers-cache` passes.
6. *Works (after push):* the import runs on GitHub and fills the public site.
   - Check: run `gh workflow run ingest.yml` and wait for it to succeed in `gh run list --workflow=ingest.yml`. Then `curl -s "$WEB_URL/api/offers?country=ES" | jq -e '.total>=50'` exits 0.

**Demo:** filter live TypeScript offers open to Spain on the public URL.

### Phase 6: CV upload

**Date and goal:** Tuesday, December 29. A user can upload a CV safely, see what was read and delete it.

**Tasks**
- Add anonymous sessions, the `cvs` table and the three CV routes.
- Extract text from PDF and DOCX, checking the real file type and all limits.
- Extract skills with the dictionary and show them to the user.
- Add the privacy notice, delete button and a limit of 10 uploads per session a day.
- Add `npm run purge` and its hourly workflow. Keep CV text out of logs.

**Acceptance criteria**
1. *Works:* the same CV as PDF and as DOCX returns 201 with the expected skills.
   - Check: `npm run test:api -- cv-upload` passes.
2. *Failure:* a scanned PDF returns 422 `CV_NO_TEXT`, and the page explains what to do.
   - Check: `npm run test:api -- cv-scanned` and `npm run test:e2e -- cv-errors.spec.ts` pass.
3. *Failure:* a renamed `.exe` returns 415, a 6 MB file 413 and a password-protected PDF 422.
   - Check: `npm run test:api -- cv-rejects` passes.
4. *Edge:* a CV is refused from exactly 24 hours, and the purge removes it from the database.
   - Check: `npm run test:api -- cv-expiry` passes, using a simulated clock.
5. *Edge:* one session can't read or delete another session's CV; both attempts return 404.
   - Check: `npm run test:api -- cv-isolation` passes.
6. *Works:* the privacy notice names Voyage and Anthropic before upload, and deleting removes the CV.
   - Check: `npm run test:e2e -- cv-upload.spec.ts` passes.
7. *Failure:* CV text never appears in the logs, even when extraction fails.
   - Check: `npm run test:api -- cv-logging` passes.

**Demo:** upload a CV, see its skills, then delete it.

### Phase 7: Matching

**Date and goal:** Wednesday, December 30. Uploading a CV shows the 10 best offers.

**Tasks**
- Build the Voyage client and its fake for tests.
- Embed offers during import and CVs on upload. Add `npm run embed:backfill`.
- Build `GET /matches` with country and closed-offer filters applied before ranking.
- Build the matches page with rank, matching skills and a country picker.

**Acceptance criteria**
1. *Works:* every open offer has an embedding.
   - Check: `npm run embed:backfill && npm run stats:offers -- --max-missing-embeddings=0` exits 0.
2. *Works:* matches come back best first, all open and eligible.
   - Check: `npm run test:api -- matches` passes.
3. *Edge:* with fewer than 10 eligible offers, all of them are returned without an error.
   - Check: `npm run test:api -- matches-few` passes.
4. *Edge:* unchanged offers aren't embedded again.
   - Check: `npm run test:api -- embed-skip` passes.
5. *Failure:* if Voyage is down, the user gets 502 `EMBEDDINGS_FAILED` and can retry without uploading again.
   - Check: `npm run test:api -- embed-failure` passes.
6. *Works:* matching stays fast with at least 1,000 offers.
   - Check: `npm run perf:matches` exits 0; it fails if the 95th percentile of 20 local requests exceeds 500 ms.

**Demo:** upload two different CVs and compare their top 10.

### Phase 8: Match evaluation

**Date and goal:** Thursday, December 31. Match quality is a number, and CI protects it.

**Tasks**
- Write the four invented CVs, and put yours in `private/`.
- Build the keyword baseline, because the pools need both methods.
- Build the 20-offer pools and a simple labelling page that hides which method picked each offer.
- You: label 100 offers. Allow about an hour.
- Build the precision@5 report and add the evaluation to `verify`.
- If ranking loses, blend both rankings and measure again.

**Acceptance criteria**
1. *Works:* all 100 labels are complete.
   - Check: `npm run eval:check` prints `5 CVs, 100 labels, 0 missing`.
2. *Works:* the app's ranking beats the keyword baseline over all five CVs.
   - Check: `npm run eval` exits 0 and prints both scores.
3. *Works:* the public set also passes, without network access or keys.
   - Check: `env -u VOYAGE_API_KEY EVAL_SET=public npm run eval` exits 0.
4. *Failure:* the check really fails when ranking is bad.
   - Check: `npm run eval -- --ranker=reversed` exits 1.
5. *Edge:* ties and CVs with fewer than 5 good offers are scored correctly.
   - Check: `npm run test:unit -- precision-at-k` passes.
6. *Edge:* your CV and labels aren't in the repo or its history.
   - Check: `git log --all --oneline -- private/` prints nothing.

**Demo:** the report comparing the app with keyword search for each CV.

### Phase 9: Spending guard

**Date and goal:** Sunday, January 3. Claude can be called, but never past the limit.

**Tasks**
- Create a Claude Console workspace with a $5 monthly limit and its own API key.
- Build the Claude wrapper and its fake for tests.
- Add `llm_usage`, the price list, and the reserve and settle steps.
- Add session and IP limits, `GET /status`, `npm run usage` and `npm run llm:ping`.

**Acceptance criteria**
1. *Works:* costs are exact. 1,000 input and 500 output tokens cost $0.00035 on Haiku 5.5, $0.007 on Sonnet 5.6 and $0.014 on Opus 5.6.
   - Check: `npm run test:unit -- llm-cost` passes.
2. *Failure:* a call that could pass the daily or monthly limit returns 503 `LLM_BUDGET_REACHED`, and Claude isn't called.
   - Check: `npm run test:api -- budget-limit` passes.
3. *Edge:* of 20 simultaneous requests with budget for 5, exactly 5 go through.
   - Check: `npm run test:api -- budget-concurrency` passes.
4. *Edge:* the daily count resets at midnight in Madrid, while the monthly count continues.
   - Check: `npm run test:unit -- budget-clock` passes.
5. *Failure:* a timed-out call counts at its full reserved cost, and a rejected call costs nothing.
   - Check: `npm run test:api -- budget-settle` passes.
6. *Failure:* the 11th explanation request in a session returns 429 with `Retry-After`.
   - Check: `npm run test:api -- llm-rate-limit` passes.
7. *Works:* one real call is recorded at under one cent.
   - Check: `npm run llm:ping && npm run usage -- --last=1 --max-cost=0.01` exits 0.
8. *Works:* the Console limit is active.
   - Check: the Console's Spend limits page shows $5 a month for the project workspace.

**Demo:** set the daily limit to $0 and show paid calls being refused while matching still works.

### Phase 10: Cited explanations

**Date and goal:** Monday, January 4. Opening an offer shows why it fits, with real quotes.

**Tasks**
- Write the prompt and call Claude with citations on both documents.
- Build the parser, quote check and `explanations` table.
- Build the explanation view with quotes linked to their place in the CV and offer.
- Add loading, error, limit-reached and "No strong match found" states, and `npm run smoke:explain`.

**Acceptance criteria**
1. *Works:* a sample response becomes strengths and gaps, each with exact quotes, including Spanish text with accents.
   - Check: `npm run test:unit -- explanation-parser` passes.
2. *Failure:* an item with an altered or misplaced quote is dropped, and the others stay.
   - Check: `npm run test:unit -- quote-check` passes.
3. *Edge:* when no strength survives, the page says "No strong match found".
   - Check: `npm run test:e2e -- explanation-empty.spec.ts` passes.
4. *Failure:* a refusal, cut-off answer or timeout returns 502 `LLM_FAILED` and saves nothing; retry works.
   - Check: `npm run test:api -- explanation-failure` passes.
5. *Edge:* HTML and hidden instructions in an offer appear as plain text and run nothing.
   - Check: `npm run test:e2e -- explanation-injection.spec.ts` passes.
6. *Edge:* opening an offer twice calls Claude once.
   - Check: `npm run test:api -- explanation-saved` passes.
7. *Failure:* asking about an offer that has just closed returns 410 `OFFER_CLOSED`.
   - Check: `npm run test:api -- explanation-closed` passes.
8. *Works:* three real explanations contain only verified quotes.
   - Check: `npm run smoke:explain -- --count=3` exits 0.

**Demo:** open a match and follow a quote back to the CV.

### Phase 11: Cover letter

**Date and goal:** Tuesday, January 5. The main flow is complete, from CV to finished letter.

**Tasks**
- Write the letter prompt and build the `letters` table and routes.
- Build the editable box with autosave and a copy button.
- Flag skills that aren't in the CV.
- Show the limit-reached state, and add `npm run smoke:letter`.

**Acceptance criteria**
1. *Works:* a real letter is 150–350 words and names the company and role.
   - Check: `npm run smoke:letter` exits 0.
2. *Works:* edits survive a page reload.
   - Check: `npm run test:e2e -- letter-edit.spec.ts` passes.
3. *Works:* the copy button copies the edited text.
   - Check: `npm run test:e2e -- letter-copy.spec.ts` passes.
4. *Edge:* a letter mentioning Kubernetes, when the CV doesn't, shows a warning that names it.
   - Check: `npm run test:unit -- letter-skills` and `npm run test:e2e -- letter-warning.spec.ts` pass.
5. *Failure:* when the limit is reached, the button explains it and matches still work.
   - Check: `npm run test:e2e -- letter-budget.spec.ts` passes.
6. *Failure:* if saving an edit fails, the text stays on screen with a "Not saved" notice.
   - Check: `npm run test:e2e -- letter-save-failure.spec.ts` passes.
7. *Edge:* deleting the CV also deletes its letters and explanations.
   - Check: `npm run test:api -- cv-cascade` passes.

**Demo:** the full flow with your own CV: upload, match, explanation, letter, copy.

### Phase 12: Model test

**Date and goal:** Wednesday, January 6. The Claude model is chosen on evidence.

**Tasks**
- Build `npm run eval:models`: three models, three invented CVs, two explanations and one letter each (27 outputs). I estimate under $0.40 in total.
- Build a review page that hides model names, with 1–5 scores for accuracy and "would you send it?".
- You: score the outputs.
- Choose the cheapest model whose letters average at least 4 and contain no invented facts. If none qualifies, take the highest scorer.
- Record the result in `docs/model-choice.md`, set `LLM_MODEL` and review the limits if Sonnet or Opus wins.
- **Ask for approval to push** any work from phases 9–12 that isn't live yet.

**Acceptance criteria**
1. *Works:* all 27 outputs exist.
   - Check: `npm run eval:models -- --check` prints `27/27`.
2. *Edge:* the review page doesn't reveal the models.
   - Check: `grep -ciE 'haiku|sonnet|opus' eval/out/review.html` prints `0`.
3. *Failure:* if the limit is reached midway, the run stops cleanly and `--resume` creates only what's missing.
   - Check: `npm run test:unit -- model-test-resume` passes.
4. *Works:* the report shows score, cost and share of dropped quotes for each model.
   - Check: `npm run eval:models -- --report` prints three complete rows.
5. *Failure:* an unknown model name in `LLM_MODEL` stops the API at startup with a clear message.
   - Check: `npm run test:unit -- env-model` passes.
6. *Works (after push):* the public site uses the chosen model.
   - Check: `curl -s $WEB_URL/api/status | jq -r .model` prints the model named in `docs/model-choice.md`.

**Demo:** the blind comparison and the reason for the choice.

### Phase 13: Sample CV

**Date and goal:** Thursday, January 7. Employers can see the whole product in one click.

**Tasks**
- Store the invented full-stack CV as the sample.
- Build `npm run sample:refresh`: five saved explanations and one letter.
- Run it after the daily import, replacing only offers that have closed.
- Add the button to the landing page, and **ask for approval to push**.

**Acceptance criteria**
1. *Works:* the button shows matches, explanations and a letter without calling Claude.
   - Check: `npm run test:e2e -- sample.spec.ts` and `npm run test:api -- sample-no-calls` pass.
2. *Failure:* the sample still works when the spending limit is reached.
   - Check: `npm run test:api -- sample-budget` passes.
3. *Edge:* when one sample offer closes, only that one is replaced.
   - Check: `npm run test:api -- sample-refresh` passes.
4. *Failure:* if there's no budget to replace it, the sample shows fewer offers and the job still finishes.
   - Check: `npm run test:api -- sample-refresh-budget` passes.
5. *Edge:* a visitor's edits to the sample letter aren't saved for others.
   - Check: `npm run test:e2e -- sample-edit.spec.ts` passes.
6. *Works (after push):* the sample works on the public site.
   - Check: `BASE_URL=$WEB_URL npm run test:e2e -- sample.spec.ts` passes.

**Demo:** the full product from the public URL in one click, without a CV.

### Phase 14: MCP server

**Date and goal:** Friday, January 8. Claude can use your offers from a chat.

**Tasks**
- Build the stdio server with the MCP TypeScript SDK and its three tools.
- Reuse the shared schemas and call the API for everything.
- Return short results with source links and clear error messages.
- Document setup for Claude Code and Claude Desktop.

**Acceptance criteria**
1. *Works:* the server lists exactly three tools.
   - Check: `npx @modelcontextprotocol/inspector --cli node apps/mcp/dist/index.js --method tools/list | jq -e '.tools | length == 3'` exits 0.
2. *Works:* `search_offers` returns up to 10 offers with title, company and source link.
   - Check: `npm run test:api -- mcp-search` passes.
3. *Failure:* if the API is down, the tool returns a readable error and the server keeps running.
   - Check: `npm run test:api -- mcp-api-down` passes.
4. *Failure:* invalid input, such as a limit of 500, is rejected before the API is called.
   - Check: `npm run test:unit -- mcp-validation` passes.
5. *Edge:* without `COPILOT_CV_PATH`, search still works and the other tools name the missing setting.
   - Check: `npm run test:unit -- mcp-no-cv` passes.
6. *Edge:* logs never mix with protocol messages on standard output.
   - Check: `npm run test:unit -- mcp-stdout` passes.
7. *Works:* it works in Claude Code.
   - Check: run `claude mcp add job-copilot -- node "$PWD/apps/mcp/dist/index.js"` and ask "Find TypeScript offers open to Spain". Claude calls `search_offers` and answers with links.

**Demo:** ask Claude to find and explain your best match from a chat.

### Phase 15: Polish and final check

**Date and goal:** Saturday, January 9. The project is ready to show to employers.

**Tasks**
- Complete the README: what it does, a diagram, screenshots, evaluation results and how to run it.
- Fix accessibility, small-screen layout and unclear messages.
- Update dependencies with known vulnerabilities.
- Write a short demo script, including opening the site a few minutes early.
- **Ask for approval to push**, then test the full flow on the public site.

**Acceptance criteria**
1. *Works:* a fresh copy runs by following the README.
   - Check: `git clone . /tmp/copilot-check`, then follow the README there; `npm run verify` exits 0.
2. *Works:* the landing, offers, matches and letter pages have no serious accessibility problems.
   - Check: `npm run test:e2e -- a11y.spec.ts` passes, with no serious or critical axe findings.
3. *Edge:* no page scrolls sideways on a 375-pixel screen.
   - Check: `npm run test:e2e -- mobile.spec.ts` passes.
4. *Failure:* if the API goes down mid-visit, every page shows an error with a retry button.
   - Check: `npm run test:e2e -- offline.spec.ts` passes.
5. *Failure:* no known high-severity vulnerabilities or leaked secrets.
   - Check: `npm audit --omit=dev --audit-level=high` and the secret scan from phase 3 both exit 0.
6. *Works (after push):* the full flow works on the public site: upload, match, explanation, letter, delete.
   - Check: `BASE_URL=$WEB_URL npm run test:e2e -- full-flow.spec.ts` passes. It makes two paid Claude calls.

**Demo:** the finished product at the public URL, following the demo script.
