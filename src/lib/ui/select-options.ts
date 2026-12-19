import { matches } from "./buildings";

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  hint?: string;
  /** Extra searchable text, e.g. a short code. */
  keywords?: string;
};

export function filterSelectOptions<T extends string>(
  options: SelectOption<T>[],
  query: string,
) {
  return options.filter(({ label, hint, keywords }) =>
    matches(query, label, hint, keywords),
  );
}

export function toggleSelectValue<T extends string>(selected: T[], value: T) {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}
