import { getPluggyWebhookSecrets } from "@/lib/open-finance/pluggy-client";
import { handlePluggyWebhookEvent, type PluggyWebhookEventInput } from "@/lib/open-finance/sync-service";
import { after, NextResponse } from "next/server";
import { validateWebhookSignature, WEBHOOK_SIGNATURE_HEADER } from "pluggy-sdk";
import { z } from "zod";

export const pluggyWebhookPayloadSchema = z
  .object({
    event: z.string().min(1),
    eventId: z.string().min(1).optional(),
    id: z.string().min(1).optional(),
    itemId: z.string().min(1).optional(),
    accountId: z.string().min(1).optional(),
    clientUserId: z.string().optional(),
    triggeredBy: z.string().nullable().optional(),
    error: z
      .object({
        code: z.string().optional(),
        message: z.string().optional(),
      })
      .optional(),
  })
  .passthrough();

export interface ProcessWebhookDeps {
  scheduleBackground?: (task: () => Promise<void>) => void;
  processEvent?: (payload: PluggyWebhookEventInput) => Promise<{ handled: boolean; reason?: string }>;
  getSecrets?: () => string[];
  nodeEnv?: string;
}

export async function processPluggyWebhookRequest(
  req: Request,
  deps?: ProcessWebhookDeps,
): Promise<NextResponse> {
  try {
    const rawBody = await req.text();
    const secrets = (deps?.getSecrets ?? getPluggyWebhookSecrets)();
    const env = deps?.nodeEnv ?? process.env.NODE_ENV;

    if (secrets.length > 0) {
      const validation = validateWebhookSignature({
        payload: rawBody,
        header: req.headers.get(WEBHOOK_SIGNATURE_HEADER),
        secrets,
      });

      if (!validation.valid) {
        return NextResponse.json(
          { error: "Assinatura de webhook inválida.", reason: validation.reason },
          { status: 401 },
        );
      }
    } else if (env === "production") {
      return NextResponse.json(
        { error: "PLUGGY_WEBHOOK_SECRET não configurado em produção." },
        { status: 503 },
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
    }

    const parsed = pluggyWebhookPayloadSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Formato de evento de webhook inválido." }, { status: 400 });
    }

    const eventId = parsed.data.eventId ?? parsed.data.id ?? null;

    console.info("[Pluggy Webhook] Received", {
      event: parsed.data.event,
      eventId,
      itemId: parsed.data.itemId ?? null,
    });

    const schedule = deps?.scheduleBackground ?? ((task: () => Promise<void>) => after(task));
    const runEvent = deps?.processEvent ?? handlePluggyWebhookEvent;

    schedule(async () => {
      try {
        await runEvent(parsed.data);
      } catch (err) {
        console.error(
          "[Pluggy Webhook] Async processing failed:",
          {
            event: parsed.data.event,
            eventId,
            itemId: parsed.data.itemId ?? null,
          },
          err,
        );
      }
    });

    // Responde 200 imediatamente (< 5s conforme exigido pela Pluggy)
    return NextResponse.json(
      {
        received: true,
        event: parsed.data.event,
        eventId,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error processing Pluggy webhook:", error);
    return NextResponse.json({ error: "Falha ao processar webhook Open Finance." }, { status: 500 });
  }
}
