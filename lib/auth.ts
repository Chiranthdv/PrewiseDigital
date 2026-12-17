import type { User } from "@/lib/domain/types";
import { Errors } from "@/lib/errors";
import type { Repository } from "@/lib/repositories/types";

/**
 * Demo authentication: the caller identifies itself with an `x-user-id` header.
 * The ROLE is always looked up server-side from the users table, never trusted
 * from the client. In production, replace this with real auth (e.g. Supabase Auth / JWT).
 */
export async function requireUser(req: Request, repo: Repository): Promise<User> {
  const id = req.headers.get("x-user-id");
  if (!id) throw Errors.unauthenticated();
  const user = await repo.getUser(id);
  if (!user) throw Errors.unauthenticated();
  return user;
}
