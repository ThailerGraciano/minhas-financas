import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson, parseJsonBody, searchParamsToObject } from "@/lib/muse/http";
import { createMarketReceiptBodySchema, listMarketReceiptsQuerySchema } from "@/lib/muse/schemas";
import { createMarketReceiptForUser, listMarketReceiptsForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const query = listMarketReceiptsQuerySchema.parse(searchParamsToObject(req));
    const data = await listMarketReceiptsForUser(authResult.userId, query);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/market/receipts");
  }
}

export async function POST(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const rawBody = await parseJsonBody(req);
    const body = createMarketReceiptBodySchema.parse(rawBody);
    const result = await createMarketReceiptForUser(authResult.userId, body);
    return museJson(result, result.idempotentReplay ? 200 : 201);
  } catch (error) {
    return handleMuseError(error, "POST /api/muse/market/receipts");
  }
}
