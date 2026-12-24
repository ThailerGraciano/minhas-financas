import { authenticateMuseRequest } from "@/lib/muse/auth";
import {
  handleMuseError,
  museJson,
  parseJsonBody,
  parsePositiveIntParam,
  searchParamsToObject,
} from "@/lib/muse/http";
import { deleteTransactionQuerySchema, updateTransactionBodySchema } from "@/lib/muse/schemas";
import {
  deleteTransactionForUser,
  getTransactionByIdForUser,
  updateTransactionForUser,
} from "@/lib/muse/service";

export const dynamic = "force-dynamic";

interface RouteParamsContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, context: RouteParamsContext) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const { id } = await context.params;
    const transactionId = parsePositiveIntParam(id, "ID da transação");
    const data = await getTransactionByIdForUser(authResult.userId, transactionId);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "GET /api/muse/transactions/[id]");
  }
}

export async function PATCH(req: Request, context: RouteParamsContext) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const { id } = await context.params;
    const transactionId = parsePositiveIntParam(id, "ID da transação");
    const rawBody = await parseJsonBody(req);
    const body = updateTransactionBodySchema.parse(rawBody);
    const data = await updateTransactionForUser(authResult.userId, transactionId, body);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "PATCH /api/muse/transactions/[id]");
  }
}

export async function DELETE(req: Request, context: RouteParamsContext) {
  const authResult = authenticateMuseRequest(req);
  if (!authResult.ok) return authResult.response;

  try {
    const { id } = await context.params;
    const transactionId = parsePositiveIntParam(id, "ID da transação");
    const query = deleteTransactionQuerySchema.parse(searchParamsToObject(req));
    const data = await deleteTransactionForUser(authResult.userId, transactionId, query.mode);
    return museJson(data, 200);
  } catch (error) {
    return handleMuseError(error, "DELETE /api/muse/transactions/[id]");
  }
}
