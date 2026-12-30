import { setTimeout as delay } from 'node:timers/promises';
import { ClaudeClient, ClaudeError } from './claude-client.js';

const env = { ANTHROPIC_API_KEY: 'key', ANTHROPIC_BASE_URL: 'http://localhost:1' };
const request = {
  model: 'claude-haiku-5-5' as const,
  maxTokens: 100,
  effort: 'low' as const,
  messages: [{ role: 'user' as const, content: 'My CV' }],
};

async function sendTo(answer: (signal: AbortSignal) => Promise<Response>, timeout = 1000) {
  const sent: string[] = [];
  const fetch = (_: unknown, init?: RequestInit) => {
    sent.push(init?.body as string);
    return answer(init!.signal!);
  };
  const client = new ClaudeClient(env, { fetch, timeout });
  const result: unknown = await client.send(request).catch((error: unknown) => error);
  return { sent, result };
}

const refuse = (status: number) => () =>
  Promise.resolve(
    Response.json({ type: 'error', error: { type: 'api_error', message: 'My CV' } }, { status }),
  );

describe('ClaudeClient', () => {
  it('sends the model, limit and effort, and returns the answer', async () => {
    const { sent, result } = await sendTo(() => Promise.resolve(Response.json({ id: 'msg_1' })));
    expect(result).toMatchObject({ id: 'msg_1' });
    expect(JSON.parse(sent[0]!)).toEqual({
      model: 'claude-haiku-5-5',
      max_tokens: 100,
      output_config: { effort: 'low' },
      messages: request.messages,
    });
  });

  it.each([
    [400, true],
    [401, true],
    [429, true],
    [529, true],
    [408, false],
    [500, false],
    [504, false],
  ])('sends once and hides the message after a %i (free: %s)', async (status, isFree) => {
    const { sent, result } = await sendTo(refuse(status));
    expect(sent).toHaveLength(1);
    expect(result).toBeInstanceOf(ClaudeError);
    expect(result).toMatchObject({ isFree });
    expect((result as Error).message).toContain(String(status));
    expect((result as Error).message).not.toContain('My CV');
  });

  it('may be charged after a dropped connection or a timeout', async () => {
    const dropped = await sendTo(() => Promise.reject(new TypeError('fetch failed')));
    expect(dropped.sent).toHaveLength(1);
    expect(dropped.result).toMatchObject({ isFree: false });

    const late = await sendTo((signal) => delay(500, Response.json({}), { signal }), 20);
    expect(late.sent).toHaveLength(1);
    expect(late.result).toMatchObject({ isFree: false });
    expect((late.result as Error).message).toContain('APIConnectionTimeoutError');
  });
});
