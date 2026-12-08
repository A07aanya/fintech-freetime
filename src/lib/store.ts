import "server-only";
import { Redis } from "@upstash/redis";
import type { ExceptionState, Settings, SourceData, SourceKind } from "./types";
import { DEFAULT_SETTINGS } from "./types";

// Storage: Upstash Redis when configured (Vercel's Upstash integration sets KV_REST_API_*),
// otherwise an in-process map so the app still runs locally. The in-memory store is not
// durable and is flagged in the UI.

interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  incrWithTtl(key: string, ttlSec: number): Promise<number>;
}

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const durable = Boolean(url && token);

function redisKV(): KV {
  const r = new Redis({ url: url!, token: token! });
  return {
    get: async <T,>(k: string) => (await r.get<T>(k)) ?? null,
    set: async (k, v) => { await r.set(k, v); },
    del: async (k) => { await r.del(k); },
    incrWithTtl: async (k, ttl) => { const n = await r.incr(k); if (n === 1) await r.expire(k, ttl); return n; },
  };
}

function memoryKV(): KV {
  const g = globalThis as unknown as { __mos?: Map<string, { v: string; exp?: number }> };
  const m = (g.__mos ??= new Map());
  const live = (k: string) => { const e = m.get(k); if (e?.exp && e.exp < Date.now()) { m.delete(k); return undefined; } return e; };
  return {
    get: async <T,>(k: string) => { const e = live(k); return e ? (JSON.parse(e.v) as T) : null; },
    set: async (k, v) => { m.set(k, { v: JSON.stringify(v) }); },
    del: async (k) => { m.delete(k); },
    incrWithTtl: async (k, ttl) => { const e = live(k); const n = (e ? Number(JSON.parse(e.v)) : 0) + 1; m.set(k, { v: String(n), exp: e?.exp ?? Date.now() + ttl * 1000 }); return n; },
  };
}

export const kv: KV = durable ? redisKV() : memoryKV();
const P = "mos:"; // key prefix so the store can be shared safely

export interface User { id: string; email: string; name: string; hash: string; wsId: string; createdAt: string }
export interface Workspace { id: string; name: string; settings: Settings; apiKey: string; createdAt: string; updatedAt: string; sample?: boolean }
export interface SourceMeta { kind: SourceKind; rows: number; fileName: string; importedAt: string }

export const getUserIdByEmail = (email: string) => kv.get<string>(P + "email:" + email.toLowerCase());
export const getUser = (id: string) => kv.get<User>(P + "user:" + id);
export async function saveUser(u: User) {
  await kv.set(P + "user:" + u.id, u);
  await kv.set(P + "email:" + u.email.toLowerCase(), u.id);
}

export const getWorkspace = async (id: string) => {
  const w = await kv.get<Workspace>(P + "ws:" + id);
  if (w) w.settings = { ...DEFAULT_SETTINGS, ...w.settings, feeRates: { ...DEFAULT_SETTINGS.feeRates, ...(w.settings?.feeRates || {}) } };
  return w;
};
export async function saveWorkspace(w: Workspace) {
  w.updatedAt = new Date().toISOString();
  await kv.set(P + "ws:" + w.id, w);
  await kv.set(P + "apikey:" + w.apiKey, w.id);
}
export const workspaceByApiKey = (key: string) => kv.get<string>(P + "apikey:" + key);
export async function rotateApiKey(w: Workspace, newKey: string) {
  await kv.del(P + "apikey:" + w.apiKey);
  w.apiKey = newKey;
  await saveWorkspace(w);
}

const KINDS: SourceKind[] = ["bank", "settlements", "invoices", "gst", "loans"];

export async function getSources(wsId: string): Promise<SourceData> {
  const parts = await Promise.all(KINDS.map((k) => kv.get<unknown[]>(P + `ws:${wsId}:src:${k}`)));
  return Object.fromEntries(KINDS.map((k, i) => [k, parts[i] || []])) as unknown as SourceData;
}
export async function getSourceMeta(wsId: string): Promise<Partial<Record<SourceKind, SourceMeta>>> {
  return (await kv.get<Partial<Record<SourceKind, SourceMeta>>>(P + `ws:${wsId}:meta`)) || {};
}
export async function putSource(wsId: string, kind: SourceKind, rows: unknown[], fileName: string, mode: "replace" | "append" = "replace") {
  let next = rows;
  if (mode === "append") {
    const prev = (await kv.get<{ id: string }[]>(P + `ws:${wsId}:src:${kind}`)) || [];
    const ids = new Set(prev.map((r) => r.id));
    next = [...prev, ...(rows as { id: string }[]).filter((r) => !ids.has(r.id))];
  }
  await kv.set(P + `ws:${wsId}:src:${kind}`, next);
  const meta = await getSourceMeta(wsId);
  meta[kind] = { kind, rows: next.length, fileName, importedAt: new Date().toISOString() };
  await kv.set(P + `ws:${wsId}:meta`, meta);
  return next.length;
}
export async function clearSource(wsId: string, kind: SourceKind) {
  await kv.del(P + `ws:${wsId}:src:${kind}`);
  const meta = await getSourceMeta(wsId);
  delete meta[kind];
  await kv.set(P + `ws:${wsId}:meta`, meta);
}

export async function getStates(wsId: string) {
  return (await kv.get<Record<string, ExceptionState>>(P + `ws:${wsId}:state`)) || {};
}
export async function setState(wsId: string, excId: string, st: ExceptionState) {
  const all = await getStates(wsId);
  all[excId] = st;
  await kv.set(P + `ws:${wsId}:state`, all);
}
export async function clearStates(wsId: string) { await kv.del(P + `ws:${wsId}:state`); }

export const rateLimit = (key: string, max: number, windowSec: number) =>
  kv.incrWithTtl(P + "rl:" + key, windowSec).then((n) => n <= max);
