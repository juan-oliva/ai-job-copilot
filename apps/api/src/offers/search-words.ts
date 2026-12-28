/** Splits a search into one Postgres regular expression per word. All of them must match. */
export function searchPatterns(q: string): string[] {
  const words = q
    .toLowerCase()
    .replace(/\b(front|back|full)[\s-]?(end|stack)\b/g, '$1$2')
    .split(/[\s,-]+/)
    .filter(Boolean);
  return [...new Set(words)].sort().map(wholeWord);
}

/** Not Postgres's `\y`, which sees no word end after the symbols in C++ and C#. */
function wholeWord(word: string): string {
  const pattern = /^(front|back|full)(end|stack)$/.test(word)
    ? word.replace(/(end|stack)$/, '[ -]?$1')
    : word.replace(/[^\p{L}\p{N}]/gu, '\\$&');
  return `(^|[^[:alnum:]])${pattern}($|[^[:alnum:]])`;
}
