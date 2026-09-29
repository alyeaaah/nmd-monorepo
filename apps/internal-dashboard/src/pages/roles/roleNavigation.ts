export function roleListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (!returnTo) return "/roles";

  try {
    const decoded = decodeURIComponent(returnTo);
    if (decoded === "/roles" || decoded.startsWith("/roles?")) return decoded;
  } catch {
    return "/roles";
  }

  return "/roles";
}
