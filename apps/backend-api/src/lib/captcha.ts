import { env } from "../config/env";

const VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";

type SiteverifyResponse = {
  success?: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  "error-codes"?: string[];
};

/**
 * Server-side reCAPTCHA v3 verification shared by every public form.
 *
 * Fails closed (network error, timeout, wrong action, low score), and logs
 * WHY a token was rejected (never the token itself) so a misconfiguration
 * such as a site/secret key pair mismatch or an unregistered domain shows up
 * in the function logs instead of as a generic 400.
 */
export async function verifyCaptcha(
  token: string,
  expectedAction: string,
  remoteIp?: string,
): Promise<boolean> {
  if (!env.CAPTCHA_ENABLED) return true;
  if (!env.CAPTCHA_SECRET_KEY) {
    logRejection(expectedAction, { reason: "CAPTCHA_SECRET_KEY not set" });
    return false;
  }

  const body = new URLSearchParams({ secret: env.CAPTCHA_SECRET_KEY, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let result: SiteverifyResponse;
  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      logRejection(expectedAction, { reason: `siteverify HTTP ${response.status}` });
      return false;
    }
    result = (await response.json()) as SiteverifyResponse;
  } catch (error) {
    logRejection(expectedAction, {
      reason: "siteverify unreachable",
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }

  const reason =
    result.success !== true
      ? "not successful"
      : result.action !== expectedAction
        ? "action mismatch"
        : typeof result.score !== "number" || result.score < env.CAPTCHA_MIN_SCORE
          ? "score below threshold"
          : null;

  if (reason) {
    logRejection(expectedAction, {
      reason,
      errorCodes: result["error-codes"],
      action: result.action,
      score: result.score,
      minScore: env.CAPTCHA_MIN_SCORE,
      hostname: result.hostname,
    });
    return false;
  }
  return true;
}

function logRejection(expectedAction: string, details: Record<string, unknown>) {
  console.warn(
    JSON.stringify({ level: "warn", message: "captcha rejected", expectedAction, ...details }),
  );
}
