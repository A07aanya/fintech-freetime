import { getContext } from "@/lib/auth";
import { bad, loadAnalysis } from "@/lib/server";
import { TYPE_LABEL } from "@/lib/types";

const esc = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET() {
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const a = await loadAnalysis(ctx.ws);
  const head = ["Priority", "Type", "Title", "Impact (INR)", "Date", "Severity", "Party", "Status", "Note", "Recommended action", "Evidence"];
  const lines = [head.join(",")];
  a.items.forEach((e, i) => lines.push([i + 1, TYPE_LABEL[e.type], e.title, e.impact, e.date, e.severity, e.party || "", e.state.status, e.state.note || "", e.action, e.evidence.join(" | ")].map(esc).join(",")));
  return new Response("﻿" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="moneyos-exceptions-${a.asOf}.csv"` },
  });
}
