import crypto from "node:crypto";
import { NextResponse } from "next/server";

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MuseAuthConfig {
  apiKey?: string;
  userId?: string;
}

export type MuseAuthResult =
  | {
      ok: true;
      userId: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

function safeCompareSecret(provided: string, expected: string): boolean {
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function extractApiKey(req: Request): string | null {
  const authorization = req.headers.get("authorization");
  if (authorization) {
    const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch) {
      const token = bearerMatch[1].trim();
      return token.length > 0 ? token : null;
    }
  }

  const headerKey = req.headers.get("x-api-key")?.trim();
  return headerKey && headerKey.length > 0 ? headerKey : null;
}

function authErrorResponse(message: string, status: number): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export function authenticateMuseRequest(req: Request, config?: MuseAuthConfig): MuseAuthResult {
  const expectedApiKey = (config?.apiKey ?? process.env.MUSE_API_KEY)?.trim();
  const configuredUserId = (config?.userId ?? process.env.MUSE_USER_ID)?.trim();

  if (!expectedApiKey || !configuredUserId || !UUID_REGEX.test(configuredUserId)) {
    return {
      ok: false,
      response: authErrorResponse(
        "Integração Muse não configurada no servidor. Defina MUSE_API_KEY e MUSE_USER_ID (UUID válido).",
        503,
      ),
    };
  }

  const providedToken = extractApiKey(req);
  if (!providedToken || !safeCompareSecret(providedToken, expectedApiKey)) {
    return {
      ok: false,
      response: authErrorResponse("Não autorizado.", 401),
    };
  }

  return {
    ok: true,
    userId: configuredUserId,
  };
}
