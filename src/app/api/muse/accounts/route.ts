import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson } from "@/lib/muse/http";
import { listAccountsForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const data = await listAccountsForUser(authResult.userId);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/accounts");
  }
}
