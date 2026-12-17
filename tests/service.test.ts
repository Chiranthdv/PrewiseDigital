import { beforeEach, describe, expect, it } from "vitest";
import { createRequestSchema } from "@/lib/domain/schemas";
import { MemoryRepository } from "@/lib/repositories/memory";
import { RequestService } from "@/lib/services/requestService";
import type { User } from "@/lib/domain/types";

const alice: User = { id: "u-creator-1", name: "Alice", role: "CREATOR" };
const bob: User = { id: "u-creator-2", name: "Bob", role: "CREATOR" };
const carol: User = { id: "u-reviewer-1", name: "Carol", role: "REVIEWER" };

let svc: RequestService;
beforeEach(() => {
  svc = new RequestService(new MemoryRepository(false));
});

const draft = (u = alice) => svc.create(u, { title: "Test request", description: "A long enough description." });

describe("RequestService", () => {
  it("creates requests as DRAFT; reviewers cannot create", async () => {
    expect((await draft()).status).toBe("DRAFT");
    await expect(draft(carol)).rejects.toMatchObject({ status: 403 });
  });

  it("runs the full approve flow", async () => {
    const r = await draft();
    await svc.transition(alice, r.id, "submit");
    const approved = await svc.transition(carol, r.id, "approve");
    expect(approved.status).toBe("APPROVED");
    await expect(svc.transition(alice, r.id, "cancel")).rejects.toMatchObject({ status: 409 });
  });

  it("stops creators acting on other creators' requests", async () => {
    const r = await draft();
    await expect(svc.transition(bob, r.id, "submit")).rejects.toMatchObject({ status: 403 });
    await expect(svc.get(bob, r.id)).rejects.toMatchObject({ status: 403 });
  });

  it("hides drafts from reviewers and lets them see submitted ones", async () => {
    const r = await draft();
    expect(await svc.list(carol)).toHaveLength(0);
    await expect(svc.get(carol, r.id)).rejects.toMatchObject({ status: 404 });
    await svc.transition(alice, r.id, "submit");
    expect(await svc.list(carol)).toHaveLength(1);
  });

  it("returns 404 for unknown requests", async () => {
    await expect(svc.get(alice, crypto.randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});

describe("createRequestSchema", () => {
  it("rejects missing / too-short fields and trims whitespace", () => {
    expect(createRequestSchema.safeParse({}).success).toBe(false);
    expect(createRequestSchema.safeParse({ title: "ab", description: "short" }).success).toBe(false);
    const ok = createRequestSchema.parse({ title: "  Hello  ", description: "  long enough text  " });
    expect(ok.title).toBe("Hello");
  });
});
