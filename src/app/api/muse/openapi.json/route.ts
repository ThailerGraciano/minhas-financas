import { museJson } from "@/lib/muse/http";
import { buildMuseOpenApiSpec } from "@/lib/muse/openapi";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return museJson(buildMuseOpenApiSpec(origin), 200);
}
