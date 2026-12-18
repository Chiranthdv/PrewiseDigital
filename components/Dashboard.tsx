"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { availableActions } from "@/lib/domain/transitions";
import { STATUSES, type Action, type RequestEntity, type Status, type User } from "@/lib/domain/types";
import { api, ApiError } from "@/lib/client/api";

const STATUS_LABEL: Record<Status, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

const ACTION_LABEL: Record<Action, string> = {
  submit: "Submit for review",
  approve: "Approve",
  reject: "Reject",
  cancel: "Cancel",
};

const ACTION_CLASS: Record<Action, string> = {
  submit: "btn primary",
  approve: "btn success",
  reject: "btn danger",
  cancel: "btn ghost",
};

const SUCCESS_MESSAGE: Record<Action, string> = {
  submit: "Request submitted for review.",
  approve: "Request approved.",
  reject: "Request rejected.",
  cancel: "Request cancelled.",
};

type Toast = { type: "error" | "success"; message: string } | null;

export default function Dashboard() {
  const [users, setUsers] = useState<User[]>([]);
  const [userId, setUserId] = useState<string>("");
  const [requests, setRequests] = useState<RequestEntity[]>([]);
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const user = useMemo(() => users.find((u) => u.id === userId), [users, userId]);
  const nameOf = useCallback((id: string) => users.find((u) => u.id === id)?.name ?? id, [users]);

  const notify = (type: "error" | "success", message: string) => {
    setToast({ type, message });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  };

  // Load demo users once, restore last selection.
  useEffect(() => {
    api<User[]>("/api/users")
      .then((list) => {
        setUsers(list);
        const saved = localStorage.getItem("userId");
        const nextId = list.find((u) => u.id === saved)?.id ?? list[0]?.id ?? "";
        setUserId(nextId);
        if (!nextId) setLoading(false);
      })
      .catch((e: Error) => {
        notify("error", e.message);
        setLoading(false);
      });
  }, []);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setRequests(await api<RequestEntity[]>("/api/requests", { userId }));
    } catch (e) {
      notify("error", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: requests.length };
    STATUSES.forEach((s) => (c[s] = requests.filter((r) => r.status === s).length));
    return c;
  }, [requests]);

  const visible = filter === "ALL" ? requests : requests.filter((r) => r.status === filter);

  async function createDraft(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      await api("/api/requests", { method: "POST", userId, body: { title, description } });
      setTitle("");
      setDescription("");
      notify("success", "Draft created.");
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      }
      notify("error", (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function runAction(id: string, action: Action) {
    setBusyId(id);
    try {
      await api(`/api/requests/${id}/transition`, { method: "POST", userId, body: { action } });
      notify("success", SUCCESS_MESSAGE[action]);
      await load();
    } catch (err) {
      notify("error", (err as Error).message);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function extract() {
    setAiBusy(true);
    try {
      const res = await api<{ draft: { title: string; description: string }; source: string; warning?: string }>(
        "/api/extract",
        { method: "POST", userId, body: { text: aiText } },
      );
      setTitle(res.draft.title);
      setDescription(res.draft.description);
      setFieldErrors({});
      notify("success", res.source === "llm" ? "Draft extracted with AI. Review it, then save." : res.warning ?? "Draft extracted.");
    } catch (err) {
      notify("error", (err as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <main className="container">
      <header className="topbar">
        <div>
          <h1>Request Workflow</h1>
          <p className="muted">Draft → Submitted → Approved / Rejected / Cancelled</p>
        </div>
        <label className="switcher">
          <span className="muted">Acting as</span>
          <select
            value={userId}
            onChange={(e) => {
              setUserId(e.target.value);
              localStorage.setItem("userId", e.target.value);
            }}
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
      </header>

      {toast && (
        <div className={`toast ${toast.type}`} role="status">
          {toast.message}
        </div>
      )}

      <section className="stats">
        {STATUSES.map((s) => (
          <button
            key={s}
            className={`stat ${filter === s ? "active" : ""}`}
            onClick={() => setFilter(filter === s ? "ALL" : s)}
          >
            <span className="stat-num">{counts[s]}</span>
            <span className={`badge ${s}`}>{STATUS_LABEL[s]}</span>
          </button>
        ))}
      </section>

      <div className="layout">
        {user?.role === "CREATOR" && (
          <aside className="card">
            <h2>New request</h2>

            <details className="ai">
              <summary>✨ Draft from free text (AI)</summary>
              <textarea
                rows={4}
                placeholder="Paste an email or rough notes, e.g. “Hey, my laptop keeps crashing, can I get a new one before the sprint starts?”"
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
              />
              <button type="button" className="btn ghost" disabled={aiBusy || aiText.trim().length < 10} onClick={extract}>
                {aiBusy ? "Extracting…" : "Extract title & description"}
              </button>
            </details>

            <form onSubmit={createDraft} noValidate>
              <label>
                Title
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short summary" />
                {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
              </label>
              <label>
                Description
                <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What do you need and why?" />
                {fieldErrors.description && <span className="field-error">{fieldErrors.description}</span>}
              </label>
              <button className="btn primary" disabled={saving}>
                {saving ? "Saving…" : "Save as draft"}
              </button>
            </form>
          </aside>
        )}

        <section className="list">
          <div className="filters">
            {(["ALL", ...STATUSES] as const).map((s) => (
              <button key={s} className={`chip ${filter === s ? "active" : ""}`} onClick={() => setFilter(s)}>
                {s === "ALL" ? "All" : STATUS_LABEL[s]} <span>{counts[s]}</span>
              </button>
            ))}
          </div>

          {loading && <p className="muted">Loading…</p>}
          {!loading && visible.length === 0 && (
            <div className="card empty">
              {users.length === 0
                ? "No users found. If using Supabase, run supabase/schema.sql to seed demo users."
                : filter !== "ALL"
                  ? `No ${STATUS_LABEL[filter].toLowerCase()} requests.`
                  : user?.role === "REVIEWER"
                    ? "No submitted requests to review."
                    : "No requests yet. Create your first draft."}
            </div>
          )}

          {visible.map((r) => {
            const actions = user ? availableActions(r.status, user.role) : [];
            return (
              <article key={r.id} className="card request">
                <div className="request-head">
                  <h3>{r.title}</h3>
                  <span className={`badge ${r.status}`}>{STATUS_LABEL[r.status]}</span>
                </div>
                <p>{r.description}</p>
                <div className="request-foot">
                  <span className="muted">
                    {nameOf(r.createdBy)} · {new Date(r.createdAt).toLocaleString()}
                  </span>
                  <div className="actions">
                    {actions.map((a) => (
                      <button key={a} className={ACTION_CLASS[a]} disabled={busyId === r.id} onClick={() => runAction(r.id, a)}>
                        {ACTION_LABEL[a]}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
