import { isInEu, isOpenToTargetCountries, mapCountries } from './country-map.js';

describe('mapCountries', () => {
  it('maps names to sorted codes without repeats', () => {
    expect(mapCountries(['United States', 'Spain', 'Czechia', 'Czech Republic'])).toEqual({
      codes: ['CZ', 'ES', 'US'],
      unknown: [],
    });
  });

  it.each([
    ['United Kingdom', 'GB'],
    ['France', 'FR'],
    ['Germany', 'DE'],
    ['Turkey', 'TR'],
    ['Türkiye', 'TR'],
    ['Bosnia and Herzegovina', 'BA'],
    ['Saint Lucia', 'LC'],
    ["Côte d'Ivoire", 'CI'],
    ['Congo, The Democratic Republic of the', 'CD'],
    ['Saint Vincent and the Grenadines', 'VC'],
    ['Kosovo', 'XK'],
    ['Sao Tome and Principe', 'ST'],
  ])('knows %s', (name, code) => {
    expect(mapCountries([name])).toEqual({ codes: [code], unknown: [] });
  });

  it('reports unknown names and keeps the rest', () => {
    expect(mapCountries(['Atlantis', 'Spain', 'European Union'])).toEqual({
      codes: ['ES'],
      unknown: ['Atlantis', 'European Union'],
    });
  });

  it('treats no restriction as open everywhere', () => {
    expect(mapCountries([])).toEqual({ codes: [], unknown: [] });
    expect(isOpenToTargetCountries([])).toBe(true);
  });

  it('targets the EU and the US only', () => {
    expect(isOpenToTargetCountries(['BR', 'PT'])).toBe(true);
    expect(isOpenToTargetCountries(['US'])).toBe(true);
    expect(isOpenToTargetCountries(['BR', 'GB'])).toBe(false);
    expect([isInEu('ES'), isInEu('US')]).toEqual([true, false]);
  });
});
