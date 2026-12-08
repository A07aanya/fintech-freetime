import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSession } from "@/lib/auth";
import { getUser, getUserIdByEmail, rateLimit } from "@/lib/store";
import { bad, sameOrigin } from "@/lib/server";

const DUMMY = bcrypt.hashSync("timing-equaliser", 10);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");
  if (!(await rateLimit("login:" + email, 8, 900))) return bad("Too many attempts. Wait 15 minutes and try again.", 429);
  const id = await getUserIdByEmail(email);
  const user = id ? await getUser(id) : null;
  const ok = user ? await bcrypt.compare(password, user.hash) : await bcrypt.compare(password, DUMMY);
  if (!user || !ok) return bad("Email or password is incorrect.", 401);
  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
