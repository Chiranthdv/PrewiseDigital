import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RequestEntity, Role, Status, User } from "@/lib/domain/types";
import type { Repository } from "./types";

interface RequestRow {
  id: string;
  title: string;
  description: string;
  status: Status;
  created_by: string;
  created_at: string;
  updated_at: string;
}

const toEntity = (r: RequestRow): RequestEntity => ({
  id: r.id,
  title: r.title,
  description: r.description,
  status: r.status,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
  return res.data;
}

export class SupabaseRepository implements Repository {
  private db: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    // Normalize in case the user pastes a Data API URL ending in /rest/v1/.
    const baseUrl = url.trim().replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
    // Service-role key is used server-side only (never shipped to the browser).
    this.db = createClient(baseUrl, serviceRoleKey.trim(), { auth: { persistSession: false } });
  }

  async listUsers(): Promise<User[]> {
    const rows = check(await this.db.from("users").select("id,name,role").order("name"));
    return (rows ?? []).map((r) => ({ id: r.id, name: r.name, role: r.role as Role }));
  }

  async getUser(id: string): Promise<User | null> {
    const row = check(await this.db.from("users").select("id,name,role").eq("id", id).maybeSingle());
    return row ? { id: row.id, name: row.name, role: row.role as Role } : null;
  }

  async listRequests(): Promise<RequestEntity[]> {
    const rows = check(await this.db.from("requests").select("*").order("created_at", { ascending: false }));
    return ((rows ?? []) as RequestRow[]).map(toEntity);
  }

  async getRequest(id: string): Promise<RequestEntity | null> {
    const row = check(await this.db.from("requests").select("*").eq("id", id).maybeSingle());
    return row ? toEntity(row as RequestRow) : null;
  }

  async createRequest(input: { title: string; description: string; createdBy: string }) {
    const row = check(
      await this.db
        .from("requests")
        .insert({
          title: input.title,
          description: input.description,
          status: "DRAFT",
          created_by: input.createdBy,
        })
        .select("*")
        .single(),
    );
    return toEntity(row as RequestRow);
  }

  async updateStatus(id: string, expected: Status, next: Status) {
    const rows = check(
      await this.db
        .from("requests")
        .update({ status: next, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", expected) // compare-and-set guards against concurrent transitions
        .select("*"),
    );
    return rows && rows.length > 0 ? toEntity(rows[0] as RequestRow) : null;
  }
}
