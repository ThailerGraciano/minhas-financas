import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson, searchParamsToObject } from "@/lib/muse/http";
import { summaryQuerySchema } from "@/lib/muse/schemas";
import { getFinancialSummaryForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const query = summaryQuerySchema.parse(searchParamsToObject(req));
    const data = await getFinancialSummaryForUser(authResult.userId, query);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/summary");
  }
}
