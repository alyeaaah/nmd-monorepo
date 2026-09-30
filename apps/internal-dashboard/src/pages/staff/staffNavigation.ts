export function staffListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (returnTo?.startsWith("/users")) return returnTo;
  return "/users";
}
