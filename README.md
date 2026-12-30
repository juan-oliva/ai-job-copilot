# AI Job Copilot

Helps developers find remote jobs that fit their CV, and shows why each one fits with exact quotes from the CV and the offer.

**Live site:** https://ai-job-copilot-y1t8.vercel.app

> Work in progress. The site is live first, then features are added one at a time. [SPEC.md](SPEC.md) has the full plan.

The first visit after 15 idle minutes takes about a minute, because the free server has to wake up.

## How it's built

- **Web:** React, Vite and React Query on Vercel, which also proxies `/api` to the API.
- **API:** NestJS in a Docker container on Render, with Redis for caches and counters.
- **Database:** PostgreSQL with pgvector on Neon.
- **Shared:** Zod schemas that both the API and the web app use.
- **Offers:** remote jobs from [Himalayas](https://himalayas.app), imported every day by GitHub Actions.
- **CVs:** the text is taken from a PDF or DOCX in memory, and the file is never stored. The CV belongs to an anonymous session cookie and expires after 24 hours; an hourly GitHub Actions job then erases it.
- **Matching:** Voyage turns the CV and each offer into vectors, and Postgres ranks the offers by cosine similarity.
- **Spending guard:** before each Claude call, its highest possible cost is reserved in Postgres. A call that could pass the daily or monthly limit is never made.
- **Match evaluation:** `npm run eval` checks the ranking against offers labelled by hand, and CI runs it on every change.
- **Tests:** Jest, supertest and Playwright. Render deploys a commit only after they pass on GitHub Actions.

## Does the matching work?

I labelled 100 offers as a good match or not, 20 for each of five CVs, without seeing which method had picked them. This is the average share of good offers in the top five (precision@5):

| CVs                                     | This app | Postgres full-text search |
| --------------------------------------- | -------- | ------------------------- |
| Four invented and my own                | **0.84** | 0.52                      |
| The four invented ones, which CI checks | **0.90** | 0.55                      |

It is a small test with one person's labels, so it is good evidence rather than proof. The invented CVs, labels and embeddings are in [eval/](eval).

## Run it locally

You need Node 22 and Docker.

```sh
npm ci
cp .env.example .env # then add your Voyage and Claude API keys
docker compose up -d --wait
npm run db:migrate
npm run ingest -- --source=himalayas # real offers, takes about 5 minutes
npm run dev
```

Then open http://localhost:5173. To run every check, install the test browser once with `npx playwright install chromium`, then use `npm run verify`.
