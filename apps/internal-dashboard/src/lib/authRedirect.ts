import type { Location } from "react-router-dom";
import { env } from "../config/env";

export function localDashboardReturnPath(location: Pick<Location, "pathname" | "search" | "hash">) {
  const path = location.pathname === "/" ? "" : location.pathname;
  return `/dashboard${path}${location.search}${location.hash}`;
}

export function publicLoginUrl(next?: string) {
  const loginUrl = new URL("/auth/login", env.PUBLIC_URL);
  if (next) loginUrl.searchParams.set("next", next);
  return loginUrl.toString();
}

export function redirectToPublicLogin(next?: string) {
  window.location.replace(publicLoginUrl(next));
}
