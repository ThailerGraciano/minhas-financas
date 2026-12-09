import { auth } from "@/auth";
import { db } from "@/db";
import { openFinanceConnections } from "@/db/schema";
import { getPluggyClient, getPluggyWebhookUrl, isPluggyConfigured } from "@/lib/open-finance/pluggy-client";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

const connectTokenBodySchema = z.object({
  itemId: z.string().trim().min(1).optional(),
});

export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    if (!isPluggyConfigured()) {
      return NextResponse.json(
        {
          error: "Credenciais do Pluggy não configuradas. Adicione PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env.local.",
        },
        { status: 503 },
      );
    }

    let itemId: string | undefined;
    const rawBody = await req.text();
    if (rawBody.trim().length > 0) {
      let jsonBody: unknown;
      try {
        jsonBody = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
      }

      const parsed = connectTokenBodySchema.safeParse(jsonBody);
      if (!parsed.success) {
        return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
      }
      itemId = parsed.data.itemId;
    }

    if (itemId) {
      const [ownedConnection] = await db
        .select({ id: openFinanceConnections.id })
        .from(openFinanceConnections)
        .where(and(eq(openFinanceConnections.userId, userId), eq(openFinanceConnections.externalItemId, itemId)))
        .limit(1);

      if (!ownedConnection) {
        return NextResponse.json({ error: "Conexão não encontrada para este usuário." }, { status: 404 });
      }
    }

    const pluggy = getPluggyClient();
    const webhookUrl = getPluggyWebhookUrl();

    const connectToken = await pluggy.createConnectToken(itemId, {
      clientUserId: userId,
      ...(webhookUrl ? { webhookUrl } : {}),
    });

    return NextResponse.json({ accessToken: connectToken.accessToken });
  } catch (error) {
    console.error("Error creating Pluggy connect token:", error);
    return NextResponse.json({ error: "Falha ao gerar token de conexão com o Open Finance." }, { status: 500 });
  }
}
