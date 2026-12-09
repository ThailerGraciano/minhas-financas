import { processPluggyWebhookRequest } from "@/lib/open-finance/webhook-handler";

export const maxDuration = 60;

export async function POST(req: Request) {
  return processPluggyWebhookRequest(req);
}
