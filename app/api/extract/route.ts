import { requireUser } from "@/lib/auth";
import { getRepository } from "@/lib/container";
import { extractSchema } from "@/lib/domain/schemas";
import { Errors } from "@/lib/errors";
import { handle, ok, readJson } from "@/lib/http";
import { extractRequestDraft } from "@/lib/llm/extract";

export const dynamic = "force-dynamic";

// Turns free text into a validated { title, description } draft. Does NOT save anything.
export const POST = handle(async (req) => {
  const user = await requireUser(req, getRepository());
  if (user.role !== "CREATOR") throw Errors.forbidden("Only Creators can draft requests.");
  const { text } = extractSchema.parse(await readJson(req));
  return ok(await extractRequestDraft(text));
});
