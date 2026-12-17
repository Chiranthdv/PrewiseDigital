import { getRepository } from "@/lib/container";
import { handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

// Public: lists demo users so the UI can offer a user switcher.
export const GET = handle(async () => ok(await getRepository().listUsers()));
