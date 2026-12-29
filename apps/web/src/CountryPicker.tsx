import { COUNTRIES, type Country } from '@copilot/shared';
import { countryName, countryNames } from './format';

const options = [...COUNTRIES].sort((a, b) => countryName(a).localeCompare(countryName(b)));

interface Props {
  countries: Country[];
  onChange: (countries: Country[]) => void;
}

export function CountryPicker({ countries, onChange }: Props) {
  const toggle = (country: Country) =>
    onChange(
      countries.includes(country)
        ? countries.filter((code) => code !== country)
        : [...countries, country],
    );
  return (
    <details>
      <summary>Where you can work: {countryNames(countries).join(', ') || 'all countries'}</summary>
      <fieldset>
        <legend>Tick none to see all countries.</legend>
        {options.map((code) => (
          <label key={code}>
            <input
              type="checkbox"
              checked={countries.includes(code)}
              onChange={() => toggle(code)}
            />
            {countryName(code)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
