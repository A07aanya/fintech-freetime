import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { clearStates, putSource, saveWorkspace } from "@/lib/store";
import { generateSample } from "@/lib/sample";
import { bad, KINDS, sameOrigin } from "@/lib/server";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const data = generateSample();
  for (const k of KINDS) await putSource(ctx.ws.id, k, data[k], "sample-data.csv");
  await clearStates(ctx.ws.id);
  ctx.ws.sample = true;
  await saveWorkspace(ctx.ws);
  return NextResponse.json({ ok: true });
}
