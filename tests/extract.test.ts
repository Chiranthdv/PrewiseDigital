import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractRequestDraft, heuristicExtract } from "@/lib/llm/extract";

const origEnv = { ...process.env };
const origFetch = globalThis.fetch;

beforeEach(() => {
  delete process.env.GROQ_API_KEY;
  delete process.env.GROQ_MODEL;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_MODEL;
});

afterEach(() => {
  process.env = { ...origEnv };
  globalThis.fetch = origFetch;
  vi.restoreAllMocks();
});

describe("heuristicExtract", () => {
  it("extracts a concise title and full description", () => {
    const res = heuristicExtract("Need a mechanical keyboard. My current keys are sticking during work.");
    expect(res.title).toBe("Need a mechanical keyboard");
    expect(res.description).toContain("mechanical keyboard");
  });

  it("handles short or punctuated first sentences without failing validation", () => {
    const res = heuristicExtract("Hi.   Please approve a standing desk for my home office setup.");
    expect(res.title.length).toBeGreaterThanOrEqual(3);
    expect(res.description.length).toBeGreaterThanOrEqual(10);
  });
});

describe("extractRequestDraft", () => {
  it("falls back to heuristic extraction when no API keys are set", async () => {
    const res = await extractRequestDraft("Requesting access to the staging database for debugging.");
    expect(res.source).toBe("heuristic");
    expect(res.warning).toMatch(/GROQ_API_KEY|ANTHROPIC_API_KEY/i);
    expect(res.draft.title.length).toBeGreaterThanOrEqual(3);
  });

  it("uses Groq API when GROQ_API_KEY is configured", async () => {
    process.env.GROQ_API_KEY = "gsk_test_123";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "Staging database access",
                  description: "Requesting read-only access to the staging PostgreSQL database to debug issue #42.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await extractRequestDraft("hey can i get staging db access to debug #42?");
    expect(res.source).toBe("llm");
    expect(res.provider).toBe("groq");
    expect(res.draft.title).toBe("Staging database access");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer gsk_test_123");
  });

  it("uses Anthropic API when only ANTHROPIC_API_KEY is configured", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            {
              type: "text",
              text: '```json\n{"title":"New monitor","description":"Need a 27-inch monitor for daily design reviews."}\n```',
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await extractRequestDraft("need a 27 inch monitor for design reviews");
    expect(res.source).toBe("llm");
    expect(res.provider).toBe("anthropic");
    expect(res.draft.title).toBe("New monitor");
  });

  it("falls back to heuristic when LLM returns invalid schema or fails", async () => {
    process.env.GROQ_API_KEY = "gsk_test_123";
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: '{"title":"No","description":"short"}' } }] }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const res = await extractRequestDraft("Please reimburse my conference train ticket from last week.");
    expect(res.source).toBe("heuristic");
    expect(res.warning).toMatch(/fell back|failed/i);
  });
});
