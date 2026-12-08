"use client";
import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { SourceKind } from "@/lib/types";
import { autoMap, FIELDS, normalize, SOURCE_INFO, TEMPLATES } from "@/lib/importers";

type Meta = Partial<Record<SourceKind, { rows: number; fileName: string; importedAt: string }>>;
const KINDS: SourceKind[] = ["bank", "settlements", "invoices", "gst", "loans"];
const UNLOCKS: Record<SourceKind, string> = {
  bank: "Duplicate debits, bank charges, unexplained credits, cash forecast",
  settlements: "Missing payouts and fee overcharges",
  invoices: "Overdue and short-paid invoices, MSME interest",
  gst: "GSTR-1 versus books",
  loans: "Missed and changed EMIs",
};

interface Pending { kind: SourceKind; fileName: string; headers: string[]; raw: Record<string, string>[]; map: Record<string, string | undefined>; provider: string }

export function Sources({ meta, sample }: { meta: Meta; sample: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const kindRef = useRef<SourceKind>("bank");

  function pick(kind: SourceKind) { kindRef.current = kind; fileRef.current?.click(); }
  function onFile(f: File | undefined) {
    if (!f) return;
    setMsg(null);
    if (!/\.(csv|txt)$/i.test(f.name)) { setMsg({ kind: "err", text: "Save the file as CSV first (Excel: File › Save As › CSV), then upload it." }); return; }
    Papa.parse<Record<string, string>>(f, {
      header: true, skipEmptyLines: true, transformHeader: (h) => h.trim(),
      complete: (res) => {
        const headers = (res.meta.fields || []).filter(Boolean);
        if (!headers.length || !res.data.length) { setMsg({ kind: "err", text: "That file has no rows we can read. Check it has a header row." }); return; }
        const kind = kindRef.current;
        setPending({ kind, fileName: f.name, headers, raw: res.data, map: autoMap(kind, headers), provider: "" });
      },
      error: () => setMsg({ kind: "err", text: "Couldn't read that file." }),
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  const preview = pending ? normalize(pending.kind, pending.raw, pending.map, { provider: pending.provider || undefined }) : null;

  async function doImport(mode: "replace" | "append") {
    if (!pending || !preview?.rows.length) return;
    setBusy(true);
    const r = await fetch("/api/sources", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: pending.kind, rows: preview.rows, fileName: pending.fileName, mode }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "err", text: j.error || "Import failed." });
    setMsg({ kind: "ok", text: `Imported ${j.imported.toLocaleString("en-IN")} rows into ${SOURCE_INFO[pending.kind].title.toLowerCase()}.${preview.skipped ? ` Skipped ${preview.skipped} unreadable rows.` : ""}` });
    setPending(null);
    router.refresh();
  }
  async function remove(kind: SourceKind) {
    if (!confirm(`Remove all ${SOURCE_INFO[kind].title.toLowerCase()} data?`)) return;
    await fetch(`/api/sources?kind=${kind}`, { method: "DELETE" });
    router.refresh();
  }
  async function sampleData() { setBusy(true); await fetch("/api/sample", { method: "POST" }); setBusy(false); router.refresh(); }
  async function reset() {
    if (!confirm("Delete every file and every finding status in this workspace?")) return;
    await fetch("/api/reset", { method: "POST" }); router.refresh();
  }
  function template(kind: SourceKind) {
    const url = URL.createObjectURL(new Blob([TEMPLATES[kind]], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `moneyos-${kind}-template.csv`; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div>
      <h1 className="display text-4xl font-semibold">Data sources</h1>
      <p className="mt-2 max-w-2xl leading-relaxed text-ink-2">Upload CSV exports. Columns are matched automatically and you can correct them before importing. Files are read in your browser; only the parsed rows are saved.</p>
      <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      {msg && <p role="status" className={`mt-5 rounded-md px-4 py-2.5 text-[15px] ${msg.kind === "ok" ? "bg-leaf-soft text-leaf" : "bg-bahi-soft text-bahi"}`}>{msg.text}</p>}

      {pending && preview && (
        <section className="mt-6 rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-lift)] sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="display text-2xl font-semibold">Match columns: {SOURCE_INFO[pending.kind].title}</h2>
            <p className="text-sm text-ink-3">{pending.fileName} · {pending.raw.length.toLocaleString("en-IN")} rows</p>
          </div>
          <div className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {FIELDS[pending.kind].map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="font-medium">{f.label}{f.required && <span className="text-bahi"> *</span>}</span>
                <select value={pending.map[f.key] || ""} onChange={(e) => setPending({ ...pending, map: { ...pending.map, [f.key]: e.target.value || undefined } })}
                  className="mt-1 w-full rounded-md border border-rule bg-sheet px-2.5 py-2 text-[14px] outline-none focus:border-ink-2">
                  <option value="">Not in this file</option>
                  {pending.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            ))}
            {pending.kind === "settlements" && !pending.map.provider && (
              <label className="block text-sm"><span className="font-medium">Provider name</span>
                <input value={pending.provider} onChange={(e) => setPending({ ...pending, provider: e.target.value })} placeholder="e.g. your gateway or UPI app"
                  className="mt-1 w-full rounded-md border border-rule bg-sheet px-2.5 py-2 text-[14px] outline-none focus:border-ink-2" />
              </label>
            )}
          </div>

          {preview.errors.length > 0 && <ul className="mt-4 space-y-1 text-sm text-bahi">{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          {preview.rows.length > 0 && (
            <div className="mt-5 overflow-x-auto">
              <p className="text-sm text-ink-2">Preview of how the first rows will be read ({preview.rows.length.toLocaleString("en-IN")} readable{preview.skipped ? `, ${preview.skipped} skipped` : ""}):</p>
              <table className="num mt-2 w-full text-left text-[13px]">
                <thead><tr className="border-b border-rule text-ink-3">{Object.keys(preview.rows[0] as object).filter((k) => k !== "id").map((k) => <th key={k} className="py-1.5 pr-4 font-medium">{k}</th>)}</tr></thead>
                <tbody>
                  {(preview.rows.slice(0, 5) as Record<string, unknown>[]).map((r, i) => (
                    <tr key={i} className="border-b border-rule-2">{Object.entries(r).filter(([k]) => k !== "id").map(([k, v]) => <td key={k} className="max-w-[16rem] truncate py-1.5 pr-4">{v === undefined ? "" : String(v)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button disabled={busy || !preview.rows.length} onClick={() => doImport("replace")} className="rounded-md bg-ink px-4 py-2 font-semibold text-sheet hover:bg-[#2a3550] disabled:opacity-50">{busy ? "Importing…" : meta[pending.kind] ? "Replace existing data" : "Import"}</button>
            {meta[pending.kind] && <button disabled={busy || !preview.rows.length} onClick={() => doImport("append")} className="rounded-md border border-ink/25 px-4 py-2 font-medium hover:border-ink/50 disabled:opacity-50">Add to existing</button>}
            <button onClick={() => setPending(null)} className="px-3 py-2 text-ink-2 hover:text-ink">Cancel</button>
          </div>
        </section>
      )}

      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {KINDS.map((k) => {
          const m = meta[k];
          return (
            <li key={k} className="margin-rule rounded-[6px] bg-sheet py-5 pl-8 sm:pl-14 pr-5 shadow-[var(--shadow-sheet)]">
              <div className="flex items-start justify-between gap-3">
                <h2 className="display text-xl font-semibold">{SOURCE_INFO[k].title}</h2>
                {m ? <span className="num shrink-0 rounded-full bg-leaf-soft px-2.5 py-0.5 text-sm text-leaf">{m.rows.toLocaleString("en-IN")} rows</span>
                  : <span className="shrink-0 rounded-full bg-rule-2 px-2.5 py-0.5 text-sm text-ink-3">Not added</span>}
              </div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{SOURCE_INFO[k].hint}</p>
              <p className="mt-2 text-sm text-ink-3">Unlocks: {UNLOCKS[k]}</p>
              {m && <p className="mt-1 text-sm text-ink-3">From {m.fileName}, {new Date(m.importedAt).toLocaleString("en-IN")}</p>}
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[15px]">
                <button onClick={() => pick(k)} className="font-semibold text-ink underline underline-offset-2">{m ? "Upload a new file" : "Upload CSV"}</button>
                <button onClick={() => template(k)} className="text-ink-2 hover:text-ink">Download template</button>
                {m && <button onClick={() => remove(k)} className="text-ink-2 hover:text-bahi">Remove</button>}
              </div>
            </li>
          );
        })}
      </ul>

      <section className="mt-10 border-t border-rule pt-6">
        <h2 className="font-semibold">Workspace data</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <button onClick={sampleData} disabled={busy} className="rounded-md border border-ink/25 px-4 py-2 text-[15px] font-medium hover:border-ink/50 disabled:opacity-60">{sample ? "Reload sample business" : "Replace with sample business"}</button>
          <button onClick={reset} className="rounded-md px-4 py-2 text-[15px] text-bahi hover:bg-bahi-soft">Delete all data</button>
        </div>
        <p className="mt-3 text-sm text-ink-3">Automate uploads with the ingest API. Your key and an example are under Settings.</p>
      </section>
    </div>
  );
}
