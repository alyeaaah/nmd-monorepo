export function productListReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  if (returnTo?.startsWith("/products")) return returnTo;
  return "/products";
}
