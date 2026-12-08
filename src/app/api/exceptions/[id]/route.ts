import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { setState } from "@/lib/store";
import { bad, sameOrigin } from "@/lib/server";

const STATUSES = ["open", "in_progress", "resolved", "ignored"];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  if (!STATUSES.includes(b.status)) return bad("Unknown status.");
  const st = { status: b.status, note: typeof b.note === "string" ? b.note.slice(0, 2000) : undefined, updatedAt: new Date().toISOString() };
  await setState(ctx.ws.id, id.slice(0, 40), st);
  return NextResponse.json({ ok: true, state: st });
}
