import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { verifyGoogleAccessToken } from "@/src/server/auth/google";
import { createSessionToken, verifySessionToken } from "@/src/server/auth/session";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin } from "@/src/server/http/request";
import { escapeHtml } from "@/src/server/services/email.service";

beforeAll(() => {
  process.env.SESSION_SECRET = "unit-test-secret-unit-test-secret-123456";
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "my-client";
});
afterEach(() => vi.unstubAllGlobals());

describe("session token", () => {
  it("round-trips", () => {
    expect(verifySessionToken(createSessionToken("a@b.com"))).toBe("a@b.com");
  });
  it("rejects tampered, expired and malformed tokens", () => {
    const [, signature] = createSessionToken("a@b.com").split(".");
    const forged = Buffer.from('{"email":"admin@b.com","exp":9999999999}').toString("base64url");
    expect(verifySessionToken(`${forged}.${signature}`)).toBeNull();
    expect(verifySessionToken(createSessionToken("a@b.com", -1))).toBeNull();
    expect(verifySessionToken("junk")).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();
  });
});

describe("Google token verification", () => {
  const reply = (body: object, ok = true) =>
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  const good = { aud: "my-client", email: "User@Example.com", email_verified: "true" };

  it("accepts a verified token issued to this client", async () => {
    reply(good);
    await expect(verifyGoogleAccessToken("t")).resolves.toBe("user@example.com");
  });
  it.each([
    ["another app's token", { ...good, aud: "someone-else" }, true],
    ["unverified email", { ...good, email_verified: "false" }, true],
    ["invalid token", {}, false],
  ])("rejects %s", async (_name, body, ok) => {
    reply(body, ok);
    await expect(verifyGoogleAccessToken("t")).rejects.toMatchObject({ status: 401 });
  });
});

describe("request guards", () => {
  const req = (headers: Record<string, string>) => new Request("http://site.test/x", { headers });
  it("blocks cross-origin, allows same-origin and non-browser calls", () => {
    expect(() => assertSameOrigin(req({ host: "site.test", origin: "https://evil.test" }))).toThrow();
    expect(() => assertSameOrigin(req({ host: "site.test", origin: "null" }))).toThrow();
    expect(() => assertSameOrigin(req({ host: "site.test", origin: "http://site.test" }))).not.toThrow();
    expect(() => assertSameOrigin(req({ host: "site.test" }))).not.toThrow();
  });
  it("rate limits after the threshold", () => {
    rateLimit("k", 2, 1000);
    rateLimit("k", 2, 1000);
    expect(() => rateLimit("k", 2, 1000)).toThrow(/Too many/);
  });
});

describe("input safety", () => {
  it("escapes HTML in emails", () => {
    expect(escapeHtml('<a href="x">&</a>')).not.toMatch(/[<>"]/);
  });
});
