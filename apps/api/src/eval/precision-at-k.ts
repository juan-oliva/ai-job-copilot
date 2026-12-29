export interface Scored {
  score: number;
  good: boolean;
}

/**
 * The share of the top k that is good. Offers with equal scores have no real order, so a tie across
 * the cut counts as the average over every order it could have.
 */
export function precisionAtK(offers: Scored[], k: number): number {
  const scores = [...new Set(offers.map(({ score }) => score))].sort((a, b) => b - a);
  let free = k;
  let good = 0;
  for (const score of scores) {
    const tied = offers.filter((offer) => offer.score === score);
    const taken = Math.min(free, tied.length);
    good += (taken * tied.filter((offer) => offer.good).length) / tied.length;
    free -= taken;
    if (free === 0) break;
  }
  return good / k;
}
