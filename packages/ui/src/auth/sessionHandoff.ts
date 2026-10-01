export type SessionHandoffPayload = {
  issuedAt: number;
  next?: string;
  token: string;
  user: unknown;
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function handoffKey(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSessionHandoff(payload: SessionHandoffPayload, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await handoffKey(secret);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    textEncoder.encode(JSON.stringify(payload))
  );

  return `${base64UrlEncode(iv)}.${base64UrlEncode(new Uint8Array(encrypted))}`;
}

export async function decryptSessionHandoff(value: string, secret: string): Promise<SessionHandoffPayload> {
  const [encodedIv, encodedPayload] = value.split(".");
  if (!encodedIv || !encodedPayload) throw new Error("Invalid session handoff payload.");

  const key = await handoffKey(secret);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlDecode(encodedIv) },
    key,
    base64UrlDecode(encodedPayload)
  );
  const payload = JSON.parse(textDecoder.decode(decrypted)) as Partial<SessionHandoffPayload>;

  if (!payload || typeof payload.token !== "string" || !payload.token) {
    throw new Error("Session handoff did not include a token.");
  }

  return {
    issuedAt: typeof payload.issuedAt === "number" ? payload.issuedAt : Date.now(),
    next: typeof payload.next === "string" ? payload.next : undefined,
    token: payload.token,
    user: payload.user ?? null
  };
}
