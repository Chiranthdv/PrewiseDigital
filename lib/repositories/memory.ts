import { randomUUID } from "node:crypto";
import type { RequestEntity, Status, User } from "@/lib/domain/types";
import type { Repository } from "./types";

export const SEED_USERS: User[] = [
  { id: "u-creator-1", name: "Alice (Creator)", role: "CREATOR" },
  { id: "u-creator-2", name: "Bob (Creator)", role: "CREATOR" },
  { id: "u-reviewer-1", name: "Carol (Reviewer)", role: "REVIEWER" },
];

export class MemoryRepository implements Repository {
  private users = new Map<string, User>();
  private requests = new Map<string, RequestEntity>();

  constructor(seedDemoData = false) {
    SEED_USERS.forEach((u) => this.users.set(u.id, u));
    if (seedDemoData) this.seed();
  }

  private seed() {
    const now = Date.now();
    const rows: Array<[string, string, Status, string]> = [
      ["Laptop replacement", "My current laptop is 5 years old and crashes daily. Requesting a replacement.", "SUBMITTED", "u-creator-1"],
      ["Conference budget", "Requesting budget approval to attend the regional engineering conference in March.", "DRAFT", "u-creator-1"],
      ["Office chair", "Ergonomic chair for the new hire starting next month.", "APPROVED", "u-creator-2"],
    ];
    rows.forEach(([title, description, status, createdBy], i) => {
      const ts = new Date(now - (rows.length - i) * 3_600_000).toISOString();
      const id = randomUUID();
      this.requests.set(id, { id, title, description, status, createdBy, createdAt: ts, updatedAt: ts });
    });
  }

  async listUsers() {
    return [...this.users.values()];
  }
  async getUser(id: string) {
    return this.users.get(id) ?? null;
  }
  async listRequests() {
    return [...this.requests.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getRequest(id: string) {
    return this.requests.get(id) ?? null;
  }
  async createRequest(input: { title: string; description: string; createdBy: string }) {
    const ts = new Date().toISOString();
    const entity: RequestEntity = {
      id: randomUUID(),
      ...input,
      status: "DRAFT",
      createdAt: ts,
      updatedAt: ts,
    };
    this.requests.set(entity.id, entity);
    return entity;
  }
  async updateStatus(id: string, expected: Status, next: Status) {
    const current = this.requests.get(id);
    if (!current || current.status !== expected) return null;
    const updated = { ...current, status: next, updatedAt: new Date().toISOString() };
    this.requests.set(id, updated);
    return updated;
  }
}
