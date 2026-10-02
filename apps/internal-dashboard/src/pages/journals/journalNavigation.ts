export function journalListReturnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/journals";
}
