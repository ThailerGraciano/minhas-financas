import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson, searchParamsToObject } from "@/lib/muse/http";
import { creditCardsQuerySchema } from "@/lib/muse/schemas";
import { listCreditCardsForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const query = creditCardsQuerySchema.parse(searchParamsToObject(req));
    const data = await listCreditCardsForUser(authResult.userId, query.month);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/credit-cards");
  }
}
