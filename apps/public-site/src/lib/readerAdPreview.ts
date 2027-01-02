import "server-only";

/** Explicit fixture-only opt in. Remote/staging/public origins can never
 * enable the design placeholders, even if this variable is accidentally set. */
export function readerAdPreviewEnabled(): boolean {
  if (process.env.NMDC_READER_AD_PREVIEW !== "true") return false;
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_PUBLIC_URL ?? "");
    return ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname);
  } catch {
    return false;
  }
}
