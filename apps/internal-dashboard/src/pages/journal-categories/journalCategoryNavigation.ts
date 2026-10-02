export function journalCategoryListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (!returnTo) return "/journal-categories";

  try {
    const decoded = decodeURIComponent(returnTo);
    if (
      decoded === "/journal-categories" ||
      decoded.startsWith("/journal-categories?")
    )
      return decoded;
  } catch {
    return "/journal-categories";
  }

  return "/journal-categories";
}
