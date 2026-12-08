import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getUser, getWorkspace } from "./store";

const COOKIE = "mos_session";
const devSecret = "dev-only-secret-change-me-dev-only-secret-change-me";
export const secretConfigured = Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32);
const key = new TextEncoder().encode(process.env.SESSION_SECRET || devSecret);

export async function createSession(uid: string) {
  const token = await new SignJWT({ uid }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("14d").sign(key);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 14,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return typeof payload.uid === "string" ? payload.uid : null;
  } catch {
    return null;
  }
}

export async function getContext() {
  const uid = await currentUserId();
  if (!uid) return null;
  const user = await getUser(uid);
  if (!user) return null;
  const ws = await getWorkspace(user.wsId);
  if (!ws) return null;
  return { user, ws };
}

const getContextCached = cache(getContext);

export async function requireContext() {
  const ctx = await getContextCached();
  if (!ctx) redirect("/login");
  return ctx;
}
