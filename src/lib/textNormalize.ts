const LOWERCASE_WORDS = new Set(['dan', 'di', 'ke', 'dari', 'of', 'and', 'in', 'the', 'for', 'pada', 'atau']);

/**
 * Formats a Study Program name so only the first letter of each significant word
 * is capitalized (e.g. "INFORMATIKA" -> "Informatika", "TEKNIK INFORMATIKA" -> "Teknik Informatika").
 * Preserves short degree prefixes like "S1", "S2", "D3", "D4" and common connectors.
 */
export function normalizeStudyProgram(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, idx) => {
      if (/^(S[123]|D[1-4]|II|III)$/i.test(word)) {
        return word.toUpperCase();
      }
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) {
        return lower;
      }
      // Handle parenthesized words like (S1) or (AI)
      if (word.startsWith('(') && word.endsWith(')') && word.length > 2) {
        const inner = word.slice(1, -1);
        if (/^(S[123]|D[1-4])$/i.test(inner)) return `(${inner.toUpperCase()})`;
        return `(${inner.charAt(0).toUpperCase()}${inner.slice(1).toLowerCase()})`;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Ensures standalone all-caps "INFORMATIKA" appears as "Informatika"
 * while leaving university/faculty official phrasing untouched.
 */
export function normalizeProgramWordInText(text: string): string {
  if (!text) return '';
  return text.replace(/\bINFORMATIKA\b/g, 'Informatika');
}
