import "server-only";
import { NextResponse } from "next/server";
import { cache } from "react";
import { analyze } from "./engine";
import { getSources, getStates, getWorkspace, type Workspace } from "./store";
import type { ExceptionState, FinException, SourceKind } from "./types";

export const KINDS: SourceKind[] = ["bank", "settlements", "invoices", "gst", "loans"];
export const MAX_ROWS = 25000;

export const loadAnalysisById = cache(async (wsId: string) => {
  const ws = await getWorkspace(wsId);
  if (!ws) throw new Error("workspace missing");
  return loadAnalysis(ws);
});

export async function loadAnalysis(ws: Workspace) {
  const [data, states] = await Promise.all([getSources(ws.id), getStates(ws.id)]);
  const res = analyze(data, ws.settings);
  const items = res.exceptions.map((e) => ({ ...e, state: (states[e.id] || { status: "open", updatedAt: "" }) as ExceptionState }));
  return { ...res, items, hasData: data.bank.length + data.invoices.length + data.settlements.length > 0 };
}
export type Item = FinException & { state: ExceptionState };

export const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

const iso = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e12;
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : undefined);

// Re-validate rows coming from the browser or the ingest API.
export function sanitize(kind: SourceKind, rows: unknown): unknown[] {
  if (!Array.isArray(rows)) return [];
  const out: unknown[] = [];
  for (const r of rows.slice(0, MAX_ROWS) as Record<string, unknown>[]) {
    if (!r || typeof r !== "object" || typeof r.id !== "string") continue;
    const id = r.id.slice(0, 80);
    if (kind === "bank" && iso(r.date) && num(r.debit) && num(r.credit))
      out.push({ id, date: r.date, narration: str(r.narration) || "", ref: str(r.ref, 80), debit: Math.abs(r.debit as number), credit: Math.abs(r.credit as number), balance: num(r.balance) ? r.balance : undefined });
    else if (kind === "settlements" && iso(r.date) && num(r.gross) && num(r.net))
      out.push({ id, date: r.date, utr: str(r.utr, 80), provider: str(r.provider, 60) || "Gateway", method: str(r.method, 40) || "unknown", gross: r.gross, fee: num(r.fee) ? r.fee : 0, tax: num(r.tax) ? r.tax : 0, net: r.net });
    else if (kind === "invoices" && iso(r.issueDate) && iso(r.dueDate) && num(r.amount) && typeof r.number === "string")
      out.push({ id, number: str(r.number, 60), customer: str(r.customer, 120) || "Unknown", issueDate: r.issueDate, dueDate: r.dueDate, amount: r.amount, taxable: num(r.taxable) ? r.taxable : undefined, gst: num(r.gst) ? r.gst : undefined, customerGstin: str(r.customerGstin, 20) });
    else if (kind === "gst" && iso(r.date) && typeof r.invoiceNumber === "string" && num(r.total))
      out.push({ id, invoiceNumber: str(r.invoiceNumber, 60), date: r.date, gstin: str(r.gstin, 20), taxable: num(r.taxable) ? r.taxable : 0, tax: num(r.tax) ? r.tax : 0, total: r.total });
    else if (kind === "loans" && iso(r.dueDate) && num(r.amount))
      out.push({ id, lender: str(r.lender, 80) || "Lender", dueDate: r.dueDate, amount: r.amount });
  }
  return out;
}

export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.get("host"); } catch { return false; }
}
