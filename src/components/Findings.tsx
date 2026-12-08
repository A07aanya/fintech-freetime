"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ExceptionState, ExceptionStatus, FinException } from "@/lib/types";
import { TYPE_LABEL } from "@/lib/types";
import { GROUPS } from "@/lib/groups";
import { inr, fmtDate } from "@/lib/format";
import { draftLetter } from "@/lib/letters";

type Item = FinException & { state: ExceptionState };
const STATUS_LABEL: Record<ExceptionStatus, string> = { open: "Open", in_progress: "In progress", resolved: "Resolved", ignored: "Set aside" };
const SEV: Record<string, string> = { high: "bg-bahi", medium: "bg-thread", low: "bg-ink-3/60" };

export function Findings({ items: initial, business, initialOpen, initialGroup }: { items: Item[]; business: string; initialOpen?: string; initialGroup?: string }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [status, setStatus] = useState<"active" | ExceptionStatus | "all">("active");
  const [group, setGroup] = useState(initialGroup || "all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | undefined>(initialOpen);

  const shown = useMemo(() => {
    const g = GROUPS.find((x) => x.key === group);
    const ql = q.trim().toLowerCase();
    return items.filter((i) =>
      (status === "all" || (status === "active" ? ["open", "in_progress"].includes(i.state.status) : i.state.status === status)) &&
      (!g || g.types.includes(i.type)) &&
      (!ql || (i.title + " " + (i.party || "") + " " + i.detail).toLowerCase().includes(ql)));
  }, [items, status, group, q]);
  const total = shown.reduce((s, i) => s + i.impact, 0);
  const current = items.find((i) => i.id === openId);

  async function update(id: string, st: ExceptionStatus, note?: string) {
    const r = await fetch(`/api/exceptions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: st, note }) });
    if (!r.ok) return;
    const { state } = await r.json();
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, state } : x)));
    router.refresh();
  }

  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-ink bg-ink text-sheet" : "border-rule bg-sheet text-ink-2 hover:border-ink/40"}`;

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl font-semibold">Findings</h1>
          <p className="mt-1 text-ink-2"><span className="num">{shown.length}</span> shown · <span className="num">{inr(total)}</span> at stake</p>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by customer, vendor, invoice…" aria-label="Search findings"
          className="w-full rounded-md border border-rule bg-sheet px-3 py-2 text-[15px] outline-none focus:border-ink-2 sm:w-72" />
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        <button className={chip(group === "all")} onClick={() => setGroup("all")}>All types</button>
        {GROUPS.map((g) => <button key={g.key} className={chip(group === g.key)} onClick={() => setGroup(g.key)}>{g.label}</button>)}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {(["active", "resolved", "ignored", "all"] as const).map((s) => (
          <button key={s} className={chip(status === s)} onClick={() => setStatus(s)}>
            {s === "active" ? "Open & in progress" : s === "all" ? "Any status" : STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_28rem]">
        <ul className="margin-rule self-start overflow-hidden rounded-[6px] bg-sheet shadow-[var(--shadow-sheet)]">
          {shown.map((e) => (
            <li key={e.id} className="border-b border-rule-2 last:border-0">
              <button onClick={() => setOpenId(e.id)} aria-expanded={openId === e.id}
                className={`flex w-full items-start gap-4 py-3.5 pl-8 sm:pl-14 pr-5 text-left ${openId === e.id ? "bg-thread-soft/60" : "hover:bg-paper/60"}`}>
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${SEV[e.severity]}`} aria-label={`${e.severity} severity`} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug ${e.state.status === "resolved" || e.state.status === "ignored" ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink"}`}>{e.title}</span>
                  <span className="mt-0.5 block text-sm text-ink-3">
                    {TYPE_LABEL[e.type]} · {fmtDate(e.date)}{e.state.status !== "open" && <> · <span className={e.state.status === "resolved" ? "text-leaf" : ""}>{STATUS_LABEL[e.state.status]}</span></>}
                  </span>
                </span>
                <span className="num shrink-0 text-[15px] font-semibold">{inr(e.impact)}</span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="py-12 pl-8 sm:pl-14 pr-5 text-ink-2">No findings match these filters.</li>}
        </ul>

        <div className="xl:sticky xl:top-6 xl:self-start">
          {current ? <Detail key={current.id} e={current} business={business} onUpdate={update} onClose={() => setOpenId(undefined)} /> : (
            <div className="hidden rounded-[6px] border border-dashed border-rule p-8 text-ink-3 xl:block">Pick a finding to see the evidence and next steps.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ e, business, onUpdate, onClose }: { e: Item; business: string; onUpdate: (id: string, s: ExceptionStatus, note?: string) => Promise<void>; onClose: () => void }) {
  const [note, setNote] = useState(e.state.note || "");
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState<string>("");
  const letter = draftLetter(e, business);
  async function set(s: ExceptionStatus) { setSaving(s); await onUpdate(e.id, s, note); setSaving(""); }
  async function copy() {
    if (!letter) return;
    try { await navigator.clipboard.writeText(`Subject: ${letter.subject}\n\n${letter.body}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }
  return (
    <article className="fixed inset-0 z-20 overflow-y-auto bg-sheet p-6 xl:static xl:z-auto xl:rounded-[6px] xl:shadow-[var(--shadow-lift)]">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-ink-3">{TYPE_LABEL[e.type]}{e.party ? ` · ${e.party}` : ""}</p>
        <button onClick={onClose} className="text-sm text-ink-2 hover:text-ink">Close</button>
      </div>
      <h2 className="display mt-2 text-2xl font-semibold leading-snug">{e.title}</h2>
      <p className="display num mt-3 text-3xl font-semibold text-bahi">{inr(e.impact)}</p>
      <p className="mt-3 leading-relaxed text-ink-2">{e.detail}</p>

      <h3 className="mt-6 font-semibold">Evidence</h3>
      <ul className="mt-2 space-y-1.5 border-l-2 border-bahi/50 pl-3 text-[14px] text-ink-2">
        {e.evidence.map((x, i) => <li key={i} className="num">{x}</li>)}
      </ul>

      <h3 className="mt-6 font-semibold">What to do</h3>
      <p className="mt-1.5 leading-relaxed text-ink-2">{e.action}</p>

      {letter && (
        <details className="mt-5 rounded-md border border-rule">
          <summary className="cursor-pointer px-3 py-2.5 text-[15px] font-medium">Draft: {letter.subject}</summary>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-rule px-3 py-3 font-sans text-[14px] leading-relaxed text-ink-2">{letter.body}</pre>
          <div className="border-t border-rule px-3 py-2">
            <button onClick={copy} className="text-sm font-semibold text-ink underline underline-offset-2">{copied ? "Copied" : "Copy draft"}</button>
          </div>
        </details>
      )}

      <label className="mt-6 block text-[15px] font-semibold" htmlFor="note">Note</label>
      <textarea id="note" value={note} onChange={(ev) => setNote(ev.target.value)} rows={3} placeholder="Who's following up, reference numbers, what they said…"
        className="mt-1.5 w-full rounded-md border border-rule bg-paper/40 px-3 py-2 text-[15px] outline-none focus:border-ink-2" />

      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => set("resolved")} disabled={!!saving} className="rounded-md bg-leaf px-4 py-2 text-[15px] font-semibold text-sheet hover:bg-[#185a42] disabled:opacity-60">{saving === "resolved" ? "Saving…" : "Mark resolved"}</button>
        <button onClick={() => set("in_progress")} disabled={!!saving} className="rounded-md border border-ink/25 px-4 py-2 text-[15px] font-medium hover:border-ink/50 disabled:opacity-60">{saving === "in_progress" ? "Saving…" : "Mark in progress"}</button>
        <button onClick={() => set("ignored")} disabled={!!saving} className="rounded-md px-3 py-2 text-[15px] text-ink-2 hover:text-ink disabled:opacity-60">Set aside</button>
        {e.state.status !== "open" && <button onClick={() => set("open")} disabled={!!saving} className="rounded-md px-3 py-2 text-[15px] text-ink-2 hover:text-ink">Reopen</button>}
      </div>
      <p className="mt-3 text-sm text-ink-3">Status: {STATUS_LABEL[e.state.status]}{e.state.updatedAt ? ` · updated ${new Date(e.state.updatedAt).toLocaleString("en-IN")}` : ""}</p>
    </article>
  );
}
