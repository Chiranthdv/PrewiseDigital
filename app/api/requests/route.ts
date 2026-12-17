import { requireUser } from "@/lib/auth";
import { getRepository, getService } from "@/lib/container";
import { createRequestSchema, listQuerySchema } from "@/lib/domain/schemas";
import { handle, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (req) => {
  const user = await requireUser(req, getRepository());
  const { searchParams } = new URL(req.url);
  const { status } = listQuerySchema.parse({ status: searchParams.get("status") ?? undefined });
  return ok(await getService().list(user, status));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req, getRepository());
  const input = createRequestSchema.parse(await readJson(req));
  return ok(await getService().create(user, input), 201);
});
