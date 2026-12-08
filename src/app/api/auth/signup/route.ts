import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "crypto";
import { createSession } from "@/lib/auth";
import { getUserIdByEmail, rateLimit, saveUser, saveWorkspace } from "@/lib/store";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { bad, sameOrigin } from "@/lib/server";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const name = String(b.name || "").trim().slice(0, 80);
  const business = String(b.business || "").trim().slice(0, 120);
  const password = String(b.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("Enter a valid email address.");
  if (password.length < 8) return bad("Use at least 8 characters for the password.");
  if (!business) return bad("Enter your business name.");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  if (!(await rateLimit("signup:" + ip, 10, 3600))) return bad("Too many sign-ups from this network. Try again in an hour.", 429);
  if (await getUserIdByEmail(email)) return bad("An account with this email already exists. Log in instead.", 409);
  const now = new Date().toISOString();
  const wsId = randomUUID();
  await saveWorkspace({ id: wsId, name: business, settings: DEFAULT_SETTINGS, apiKey: "mos_" + randomBytes(20).toString("hex"), createdAt: now, updatedAt: now });
  const id = randomUUID();
  await saveUser({ id, email, name: name || email.split("@")[0], hash: await bcrypt.hash(password, 10), wsId, createdAt: now });
  await createSession(id);
  return NextResponse.json({ ok: true });
}
