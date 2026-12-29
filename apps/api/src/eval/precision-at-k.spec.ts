import { precisionAtK } from './precision-at-k.js';

/** Each entry is a score, with a + when the offer is good. */
const offers = (...list: string[]) =>
  list.map((entry) => ({ score: parseFloat(entry), good: entry.endsWith('+') }));

describe('precisionAtK', () => {
  it('counts the good offers among the five with the highest scores', () => {
    expect(precisionAtK(offers('9+', '8', '7+', '6+', '5', '4+', '3+'), 5)).toBe(3 / 5);
  });

  it('goes by score, whatever the order of the list', () => {
    expect(precisionAtK(offers('1+', '2', '9+', '8+', '7+', '6+', '5+'), 5)).toBe(1);
  });

  it('averages a tie across the cut over its possible orders', () => {
    // One place left for two offers, one of them good.
    expect(precisionAtK(offers('9+', '8+', '7', '6', '5+', '5'), 5)).toBe(2.5 / 5);
    expect(precisionAtK(offers('9+', '8+', '7', '6', '5', '5+'), 5)).toBe(2.5 / 5);
  });

  it('gives a ranking that ties everything the share of good offers', () => {
    expect(precisionAtK(offers('0+', '0', '0', '0+', '0', '0', '0', '0'), 5)).toBeCloseTo(2 / 8);
  });

  it('is not affected by ties inside the top five', () => {
    expect(precisionAtK(offers('9+', '9', '9+', '8', '8+', '1+'), 5)).toBe(3 / 5);
  });

  it('still divides by five when fewer than five offers are good', () => {
    expect(precisionAtK(offers('9+', '8+', '7+', '6', '5', '4'), 5)).toBe(3 / 5);
    expect(precisionAtK(offers('9', '8', '7', '6', '5', '4'), 5)).toBe(0);
  });

  it('still divides by five when the list is shorter than five', () => {
    expect(precisionAtK(offers('9+', '8+'), 5)).toBe(2 / 5);
  });
});
