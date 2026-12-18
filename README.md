# Request Workflow App

A small full-stack app where **Creators** draft, submit and cancel requests and **Reviewers** approve or reject them. Every rule (roles, ownership, status transitions, input validation) is enforced **on the backend**; the UI only reflects what the API allows.

Built with **Next.js 15 (App Router) · TypeScript · Zod · Supabase/PostgreSQL (optional) · optional LLM extraction**.

## Quick start (no infrastructure needed)

```bash
npm install
npm run dev        # http://localhost:3000
```

With no env vars set the app uses an **in-memory store** seeded with 3 users and 3 demo requests. Use the **"Acting as"** dropdown to switch between Alice/Bob (Creators) and Carol (Reviewer).

```bash
npm test           # unit & API route tests (transitions, service, LLM extraction, REST routes)
npm run typecheck
npm run build
```

## Environment variables

Copy `.env.example` to `.env.local`. **All are optional.**

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL. With the key below, switches storage from memory to Postgres. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only key. Never exposed to the browser. |
| `GROQ_API_KEY` | Enables LLM extraction via Groq (free tier available). Without any LLM key, a rule-based fallback is used. |
| `GROQ_MODEL` | Defaults to `openai/gpt-oss-20b`. |
| `ANTHROPIC_API_KEY` | Optional alternative LLM provider (used when `GROQ_API_KEY` is not set). |
| `ANTHROPIC_MODEL` | Defaults to `claude-sonnet-4-5`. |

### Using Supabase
1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor (creates tables, constraints, RLS, seed users).
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

### Deploying (Vercel)
1. Push to GitHub, import the repo in Vercel.
2. Add the env vars above. **Use Supabase for any deployment**: in-memory data is per serverless instance and will appear to "disappear" on Vercel.
3. Deploy.

## Architecture

```
app/api/**            HTTP layer only: auth, parse, Zod-validate, call service, shape response
lib/services/         Business logic (visibility, ownership, orchestration), no HTTP types
lib/domain/           Pure domain: types, Zod schemas, TRANSITION RULES (single source of truth)
lib/repositories/     Storage interface + MemoryRepository + SupabaseRepository
lib/llm/              Structured extraction (LLM + validated output + fallback)
components/           Responsive dashboard (client)
```

Key decisions:
- **Centralized transition validation**: `validateTransition()` in `lib/domain/transitions.ts` is the only place that knows the workflow. The API *and* the UI (`availableActions`) both use it, so they can't disagree.
- **Role from the database, not the client**: the client only sends `x-user-id`; the role is looked up server-side. (Demo auth; see assumptions.)
- **Order of checks**: `401` unauthenticated, `400` validation, `404/403` visibility/ownership, `403` wrong role, `409` invalid state.
- **Race safety**: status updates are compare-and-set (`UPDATE … WHERE status = expected`), so two concurrent transitions can't both win (`409 CONFLICT`).
- **Structured errors** everywhere: `{ "error": { "code", "message", "details?" } }`; success is `{ "data": … }`.

### Workflow

```
DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED
  │                   ├──────reject───▶ REJECTED
  └────cancel────▶ CANCELLED ◀──cancel──┘
```

| Action | Role | Allowed from | Result |
|---|---|---|---|
| submit | Creator (owner) | DRAFT | SUBMITTED |
| approve | Reviewer | SUBMITTED | APPROVED |
| reject | Reviewer | SUBMITTED | REJECTED |
| cancel | Creator (owner) | DRAFT, SUBMITTED | CANCELLED |

## API

All endpoints except `/api/users` need header `x-user-id` (`u-creator-1`, `u-creator-2`, `u-reviewer-1`).

| Method | Path | Description |
|---|---|---|
| GET | `/api/users` | Demo users |
| GET | `/api/requests?status=SUBMITTED` | List requests visible to caller |
| POST | `/api/requests` | Create draft `{ title, description }` → `201` |
| GET | `/api/requests/:id` | Get one request |
| POST | `/api/requests/:id/transition` | `{ "action": "submit" \| "approve" \| "reject" \| "cancel" }` |
| POST | `/api/extract` | `{ "text": "…" }` → validated `{ title, description }` draft (does not save) |

Status codes: `200`, `201`, `400` validation, `401` unauthenticated, `403` forbidden, `404` not found, `409` invalid transition/conflict, `500`.

```bash
# create
curl -X POST localhost:3000/api/requests -H 'content-type: application/json' -H 'x-user-id: u-creator-1' \
  -d '{"title":"New monitor","description":"Need a second monitor for design work."}'
# approve (as reviewer)
curl -X POST localhost:3000/api/requests/<id>/transition -H 'content-type: application/json' -H 'x-user-id: u-reviewer-1' \
  -d '{"action":"approve"}'
```

## LLM extraction

`POST /api/extract` (and the "Draft from free text" panel in the UI) turns messy text, such as a pasted email, into a `{ title, description }` draft.
- The prompt treats user text as **untrusted data** (prompt-injection mitigation).
- The model's output is parsed and **validated with Zod**, never trusted.
- On any LLM failure, invalid output or missing key it **falls back** to a rule-based extractor and returns `source: "heuristic"` plus a `warning`.
- It only pre-fills the form; the person reviews and saves, and normal validation still applies.

## Assumptions

- **Auth is simulated** with a user switcher + `x-user-id` header to keep the app runnable locally. Roles are enforced server-side. Production would use real auth (e.g. Supabase Auth + JWT) and derive the user from the token.
- Creators can only see/act on **their own** requests. Reviewers see all **non-draft** requests (drafts are private to the creator).
- `APPROVED`, `REJECTED`, `CANCELLED` are **terminal**. "Cancel only if not Approved" is applied to Draft and Submitted; cancelling an already rejected/cancelled request is blocked as meaningless.
- Reviewers cannot create requests.
- Out of scope: editing a draft, pagination, audit history, rate limiting.

## What I'd do next
Edit-draft endpoint, a status-history/audit table, pagination, real auth + Postgres RLS policies, rate limiting on `/api/extract`, e2e tests.
