export const COOKIE_NAME = "erct_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface SessionTokenPayload {
  userId: string;
  role: string;
  exp: number;
}

export function getAuthSecret(): string {
  const cfContext = (
    globalThis as unknown as Record<symbol, { env?: { AUTH_SECRET?: string } } | undefined>
  )[Symbol.for("__cloudflare-context__")];
  return (
    cfContext?.env?.AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "erct-portal-dev-secret-change-in-production-2026"
  );
}

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(padLength);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifies a signed ERCT session cookie using Web Crypto so it runs cleanly
 * in Cloudflare Workers / Next.js Edge middleware without Node built-ins.
 */
export async function verifySessionTokenEdge(
  token: string
): Promise<SessionTokenPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(getAuthSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigBytes = decodeBase64UrlToBytes(sig);
    const sigBuffer = new Uint8Array(sigBytes).buffer;
    const dataBuffer = new Uint8Array(encoder.encode(encoded)).buffer;
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      dataBuffer
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(decodeBase64UrlToBytes(encoded));
    const parsed = JSON.parse(payloadJson) as SessionTokenPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
