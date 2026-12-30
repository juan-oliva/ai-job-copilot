import { costOf, highestCost, NANODOLLARS } from './llm-cost.js';

describe('costOf', () => {
  it.each([
    ['claude-haiku-5-5', 0.00035],
    ['claude-sonnet-5-6', 0.007],
    ['claude-opus-5-6', 0.014],
  ] as const)('charges %s $%d for 1,000 input and 500 output tokens', (model, dollars) => {
    expect(costOf(model, 1000, 500)).toBe(Math.round(dollars * NANODOLLARS));
  });

  it('charges only Haiku more, above 100,000 input tokens', () => {
    expect(costOf('claude-haiku-5-5', 100_000, 1000)).toBe(100_000 * 100 + 1000 * 500);
    expect(costOf('claude-haiku-5-5', 100_001, 1000)).toBe(100_001 * 500 + 1000 * 2500);
    expect(costOf('claude-sonnet-5-6', 200_000, 0)).toBe(200_000 * 2000);
  });
});

describe('highestCost', () => {
  const model = 'claude-sonnet-5-6';

  it('counts every byte as a token, so accents and emoji count more than once', () => {
    const plain = highestCost(model, 'nino', 0);
    expect(highestCost(model, 'niño', 0) - plain).toBe(costOf(model, 1, 0));
    expect(highestCost(model, 'nin🙂', 0) - plain).toBe(costOf(model, 3, 0));
  });

  it('includes the longest answer allowed', () => {
    const difference = highestCost(model, 'hi', 800) - highestCost(model, 'hi', 0);
    expect(difference).toBe(costOf(model, 0, 800));
  });
});
