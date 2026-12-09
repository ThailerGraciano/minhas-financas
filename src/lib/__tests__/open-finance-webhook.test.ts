import { type PluggyWebhookEventInput } from "@/lib/open-finance/sync-service";
import { processPluggyWebhookRequest } from "@/lib/open-finance/webhook-handler";
import crypto from "node:crypto";
import { WEBHOOK_SIGNATURE_HEADER } from "pluggy-sdk";
import { describe, expect, it } from "vitest";

function signPluggyPayload(rawBody: string, secret: string, timestampSeconds = Math.floor(Date.now() / 1000)): string {
  const signature = crypto.createHmac("sha256", secret).update(`${timestampSeconds}.${rawBody}`).digest("hex");
  return `t=${timestampSeconds},v1=${signature}`;
}

describe("open-finance webhook processor", () => {
  const secret = "whsec_test_secret_123";

  it("rejects requests with missing or invalid X-Pluggy-Signature when secret is configured", async () => {
    const body = JSON.stringify({ event: "item/updated", eventId: "evt-1", itemId: "item-1" });

    const missingHeaderReq = new Request("https://example.com/api/webhooks/pluggy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    const missingRes = await processPluggyWebhookRequest(missingHeaderReq, {
      getSecrets: () => [secret],
      nodeEnv: "production",
      scheduleBackground: () => {},
      processEvent: async () => ({ handled: true }),
    });
    expect(missingRes.status).toBe(401);

    const wrongSigReq = new Request("https://example.com/api/webhooks/pluggy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [WEBHOOK_SIGNATURE_HEADER]: signPluggyPayload(body, "whsec_wrong_secret"),
      },
      body,
    });

    const wrongRes = await processPluggyWebhookRequest(wrongSigReq, {
      getSecrets: () => [secret],
      nodeEnv: "production",
      scheduleBackground: () => {},
      processEvent: async () => ({ handled: true }),
    });
    expect(wrongRes.status).toBe(401);
  });

  it("returns 503 in production when PLUGGY_WEBHOOK_SECRET is not configured", async () => {
    const body = JSON.stringify({ event: "item/created", eventId: "evt-2", itemId: "item-2" });
    const req = new Request("https://example.com/api/webhooks/pluggy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    const res = await processPluggyWebhookRequest(req, {
      getSecrets: () => [],
      nodeEnv: "production",
      scheduleBackground: () => {},
      processEvent: async () => ({ handled: true }),
    });
    expect(res.status).toBe(503);
  });

  it("rejects malformed JSON and missing event field with 400", async () => {
    const badJson = "{invalid-json";
    const badJsonReq = new Request("https://example.com/api/webhooks/pluggy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [WEBHOOK_SIGNATURE_HEADER]: signPluggyPayload(badJson, secret),
      },
      body: badJson,
    });

    const badJsonRes = await processPluggyWebhookRequest(badJsonReq, {
      getSecrets: () => [secret],
      nodeEnv: "production",
      scheduleBackground: () => {},
      processEvent: async () => ({ handled: true }),
    });
    expect(badJsonRes.status).toBe(400);

    const missingEvent = JSON.stringify({ itemId: "item-1" });
    const missingEventReq = new Request("https://example.com/api/webhooks/pluggy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [WEBHOOK_SIGNATURE_HEADER]: signPluggyPayload(missingEvent, secret),
      },
      body: missingEvent,
    });

    const missingEventRes = await processPluggyWebhookRequest(missingEventReq, {
      getSecrets: () => [secret],
      nodeEnv: "production",
      scheduleBackground: () => {},
      processEvent: async () => ({ handled: true }),
    });
    expect(missingEventRes.status).toBe(400);
  });

  it("responds 200 immediately without awaiting heavy background sync and forwards item/created, item/updated, and item/error payloads", async () => {
    const payloads = [
      { event: "item/created", eventId: "evt-created", itemId: "item-101" },
      { event: "item/updated", eventId: "evt-updated", itemId: "item-102" },
      {
        event: "item/error",
        eventId: "evt-error",
        itemId: "item-103",
        error: { code: "INVALID_CREDENTIALS", message: "Senha incorreta" },
      },
    ];

    const receivedPayloads: PluggyWebhookEventInput[] = [];
    const backgroundTasks: Array<() => Promise<void>> = [];
    let resolveGate: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      resolveGate = resolve;
    });

    for (const payload of payloads) {
      const rawBody = JSON.stringify(payload);
      const req = new Request("https://example.com/api/webhooks/pluggy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [WEBHOOK_SIGNATURE_HEADER]: signPluggyPayload(rawBody, secret),
        },
        body: rawBody,
      });

      const res = await processPluggyWebhookRequest(req, {
        getSecrets: () => [secret],
        nodeEnv: "production",
        scheduleBackground: (task) => {
          backgroundTasks.push(task);
        },
        processEvent: async (evt) => {
          receivedPayloads.push(evt);
          await gate;
          return { handled: true };
        },
      });

      expect(res.status).toBe(200);
      const resJson = (await res.json()) as { received: boolean; event: string; eventId: string | null };
      expect(resJson).toEqual({
        received: true,
        event: payload.event,
        eventId: payload.eventId,
      });
    }

    expect(backgroundTasks).toHaveLength(3);
    // Still pending behind `gate`, proving HTTP 200 returned before background tasks settled
    const runningPromises = backgroundTasks.map((task) => task());
    expect(receivedPayloads).toHaveLength(3);
    expect(receivedPayloads[0]).toMatchObject({ event: "item/created", itemId: "item-101" });
    expect(receivedPayloads[1]).toMatchObject({ event: "item/updated", itemId: "item-102" });
    expect(receivedPayloads[2]).toMatchObject({
      event: "item/error",
      itemId: "item-103",
      error: { code: "INVALID_CREDENTIALS", message: "Senha incorreta" },
    });

    resolveGate?.();
    await Promise.all(runningPromises);
  });
});
