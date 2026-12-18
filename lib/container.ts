import { MemoryRepository } from "@/lib/repositories/memory";
import { SupabaseRepository } from "@/lib/repositories/supabase";
import type { Repository } from "@/lib/repositories/types";
import { RequestService } from "@/lib/services/requestService";

// Survive Next.js dev hot-reloads so in-memory data isn't wiped on every edit.
const g = globalThis as unknown as { __repo?: Repository };

export function getRepository(): Repository {
  if (!g.__repo) {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    g.__repo = url && key ? new SupabaseRepository(url, key) : new MemoryRepository(true);
  }
  return g.__repo;
}

export const getService = () => new RequestService(getRepository());
