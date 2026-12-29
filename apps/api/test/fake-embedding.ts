/** Texts that share more words get closer vectors. */
export function fakeEmbedding(text: string): number[] {
  // Never all zeros, because cosine distance to a zero vector isn't a number.
  const vector = [0.1, ...Array.from({ length: 1023 }, () => 0)];
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) % 1023;
    vector[hash + 1]! += 1;
  }
  return vector;
}
