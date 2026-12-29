import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { extractText } from '../cvs/extract-text.js';
import { EMBEDDING_DIMENSIONS } from '../db/schema.js';
import { offerText } from '../embeddings/embed-offers.js';
import { EMBEDDING_MODEL } from '../embeddings/voyage-client.js';
import { keywordTerms } from './keyword-search.js';

const ROOT = join(import.meta.dirname, '../../../..');

export const POOL_SIZE = 20;

/** Base64 of 32-bit floats, which is what Postgres stores, at a quarter of the size of JSON. */
const embeddingSchema = z.base64().transform((text) => {
  const bytes = Buffer.from(text, 'base64');
  return Array.from({ length: bytes.length / 4 }, (_, index) => bytes.readFloatLE(index * 4));
});

const poolSchema = z.object({
  fingerprint: z.string(),
  embedding: embeddingSchema,
  offers: z
    .array(z.object({ id: z.string(), keywords: z.string(), embedding: embeddingSchema }))
    .length(POOL_SIZE),
});
const poolsSchema = z.record(z.string(), poolSchema);
const labelsSchema = z.record(z.string(), z.record(z.string(), z.boolean()));
const titlesSchema = z.record(z.string(), z.array(z.string()).min(1));

export type Pool = z.infer<typeof poolSchema>;
export type Labels = z.infer<typeof labelsSchema>;

/** `eval` is published. `private` holds the user's own CV and is ignored by git. */
export const SETS = ['eval', 'private'] as const;
export type SetName = (typeof SETS)[number];

export interface EvalCv {
  set: SetName;
  name: string;
  text: string;
  terms: string[];
}

export async function readCvs(set: SetName): Promise<EvalCv[]> {
  const titles = titlesSchema.parse(readJson(set, 'titles.json'));
  return Promise.all(
    Object.entries(titles).map(async ([name, list]) => {
      const text = await readCvText(set, name);
      return { set, name, text, terms: keywordTerms(text, list) };
    }),
  );
}

async function readCvText(set: SetName, name: string): Promise<string> {
  if (set === 'eval') return readFileSync(join(ROOT, `eval/cvs/${name}.txt`), 'utf8').trim();
  const file = ['cv.pdf', 'cv.docx'].map((file) => join(ROOT, set, file)).find(existsSync);
  if (!file) throw new Error('Put your CV in private/ as cv.pdf or cv.docx.');
  return extractText(readFileSync(file));
}

export const readPools = (set: SetName) => poolsSchema.parse(readJson(set, 'pools.json'));
export const readLabels = (set: SetName) => labelsSchema.parse(readJson(set, 'labels.json'));

export function writePools(set: SetName, pools: Record<string, Pool>) {
  const encoded = Object.entries(pools).map(([name, pool]) => [
    name,
    {
      ...pool,
      embedding: encode(pool.embedding),
      offers: pool.offers.map((offer) => ({ ...offer, embedding: encode(offer.embedding) })),
    },
  ]);
  writeJson(set, 'pools.json', Object.fromEntries(encoded));
}

export const writeLabels = (set: SetName, labels: Labels) => writeJson(set, 'labels.json', labels);

/** Changes when the saved embeddings and keywords no longer match what the app would produce. */
export function fingerprint(cv: EvalCv): string {
  const sample = offerText({ title: 'Title', skills: ['Skill', 'Other'], description: 'Text' });
  const inputs = [EMBEDDING_MODEL, EMBEDDING_DIMENSIONS, sample, cv.text, cv.terms];
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
}

export const hasPools = (set: SetName) => existsSync(join(ROOT, set, 'pools.json'));

function encode(embedding: number[]): string {
  return Buffer.from(Float32Array.from(embedding).buffer).toString('base64');
}

function readJson(set: SetName, file: string): unknown {
  const path = join(ROOT, set, file);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

/** Through a second file, so stopping halfway can't lose the labels. */
function writeJson(set: SetName, file: string, data: unknown) {
  const path = join(ROOT, set, file);
  writeFileSync(`${path}.tmp`, `${JSON.stringify(data, null, 1)}\n`);
  renameSync(`${path}.tmp`, path);
}
