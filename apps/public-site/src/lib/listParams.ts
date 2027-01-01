/**
 * Normalises user-controlled list query params before they reach the API, so
 * a hand-edited URL (?categoryId=abc, a 300-character ?q=) renders an empty
 * or unfiltered list instead of failing the API validation with a 500.
 */
export const SEARCH_MAX_LENGTH = 128;

export function listSearchParam(value: string | string[] | undefined) {
  const trimmed = typeof value === "string" ? value.trim() : undefined;
  return trimmed ? trimmed.slice(0, SEARCH_MAX_LENGTH) : undefined;
}

export function listIdParam(value: string | string[] | undefined) {
  const trimmed = typeof value === "string" ? value.trim() : undefined;
  return trimmed && /^\d{1,18}$/.test(trimmed) ? trimmed : undefined;
}
