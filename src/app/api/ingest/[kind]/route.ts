import { NextResponse } from "next/server";
import Papa from "papaparse";
import { putSource, rateLimit, workspaceByApiKey } from "@/lib/store";
import { autoMap, normalize } from "@/lib/importers";
import { bad, KINDS, sanitize } from "@/lib/server";
import type { SourceKind } from "@/lib/types";

// Machine ingest: POST /api/ingest/{bank|settlements|invoices|gst|loans}
// Authorization: Bearer <workspace API key>
// Body: text/csv (columns auto-matched) or JSON {"rows":[...normalized rows], "mode":"append"|"replace"}
export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!KINDS.includes(kind as SourceKind)) return bad("Unknown source type.", 404);
  const key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const wsId = key ? await workspaceByApiKey(key) : null;
  if (!wsId) return bad("Invalid API key.", 401);
  if (!(await rateLimit("ingest:" + wsId, 120, 3600))) return bad("Rate limit reached (120 requests/hour).", 429);
  const k = kind as SourceKind;
  const ct = req.headers.get("content-type") || "";
  let rows: unknown[] = [];
  let mode: "append" | "replace" = "append";
  if (ct.includes("csv") || ct.includes("text/plain")) {
    const text = (await req.text()).slice(0, 8_000_000);
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    const map = autoMap(k, parsed.meta.fields || []);
    const n = normalize(k, parsed.data, map);
    if (!n.rows.length) return bad(n.errors[0] || "No rows could be read.");
    rows = sanitize(k, n.rows);
    mode = new URL(req.url).searchParams.get("mode") === "replace" ? "replace" : "append";
  } else {
    const b = await req.json().catch(() => null);
    if (!b) return bad("Send CSV (text/csv) or JSON with a rows array.");
    rows = sanitize(k, b.rows);
    mode = b.mode === "replace" ? "replace" : "append";
  }
  if (!rows.length) return bad("No valid rows.");
  const total = await putSource(wsId, k, rows, "api", mode);
  return NextResponse.json({ ok: true, received: rows.length, total });
}
