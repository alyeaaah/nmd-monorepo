// Public entrypoint of the frontend shared package.

export {
  TopNavbar,
  DEFAULT_TOP_NAV_ITEMS,
  buildDefaultTopNavItems,
} from "./components/TopNavbar";
export type {
  TopNavbarProps,
  TopNavbarItem,
  TopNavbarUser,
} from "./components/TopNavbar";
export { NotFoundPage } from "./components/NotFoundPage";
export type { NotFoundPageProps } from "./components/NotFoundPage";
export { ProductCard } from "./components/ProductCard";
export type { ProductCardProps } from "./components/ProductCard";
export { NewsCard } from "./components/NewsCard";
export type { NewsCardProps } from "./components/NewsCard";
export { PlaceholderImage } from "./components/PlaceholderImage";
export type { PlaceholderImageProps } from "./components/PlaceholderImage";
export { SiteFooter } from "./components/SiteFooter";
export type { SiteFooterProps } from "./components/SiteFooter";
export { Button } from "./components/Button";
export type { ButtonProps } from "./components/Button";

export { IconLogo } from "./assets/icons";
export { antdTheme, antdDarkTheme } from "./theme/antdTheme";
export {
  getCookie,
  setCookie,
  removeCookie,
  hasSessionHint,
  clearSessionHint,
  clearLegacySessionCookies,
  SESSION_HINT_COOKIE,
} from "./auth/cookies";
export { imageResizerDimension } from "./utils/image";
