import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { saveWorkspace } from "@/lib/store";
import { bad, sameOrigin } from "@/lib/server";

const clamp = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return bad("Bad origin", 403);
  const ctx = await getContext();
  if (!ctx) return bad("Log in first.", 401);
  const b = await req.json().catch(() => ({}));
  const s = ctx.ws.settings;
  const feeRates: Record<string, number> = {};
  if (b.feeRates && typeof b.feeRates === "object")
    for (const [k, v] of Object.entries(b.feeRates).slice(0, 20)) feeRates[k.toLowerCase().slice(0, 30)] = clamp(v, 0, 10, 2);
  ctx.ws.settings = {
    feeRates: Object.keys(feeRates).length ? feeRates : s.feeRates,
    feeTolerancePct: clamp(b.feeTolerancePct, 0, 100, s.feeTolerancePct),
    settlementWindowDays: clamp(b.settlementWindowDays, 1, 15, s.settlementWindowDays),
    msmePaymentDays: clamp(b.msmePaymentDays, 15, 180, s.msmePaymentDays),
    bankRatePct: clamp(b.bankRatePct, 1, 15, s.bankRatePct),
    cashBuffer: clamp(b.cashBuffer, 0, 1e10, s.cashBuffer),
  };
  if (typeof b.name === "string" && b.name.trim()) ctx.ws.name = b.name.trim().slice(0, 120);
  await saveWorkspace(ctx.ws);
  return NextResponse.json({ ok: true, settings: ctx.ws.settings });
}
