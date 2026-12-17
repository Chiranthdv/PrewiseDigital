import { requireUser } from "@/lib/auth";
import { getRepository, getService } from "@/lib/container";
import { idParamSchema } from "@/lib/domain/schemas";
import { handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req, getRepository());
  const id = idParamSchema.parse((await ctx.params).id);
  return ok(await getService().get(user, id));
});
