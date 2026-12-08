import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getContext } from "@/lib/auth";
import { rotateApiKey } from "@/lib/store";
import { bad, sameOrigin } from "@/lib/server";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  await rotateApiKey(ctx.ws, "mos_" + randomBytes(20).toString("hex"));
  return NextResponse.json({ ok: true, apiKey: ctx.ws.apiKey });
}
