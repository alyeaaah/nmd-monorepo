// Public entrypoint of the Design System package.
// Boundary rule: only export presentational components + theme tokens here.
// Never export hooks that fetch data, call APIs, or depend on a specific app's router.

export { TopNavbar } from "./components/TopNavbar";
export type { TopNavbarProps, TopNavbarItem, TopNavbarUser } from "./components/TopNavbar";

export { antdTheme, antdDarkTheme } from "./theme/antdTheme";
