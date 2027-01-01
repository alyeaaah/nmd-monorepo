import { clientEnv } from "@/config/env";

// Until #62 provides the shared CMS-controlled setting, keep the public
// catalog fail-closed. The local-only fixture override exercises both
// route states without enabling legacy medicine records in a deployment.
// The public site AND its API must be loopback for that override to work.
const isLoopback = (value: string) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname);

export const SHOW_PRODUCTS =
  process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1" &&
  isLoopback(clientEnv.PUBLIC_URL) &&
  isLoopback(clientEnv.API_URL);
