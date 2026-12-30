# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`SPEC.md` is the source of truth for scope, architecture, API and error codes, and for each phase's tasks and acceptance criteria. Read the relevant phase before working on it. This file covers how to work; where the two differ on that, this file wins.

## Working agreement

**Starting a phase:** post a short plan (what will be built, which files change, any open choices) and wait for approval before writing code.

**Choices the spec doesn't cover:** always ask first, even for small ones such as a new library, column or error code. Group the questions, ideally in the plan.

**Allowed without asking:**

- Installing npm packages that the spec or an approved plan calls for.
- Starting Docker Desktop, and starting or stopping this project's containers.
- Resetting the local databases.
- Live Voyage calls within the free tokens. Paid Claude API calls always need approval.

**Finishing a phase:**

1. Run every acceptance criterion exactly as `SPEC.md` writes it, plus `npm run verify`. Report the result of each.
2. Leave the changes uncommitted. The user reviews them in their editor, so don't print diffs in the console.
3. Give a detailed walkthrough in chat: each new concept in plain words, step by step, tied to the real files, with why it was chosen over the alternatives. This is a portfolio project that the user must be able to explain to employers.
4. Ask for approval to commit, once for the whole phase.
5. Ask separately for approval to push the branch and open its pull request.
6. When CI is green, ask for approval, then merge and delete the branch. Criteria marked _(after push)_ that need the live site can only be checked after this.

Each phase gets its own branch, named like `phase-2-ci`. Never commit, push or merge without the approval above.

**Code comments:** almost none, only for real surprises. Older files have more; trim them when a phase edits the file.

## Commands

Node 22. Copy `.env.example` to `.env`, and run `docker compose up -d --wait` before anything that needs Postgres or Redis.

- `npm run dev`: web on 5173, API on 3000.
- `npm run verify`: lint, type checks, all tests and the match evaluation, in parallel. CI runs the same command.
- `npm run lint`, `npm run format`, `npm run typecheck`
- `npm run test:unit -- env`: Jest files matching a name. Add `-t "<test name>"` for a single test.
- `npm run test:api -- errors`: the same, for API tests.
- `npm run test:e2e -- smoke.spec.ts`: one Playwright file. Add `-g "<test name>"` for a single test.
- `BASE_URL=<url> npm run test:e2e -- smoke.spec.ts`: runs against a live site, without starting local servers.
- `npm run db:generate -- --name=<name>`: writes a migration after a change to `apps/api/src/db/schema.ts`.
- `npm run db:migrate`, `npm run db:reset`: the reset erases the development database and refuses hosts that aren't local.
- `npm run ingest -- --source=himalayas`: imports live offers into `DATABASE_URL`. It takes 4–5 minutes, because requests are paced at one per second.
- `npm run embed:backfill`: embeds the open offers that have no embedding, with live Voyage calls. The import does the same at its end.
- `npm run purge`: deletes expired CVs from `DATABASE_URL`.
- `npm run stats:offers`: counts open offers by country and role. `--min=<n>` and `--min-es=<n>` make it fail below those counts, and `--max-missing-embeddings=<n>` when more open offers than that have no embedding.
- `npm run llm:ping`: one real, paid Claude call, recorded in `DATABASE_URL`. Ask first.
- `npm run usage`: Claude spending and the latest calls. `--last=<n> --max-cost=<dollars>` fails when the last `n` calls cost more than that in total.
- `npm run eval`: compares the app's ranking with keyword search. `EVAL_SET=public` leaves out the private CV, and `--ranker=reversed` must fail.
- `npm run eval:check`: counts the labels, and fails when any are missing.
- `npm run eval:label`: the labelling page, on port 3200. It reads offer text from `DATABASE_URL`.
- `npm run eval:pools`: embeds the evaluation CVs and their offers again, with live Voyage calls. A CV that has a pool keeps the same 20 offers, so its labels stay valid.

`lint`, `typecheck` and `test:unit` read the compiled `packages/shared/dist`. After changing the shared package, run `npm run build:shared` first; `verify`, `test:api` and `test:e2e` already do.

## Architecture

npm workspaces: `packages/shared` holds the Zod schemas that define what the API returns. The API types its responses with them, and the web app parses responses with them.

- **ESM throughout the API:** relative imports end in `.js`, and Jest runs in ESM mode.
- **Dependency injection:** constructor parameters use an explicit `@Inject(...)`. `ConnectionsModule` provides the `pg.Pool` and `Redis` clients, with 2-second timeouts so that a dead service never hangs a request.
- **App setup:** global settings belong in `configureApp`, not `main.ts`, because `apps/api/test/create-app.ts` uses it to start the same app for tests.
- **Errors:** throw Nest HTTP exceptions; `ErrorFilter` turns everything into the shared `{ code, message, requestId }` format. Validate input with `ZodPipe`. New codes go in `packages/shared/src/error.ts`.
- **Health:** `/api/health` returns 503 with a normal health body, not an error body, when the database is down. Redis being down only means `degraded`: Redis holds caches and counters, so features must work without it.
- **Import:** `apps/api/src/ingest` runs from the command line, outside Nest. A `JobSource` only fetches; `ingest.ts` filters, converts and saves, whatever the source. Test fixtures are written by hand, never copied from real offers.
- **Offers:** `/api/offers` caches each list in Redis for 10 minutes. In the web app, a missing `country` in the page address means Spain and `all` means every country; in the API, a missing `country` means every country.
- **CVs:** a CV belongs to the hash of a session cookie, which the first upload sets. CV text must never reach the logs, so `ErrorFilter` leaves the values out of failed queries and `extract-text.ts` logs only the name of a parser's error. For an error code that the status alone doesn't determine, throw `CodedException`. Code that depends on the time uses `Clock`, so tests can move it.
- **Matching:** `VoyageClient` embeds CVs as `query` and offers as `document`. A CV is saved before it is embedded, so when Voyage fails `/api/matches` tries again and returns 502 `EMBEDDINGS_FAILED`. An import whose embeddings fail keeps its offers and is marked `failed`. Ranking is an exact search, without a vector index. Tests never reach Voyage: API tests use `FakeEmbedder`, browser tests a fake server that `e2e/seed.ts` starts on port 3101.
- **Claude calls:** call Claude only through `VisitorCalls`, which applies the session and IP limits, or through `LlmService` in command-line jobs. `Budget` reserves the highest cost under a Postgres lock, then settles it. The SDK never retries, because each attempt can be charged. Costs are whole billionths of a dollar. The local and production databases keep separate totals; the Console's $5 limit covers both. API tests use `FakeClaude`.
- **Match evaluation:** the code is in `apps/api/src/eval` and the data in `eval/`, with the same files for the user's own CV in `private/`. It runs `rankOffers`, the app's own query, on saved embeddings in the `app_eval` database, which is reset on every run. `eval` stops when the CVs, `offerText` or the embedding model have changed since the data was saved: run `eval:pools`. Offer text must never be saved in `eval/`, because of Himalayas' terms.
- **Daily import:** `.github/workflows/ingest.yml` writes to the production database, using the `DATABASE_URL` and `VOYAGE_API_KEY` secrets of the GitHub repository. `purge.yml` uses the first one too, every hour.
- **Same origin:** the browser only calls `/api`, proxied by Vite locally and by Vercel in production, so there is no CORS setup.
- **Hosting:** `render.yaml` and the root `Dockerfile` define the API and Redis, `apps/web/vercel.json` the site and its proxy. The container runs migrations before it starts the API. Render's free API sleeps after 15 idle minutes, so nothing in the web app may poll it forever.

**Test isolation:** unit tests are `*.spec.ts` files beside the code, API tests are in `apps/api/test` and browser tests in `e2e`. API tests use the `app_test` database; browser tests use `app_e2e` on ports 3100 and 5174, so both can run alongside `npm run dev`. Both databases are reset on every run, and `e2e/seed.ts` then adds invented offers for the browser tests. API test files share one database and run one after another.
