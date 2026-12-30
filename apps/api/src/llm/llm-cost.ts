export const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'] as const;
export type Model = (typeof MODELS)[number];

export const NANODOLLARS = 1_000_000_000;

/** Billionths of a dollar per token. 100 is $0.10 per million tokens. */
const PRICES: Record<Model, { input: number; output: number }> = {
  'claude-haiku-5-5': { input: 100, output: 500 },
  'claude-sonnet-5-6': { input: 2000, output: 10_000 },
  'claude-opus-5-6': { input: 4000, output: 20_000 },
};

/** Haiku charges more for the whole request when its prompt is long. */
const LONG_PROMPT_TOKENS = 100_000;
const LONG_HAIKU = { input: 500, output: 2500 };

/** In billionths of a dollar. Prompt caching has other prices, and the app doesn't use it. */
export function costOf(model: Model, inputTokens: number, outputTokens: number): number {
  const isLongHaiku = model === 'claude-haiku-5-5' && inputTokens > LONG_PROMPT_TOKENS;
  const price = isLongHaiku ? LONG_HAIKU : PRICES[model];
  return inputTokens * price.input + outputTokens * price.output;
}

/** For what the API adds around the text, such as its instructions for citations. */
const EXTRA_INPUT_TOKENS = 2000;

/** The most a call can cost, counting every byte of the prompt as a token. */
export function highestCost(model: Model, prompt: unknown, maxOutputTokens: number): number {
  const bytes = Buffer.byteLength(JSON.stringify(prompt));
  return costOf(model, bytes + EXTRA_INPUT_TOKENS, maxOutputTokens);
}

export function formatCost(nanodollars: number): string {
  return `$${(nanodollars / NANODOLLARS).toFixed(6)}`;
}
