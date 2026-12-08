import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { clearSource, clearStates, saveWorkspace } from "@/lib/store";
import { bad, KINDS, sameOrigin } from "@/lib/server";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  for (const k of KINDS) await clearSource(ctx.ws.id, k);
  await clearStates(ctx.ws.id);
  ctx.ws.sample = false;
  await saveWorkspace(ctx.ws);
  return NextResponse.json({ ok: true });
}
