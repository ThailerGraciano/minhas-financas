import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson, parseJsonBody, searchParamsToObject } from "@/lib/muse/http";
import { createTransactionBodySchema, listTransactionsQuerySchema } from "@/lib/muse/schemas";
import { createTransactionForUser, listTransactionsForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const query = listTransactionsQuerySchema.parse(searchParamsToObject(req));
    const data = await listTransactionsForUser(authResult.userId, query);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/transactions");
  }
}

export async function POST(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const rawBody = await parseJsonBody(req);
    const body = createTransactionBodySchema.parse(rawBody);
    const result = await createTransactionForUser(authResult.userId, body);
    return museJson(result, result.idempotentReplay ? 200 : 201);
  } catch (error) {
    return handleMuseError(error, "POST /api/muse/transactions");
  }
}
