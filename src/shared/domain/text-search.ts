/** Pure text matching for user-facing search. Never used for identifiers or exact filters. */
export function normalizeSearchText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function searchTerms(value: string): readonly string[] {
  const clean = normalizeSearchText(value).trim();
  return clean ? [...new Set(clean.split(/\s+/u))] : [];
}

export function matchesNormalizedSearch(text: string, terms: readonly string[]): boolean {
  return terms.every((term) => text.includes(term));
}

/** All terms must occur in the same record; they may occur in different fields. */
export function matchesSearchFields(fields: readonly string[], terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  if (terms.length === 1) {
    const term = terms[0]!;
    return fields.some((field) => normalizeSearchText(field).includes(term));
  }
  const remaining = new Set(terms);
  for (const field of fields) {
    if (!field) continue;
    const value = normalizeSearchText(field);
    for (const term of remaining) {
      if (value.includes(term)) remaining.delete(term);
    }
    if (!remaining.size) return true;
  }
  return false;
}
