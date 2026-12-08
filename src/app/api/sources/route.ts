import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { clearSource, putSource, saveWorkspace } from "@/lib/store";
import { bad, KINDS, sanitize, sameOrigin } from "@/lib/server";
import type { SourceKind } from "@/lib/types";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const b = await req.json().catch(() => ({}));
  const kind = b.kind as SourceKind;
  if (!KINDS.includes(kind)) return bad("Unknown source type.");
  const rows = sanitize(kind, b.rows);
  if (!rows.length) return bad("No valid rows to import.");
  const total = await putSource(ctx.ws.id, kind, rows, String(b.fileName || "upload.csv").slice(0, 120), b.mode === "append" ? "append" : "replace");
  if (ctx.ws.sample) { ctx.ws.sample = false; await saveWorkspace(ctx.ws); }
  return NextResponse.json({ ok: true, imported: rows.length, total });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const kind = new URL(req.url).searchParams.get("kind") as SourceKind;
  if (!KINDS.includes(kind)) return bad("Unknown source type.");
  await clearSource(ctx.ws.id, kind);
  return NextResponse.json({ ok: true });
}
