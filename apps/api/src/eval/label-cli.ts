import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { json } from 'node:stream/consumers';
import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';
import { offers } from '../db/schema.js';
import { parseDatabaseEnv } from '../env.js';
import { readCvs, readLabels, readPools, SETS, writeLabels, type SetName } from './eval-data.js';

const PORT = 3200;
const HOST = `localhost:${PORT}`;
const page = join(import.meta.dirname, '../../../../eval/label.html');

const labelSchema = z.object({
  set: z.enum(SETS),
  cv: z.string(),
  id: z.string(),
  good: z.boolean(),
});

const hash = (text: string) => createHash('sha256').update(text).digest('hex');

async function loadSet(set: SetName, pool: pg.Pool) {
  const pools = readPools(set);
  const labels = readLabels(set);
  const cvs = (await readCvs(set)).filter(({ name }) => pools[name]);
  const ids = cvs.flatMap(({ name }) => pools[name]!.offers.map(({ id }) => id));
  const rows = await drizzle(pool)
    .select({
      id: offers.externalId,
      title: offers.title,
      company: offers.company,
      description: offers.description,
    })
    .from(offers)
    .where(inArray(offers.externalId, ids));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return cvs.map(({ name, text }) => ({
    set,
    name,
    text,
    offers: pools[name]!.offers.map(({ id }) => {
      const offer = byId.get(id);
      if (!offer) throw new Error(`Not in the database: ${id}`);
      return { ...offer, good: labels[name]?.[id] ?? null };
    })
      // Mixed, but the same on every visit.
      .sort((a, b) => hash(name + a.id).localeCompare(hash(name + b.id))),
  }));
}

async function answer(request: IncomingMessage, response: ServerResponse, pool: pg.Pool) {
  // Other websites can reach this port too, and the page contains the user's CV.
  if (request.headers.host !== HOST) return response.writeHead(403).end();
  const route = `${request.method} ${request.url}`;
  if (route === 'GET /') {
    return response.setHeader('Content-Type', 'text/html; charset=utf-8').end(readFileSync(page));
  }
  if (route === 'GET /cvs') {
    const sets = await Promise.all(SETS.map((set) => loadSet(set, pool)));
    return response.setHeader('Content-Type', 'application/json').end(JSON.stringify(sets.flat()));
  }
  if (route === 'POST /labels') {
    if (request.headers['content-type'] !== 'application/json') {
      return response.writeHead(415).end();
    }
    const { set, cv, id, good } = labelSchema.parse(await json(request));
    if (!readPools(set)[cv]?.offers.some((offer) => offer.id === id)) {
      return response.writeHead(404).end();
    }
    const labels = readLabels(set);
    writeLabels(set, { ...labels, [cv]: { ...labels[cv], [id]: good } });
    return response.writeHead(204).end();
  }
  return response.writeHead(404).end();
}

const pool = new pg.Pool({ connectionString: parseDatabaseEnv(process.env).DATABASE_URL });
createServer((request, response) => {
  answer(request, response, pool).catch((error: Error) => {
    console.error(error.message);
    response.writeHead(500).end();
  });
}).listen(PORT, 'localhost', () =>
  console.log(`Open http://${HOST} to label. Ctrl+C stops it; every label is saved at once.`),
);
