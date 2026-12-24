import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_REGEX } from "./auth";

export class MuseHttpError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "MuseHttpError";
    this.status = status;
    this.details = details;
  }
}

export function museJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function parseJsonBody(req: Request): Promise<unknown> {
  const rawBody = await req.text();
  if (rawBody.trim().length === 0) {
    throw new MuseHttpError(400, "Corpo da requisição vazio.");
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    throw new MuseHttpError(400, "Corpo JSON inválido.");
  }
}

export function handleMuseError(error: unknown, contextLabel: string): NextResponse {
  if (error instanceof MuseHttpError) {
    return museJson(
      error.details !== undefined ? { error: error.message, details: error.details } : { error: error.message },
      error.status,
    );
  }

  if (error instanceof z.ZodError) {
    return museJson(
      {
        error: "Dados inválidos.",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      422,
    );
  }

  console.error(`[Muse API] ${contextLabel}:`, error);
  return museJson({ error: "Erro interno no servidor." }, 500);
}

export function safeRevalidatePaths(paths: readonly string[]): void {
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch {
      // Ignore outside of a Next.js request context (e.g. unit tests)
    }
  }
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function toMoneyString(value: number): string {
  return roundCurrency(value).toFixed(2);
}

export function parsePositiveIntParam(raw: string, label: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new MuseHttpError(400, `${label} inválido.`);
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new MuseHttpError(400, `${label} inválido.`);
  }

  return parsed;
}

export function parseUuidParam(raw: string, label: string): string {
  const trimmed = raw.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new MuseHttpError(400, `${label} inválido.`);
  }
  return trimmed;
}

export function buildMuseImportHash(userId: string, idempotencyKey: string): string {
  const digest = crypto.createHash("sha256").update(`${userId}:${idempotencyKey.trim()}`).digest("hex").slice(0, 64);
  return `muse:${digest}`;
}

export function searchParamsToObject(req: Request): Record<string, string> {
  const url = new URL(req.url);
  const params: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    params[key] = value;
  }
  return params;
}

