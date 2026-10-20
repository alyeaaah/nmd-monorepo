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
export { useSession } from "./auth/useSession";
export type {
  SessionUser,
  SessionStatus,
  UseSessionOptions,
  UseSessionResult,
} from "./auth/useSession";
export {
  getSessionToken,
  setSessionToken,
  clearSessionToken,
  getCookie,
  setCookie,
  removeCookie,
  SESSION_COOKIE_NAME,
} from "./auth/cookies";
export {
  decryptSessionHandoff,
  encryptSessionHandoff,
} from "./auth/sessionHandoff";
export type { SessionHandoffPayload } from "./auth/sessionHandoff";
export { imageResizerDimension } from "./utils/image";
