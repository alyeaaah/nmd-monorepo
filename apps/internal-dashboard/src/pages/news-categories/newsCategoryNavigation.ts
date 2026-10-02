export function newsCategoryListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (!returnTo) return "/news-categories";

  try {
    const decoded = decodeURIComponent(returnTo);
    if (
      decoded === "/news-categories" ||
      decoded.startsWith("/news-categories?")
    )
      return decoded;
  } catch {
    return "/news-categories";
  }

  return "/news-categories";
}
