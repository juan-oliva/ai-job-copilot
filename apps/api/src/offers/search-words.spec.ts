import { searchPatterns } from './search-words.js';

const word = (pattern: string) => `(^|[^[:alnum:]])${pattern}($|[^[:alnum:]])`;

describe('searchPatterns', () => {
  it('returns nothing for a search without words', () => {
    expect(searchPatterns('')).toEqual([]);
    expect(searchPatterns(' - , ')).toEqual([]);
  });

  it('ignores order, case and repeats, so equal searches share a cache entry', () => {
    expect(searchPatterns('React  senior react')).toEqual([word('react'), word('senior')]);
    expect(searchPatterns('senior REACT')).toEqual(searchPatterns('react senior'));
  });

  it('escapes symbols', () => {
    expect(searchPatterns('c++')).toEqual([word('c\\+\\+')]);
    expect(searchPatterns('.*')).toEqual([word('\\.\\*')]);
  });

  it.each(['frontend', 'front-end', 'Front End'])('treats every spelling alike: %s', (q) => {
    expect(searchPatterns(q)).toEqual([word('front[ -]?end')]);
  });
});
