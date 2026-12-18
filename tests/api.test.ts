import { beforeEach, describe, expect, it } from "vitest";
import { GET as getUsers } from "@/app/api/users/route";
import { GET as listRequests, POST as createRequest } from "@/app/api/requests/route";
import { GET as getRequest } from "@/app/api/requests/[id]/route";
import { POST as transitionRequest } from "@/app/api/requests/[id]/transition/route";
import { POST as extractDraft } from "@/app/api/extract/route";
import { MemoryRepository } from "@/lib/repositories/memory";

function jsonReq(url: string, opts: { method?: string; userId?: string; body?: unknown; rawBody?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.userId) headers["x-user-id"] = opts.userId;
  return new Request(url, {
    method: opts.method ?? "GET",
    headers,
    body: opts.rawBody ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
}

beforeEach(() => {
  // Reset singleton repository to a fresh in-memory store for each test.
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  (globalThis as unknown as { __repo?: unknown }).__repo = new MemoryRepository(false);
});

describe("API routes", () => {
  it("lists seeded users", async () => {
    const res = await getUsers(jsonReq("http://localhost/api/users"), {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(3);
  });

  it("enforces authentication and input validation", async () => {
    const unauth = await listRequests(jsonReq("http://localhost/api/requests"), {});
    expect(unauth.status).toBe(401);

    const unknown = await listRequests(jsonReq("http://localhost/api/requests", { userId: "nobody" }), {});
    expect(unknown.status).toBe(401);

    const badJson = await createRequest(
      jsonReq("http://localhost/api/requests", { method: "POST", userId: "u-creator-1", rawBody: "{bad" }),
      {},
    );
    expect(badJson.status).toBe(400);

    const invalidFields = await createRequest(
      jsonReq("http://localhost/api/requests", { method: "POST", userId: "u-creator-1", body: { title: "ab", description: "short" } }),
      {},
    );
    expect(invalidFields.status).toBe(400);
    const errBody = await invalidFields.json();
    expect(errBody.error.code).toBe("VALIDATION_ERROR");

    const badUuid = await getRequest(
      jsonReq("http://localhost/api/requests/not-a-uuid", { userId: "u-creator-1" }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(badUuid.status).toBe(400);

    const badStatus = await listRequests(
      jsonReq("http://localhost/api/requests?status=BOGUS", { userId: "u-creator-1" }),
      {},
    );
    expect(badStatus.status).toBe(400);
  });

  it("runs the full request lifecycle with role and state enforcement", async () => {
    // Reviewer cannot create
    const reviewerCreate = await createRequest(
      jsonReq("http://localhost/api/requests", {
        method: "POST",
        userId: "u-reviewer-1",
        body: { title: "Desk lamp", description: "Need a desk lamp for evening work." },
      }),
      {},
    );
    expect(reviewerCreate.status).toBe(403);

    // Creator creates a draft
    const createdRes = await createRequest(
      jsonReq("http://localhost/api/requests", {
        method: "POST",
        userId: "u-creator-1",
        body: { title: "Desk lamp", description: "Need a desk lamp for evening work." },
      }),
      {},
    );
    expect(createdRes.status).toBe(201);
    const created = (await createdRes.json()).data;
    expect(created.status).toBe("DRAFT");

    // Reviewer cannot see draft
    const reviewerGetDraft = await getRequest(
      jsonReq(`http://localhost/api/requests/${created.id}`, { userId: "u-reviewer-1" }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(reviewerGetDraft.status).toBe(404);

    // Creator submits
    const submitRes = await transitionRequest(
      jsonReq(`http://localhost/api/requests/${created.id}/transition`, {
        method: "POST",
        userId: "u-creator-1",
        body: { action: "submit" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(submitRes.status).toBe(200);
    expect((await submitRes.json()).data.status).toBe("SUBMITTED");

    // Creator cannot approve
    const creatorApprove = await transitionRequest(
      jsonReq(`http://localhost/api/requests/${created.id}/transition`, {
        method: "POST",
        userId: "u-creator-1",
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(creatorApprove.status).toBe(403);

    // Reviewer approves
    const approveRes = await transitionRequest(
      jsonReq(`http://localhost/api/requests/${created.id}/transition`, {
        method: "POST",
        userId: "u-reviewer-1",
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(approveRes.status).toBe(200);
    expect((await approveRes.json()).data.status).toBe("APPROVED");

    // Creator cannot cancel after approval
    const cancelAfterApprove = await transitionRequest(
      jsonReq(`http://localhost/api/requests/${created.id}/transition`, {
        method: "POST",
        userId: "u-creator-1",
        body: { action: "cancel" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(cancelAfterApprove.status).toBe(409);
    expect((await cancelAfterApprove.json()).error.code).toBe("INVALID_TRANSITION");

    // Filter by status
    const approvedList = await listRequests(
      jsonReq("http://localhost/api/requests?status=APPROVED", { userId: "u-reviewer-1" }),
      {},
    );
    expect(approvedList.status).toBe(200);
    expect((await approvedList.json()).data).toHaveLength(1);
  });

  it("extracts drafts only for creators and validates input length", async () => {
    const reviewerExtract = await extractDraft(
      jsonReq("http://localhost/api/extract", {
        method: "POST",
        userId: "u-reviewer-1",
        body: { text: "Please order a new monitor for my desk." },
      }),
      {},
    );
    expect(reviewerExtract.status).toBe(403);

    const tooShort = await extractDraft(
      jsonReq("http://localhost/api/extract", {
        method: "POST",
        userId: "u-creator-1",
        body: { text: "short" },
      }),
      {},
    );
    expect(tooShort.status).toBe(400);

    const okRes = await extractDraft(
      jsonReq("http://localhost/api/extract", {
        method: "POST",
        userId: "u-creator-1",
        body: { text: "My headset microphone broke during standup. Can I get a replacement?" },
      }),
      {},
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.data.draft.title.length).toBeGreaterThanOrEqual(3);
    expect(body.data.source).toBe("heuristic");
  });
});
