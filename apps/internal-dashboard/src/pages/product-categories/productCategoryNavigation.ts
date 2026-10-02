export function productCategoryListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (!returnTo) return "/product-categories";

  try {
    const decoded = decodeURIComponent(returnTo);
    if (
      decoded === "/product-categories" ||
      decoded.startsWith("/product-categories?")
    )
      return decoded;
  } catch {
    return "/product-categories";
  }

  return "/product-categories";
}
