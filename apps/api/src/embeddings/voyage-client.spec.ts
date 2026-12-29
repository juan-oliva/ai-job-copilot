import { EmbeddingError, VoyageClient } from './voyage-client.js';

const SECRET = 'Ana Example';
const vector = (value: number) => Array.from({ length: 1024 }, () => value);
const answer = (...data: unknown[]) => Response.json({ data });

function setUp(...answers: (Response | Error)[]) {
  const requests: { url: string; init: RequestInit }[] = [];
  const waits: number[] = [];
  const client = new VoyageClient(
    { VOYAGE_API_KEY: 'key', VOYAGE_URL: 'https://voyage.test/v1' },
    {
      attempts: 3,
      retryWaitMs: 100,
      sleep: (ms) => Promise.resolve(waits.push(ms)),
      fetch: (url, init) => {
        requests.push({ url, init });
        const next = answers.shift()!;
        return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
      },
    },
  );
  return { client, requests, waits };
}

describe('VoyageClient', () => {
  it('asks for 1,024 dimensions and keeps the order of the texts', async () => {
    const { client, requests } = setUp(
      answer({ index: 1, embedding: vector(2) }, { index: 0, embedding: vector(1) }),
    );
    expect(await client.embed(['a', 'b'], 'document')).toEqual([vector(1), vector(2)]);
    expect(requests[0]?.url).toBe('https://voyage.test/v1/embeddings');
    expect(requests[0]?.init.headers).toMatchObject({ Authorization: 'Bearer key' });
    expect(JSON.parse(requests[0]?.init.body as string)).toEqual({
      model: 'voyage-4',
      input: ['a', 'b'],
      input_type: 'document',
      output_dimension: 1024,
    });
  });

  it('tries again after a rate limit, a server error or a lost connection', async () => {
    const good = () => answer({ index: 0, embedding: vector(1) });
    const { client, waits } = setUp(new Response('', { status: 429 }), new Error('lost'), good());
    expect(await client.embed(['a'], 'query')).toEqual([vector(1)]);
    expect(waits).toEqual([100, 200]);
    const other = setUp(new Response('', { status: 503 }), good());
    expect(await other.client.embed(['a'], 'query')).toEqual([vector(1)]);
  });

  it('gives up after the last attempt', async () => {
    const { client, requests } = setUp(...[1, 2, 3].map(() => new Response('', { status: 503 })));
    await expect(client.embed(['a'], 'query')).rejects.toThrow('Voyage answered 503');
    expect(requests).toHaveLength(3);
  });

  it.each([
    ['a refused request', () => new Response(SECRET, { status: 400 }), 'Voyage answered 400'],
    ['text instead of JSON', () => new Response(SECRET), 'unexpected answer'],
    ['a missing embedding', () => answer(), 'unexpected answer'],
    ['a short embedding', () => answer({ index: 0, embedding: [1] }), 'unexpected answer'],
  ])('fails at once on %s, without repeating it', async (_name, respond, message) => {
    const { client, requests } = setUp(respond());
    const error = await client.embed([SECRET], 'query').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EmbeddingError);
    expect((error as Error).message).toContain(message);
    expect((error as Error).message).not.toContain(SECRET);
    expect(requests).toHaveLength(1);
  });
});
