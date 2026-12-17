import { requireUser } from "@/lib/auth";
import { getRepository, getService } from "@/lib/container";
import { idParamSchema, transitionSchema } from "@/lib/domain/schemas";
import { handle, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

// POST /api/requests/:id/transition   body: { "action": "submit|approve|reject|cancel" }
export const POST = handle(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req, getRepository());
  const id = idParamSchema.parse((await ctx.params).id);
  const { action } = transitionSchema.parse(await readJson(req));
  return ok(await getService().transition(user, id, action));
});
