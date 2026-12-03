import crypto from "crypto";

export const COOKIE_NAME = "erct_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface SessionTokenPayload {
  userId: string;
  role: string;
  exp: number;
}

function getSecret(): string {
  const cfContext = (
    globalThis as unknown as Record<symbol, { env?: { AUTH_SECRET?: string } } | undefined>
  )[Symbol.for("__cloudflare-context__")];
  return (
    cfContext?.env?.AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "erct-portal-dev-secret-change-in-production-2026"
  );
}

export function signSessionToken(payload: Omit<SessionTokenPayload, "exp">): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  try {
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionTokenPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
