import { authenticateMuseRequest } from "@/lib/muse/auth";
import { handleMuseError, museJson, parseUuidParam } from "@/lib/muse/http";
import { deleteMarketReceiptForUser, getMarketReceiptByIdForUser } from "@/lib/muse/service";

export const dynamic = "force-dynamic";

interface RouteParamsContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, context: RouteParamsContext) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const { id } = await context.params;
    const receiptId = parseUuidParam(id, "ID do cupom");
    const data = await getMarketReceiptByIdForUser(authResult.userId, receiptId);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/market/receipts/[id]");
  }
}

export async function DELETE(req: Request, context: RouteParamsContext) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const { id } = await context.params;
    const receiptId = parseUuidParam(id, "ID do cupom");
    const data = await deleteMarketReceiptForUser(authResult.userId, receiptId);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "DELETE /api/muse/market/receipts/[id]");
  }
}
