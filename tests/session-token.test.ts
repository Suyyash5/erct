import { describe, expect, it } from "vitest";
import { signSessionToken, verifySessionToken } from "../src/lib/session-token";
import { verifySessionTokenEdge } from "../src/lib/session-token-edge";

describe("Session token signing and Edge Web Crypto verification", () => {
  it("verifies signed tokens identically in Node and Edge Web Crypto", async () => {
    const token = signSessionToken({ userId: "user_123", role: "STUDENT" });

    const nodePayload = verifySessionToken(token);
    const edgePayload = await verifySessionTokenEdge(token);

    expect(nodePayload).not.toBeNull();
    expect(edgePayload).not.toBeNull();
    expect(edgePayload?.userId).toBe("user_123");
    expect(edgePayload?.role).toBe("STUDENT");
    expect(edgePayload?.exp).toBe(nodePayload?.exp);
  });

  it("rejects tampered tokens", async () => {
    const token = signSessionToken({ userId: "user_123", role: "STUDENT" });
    const [encoded, sig] = token.split(".");
    const tamperedSig = (sig[0] === "A" ? "B" : "A") + sig.slice(1);

    expect(verifySessionToken(`${encoded}.${tamperedSig}`)).toBeNull();
    expect(await verifySessionTokenEdge(`${encoded}.${tamperedSig}`)).toBeNull();
  });
});
