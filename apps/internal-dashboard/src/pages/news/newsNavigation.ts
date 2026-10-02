export function newsListReturnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/news";
}
