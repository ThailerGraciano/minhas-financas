import { authenticateMuseRequest } from "@/lib/muse/auth";
import { describe, expect, it } from "vitest";

const VALID_USER_ID = "123e4567-e89b-12d3-a456-426614174000";
const VALID_API_KEY = "muse_secret_token_test_123456";

describe("muse auth", () => {
  it("returns 503 when MUSE_API_KEY or MUSE_USER_ID is missing or invalid", async () => {
    const req = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: `Bearer ${VALID_API_KEY}` },
    });

    const missingKey = authenticateMuseRequest(req, { apiKey: "", userId: VALID_USER_ID });
    expect(missingKey.ok).toBe(false);
    if (!missingKey.ok) expect(missingKey.response.status).toBe(503);

    const missingUser = authenticateMuseRequest(req, { apiKey: VALID_API_KEY, userId: "" });
    expect(missingUser.ok).toBe(false);
    if (!missingUser.ok) expect(missingUser.response.status).toBe(503);

    const invalidUser = authenticateMuseRequest(req, { apiKey: VALID_API_KEY, userId: "not-a-uuid" });
    expect(invalidUser.ok).toBe(false);
    if (!invalidUser.ok) expect(invalidUser.response.status).toBe(503);
  });

  it("returns 401 for missing header, wrong scheme, wrong token, or different-length token", () => {
    const config = { apiKey: VALID_API_KEY, userId: VALID_USER_ID };

    const missingHeader = new Request("https://example.com/api/muse/accounts");
    const missingRes = authenticateMuseRequest(missingHeader, config);
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) expect(missingRes.response.status).toBe(401);

    const wrongScheme = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: `Basic ${VALID_API_KEY}` },
    });
    const wrongSchemeRes = authenticateMuseRequest(wrongScheme, config);
    expect(wrongSchemeRes.ok).toBe(false);
    if (!wrongSchemeRes.ok) expect(wrongSchemeRes.response.status).toBe(401);

    const wrongToken = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: "Bearer muse_secret_token_test_000000" },
    });
    const wrongTokenRes = authenticateMuseRequest(wrongToken, config);
    expect(wrongTokenRes.ok).toBe(false);
    if (!wrongTokenRes.ok) expect(wrongTokenRes.response.status).toBe(401);

    const shortToken = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: "Bearer short" },
    });
    const shortTokenRes = authenticateMuseRequest(shortToken, config);
    expect(shortTokenRes.ok).toBe(false);
    if (!shortTokenRes.ok) expect(shortTokenRes.response.status).toBe(401);
  });

  it("authenticates valid Bearer (case-insensitive) and X-API-Key headers", () => {
    const config = { apiKey: VALID_API_KEY, userId: VALID_USER_ID };

    const bearerReq = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: `Bearer ${VALID_API_KEY}` },
    });
    const bearerRes = authenticateMuseRequest(bearerReq, config);
    expect(bearerRes).toEqual({ ok: true, userId: VALID_USER_ID });

    const lowerBearerReq = new Request("https://example.com/api/muse/accounts", {
      headers: { Authorization: `bearer   ${VALID_API_KEY}  ` },
    });
    const lowerBearerRes = authenticateMuseRequest(lowerBearerReq, config);
    expect(lowerBearerRes).toEqual({ ok: true, userId: VALID_USER_ID });

    const apiKeyReq = new Request("https://example.com/api/muse/accounts", {
      headers: { "X-API-Key": VALID_API_KEY },
    });
    const apiKeyRes = authenticateMuseRequest(apiKeyReq, config);
    expect(apiKeyRes).toEqual({ ok: true, userId: VALID_USER_ID });
  });
});
