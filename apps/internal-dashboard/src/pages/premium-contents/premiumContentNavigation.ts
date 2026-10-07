export function premiumContentListReturnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/premium-content";
}
