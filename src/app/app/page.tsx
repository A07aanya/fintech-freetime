import Link from "next/link";
import { requireContext } from "@/lib/auth";
import { loadAnalysisById } from "@/lib/server";
import { inr, inrShort, fmtDate } from "@/lib/format";
import { TYPE_LABEL } from "@/lib/types";
import { GROUPS } from "@/lib/groups";
import { EmptyState } from "@/components/EmptyState";
import { ForecastChart } from "@/components/ForecastChart";

export const metadata = { title: "Overview · MoneyOS" };

const SEV: Record<string, string> = { high: "bg-bahi", medium: "bg-thread", low: "bg-ink-3/60" };

export default async function Overview() {
  const { ws } = await requireContext();
  const a = await loadAnalysisById(ws.id);
  if (!a.hasData) return <EmptyState />;

  const open = a.items.filter((i) => i.state.status === "open" || i.state.status === "in_progress");
  const resolved = a.items.filter((i) => i.state.status === "resolved");
  const atStake = open.reduce((s, i) => s + i.impact, 0);
  const recovered = resolved.reduce((s, i) => s + i.impact, 0);
  const groups = GROUPS.map((g) => {
    const items = open.filter((i) => g.types.includes(i.type));
    return { ...g, n: items.length, sum: items.reduce((s, i) => s + i.impact, 0) };
  });
  const byType = Object.entries(
    open.reduce<Record<string, { n: number; sum: number }>>((m, i) => {
      (m[i.type] ||= { n: 0, sum: 0 }); m[i.type].n++; m[i.type].sum += i.impact; return m;
    }, {}),
  ).sort((x, y) => y[1].sum - x[1].sum);
  const maxType = byType[0]?.[1].sum || 1;
  const in30 = a.forecast[29]?.balance ?? a.stats.openingBalance;

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[15px] text-ink-2">{ws.name} · reconciled up to {fmtDate(a.asOf)}</p>
          <h1 className="display mt-1 text-[2.4rem] font-semibold leading-tight sm:text-5xl">
            <span className="num">{inr(atStake)}</span> doesn&rsquo;t add up
          </h1>
          <p className="mt-2 text-ink-2">
            across {open.length} open finding{open.length === 1 ? "" : "s"}
            {recovered > 0 && <> · <span className="text-leaf">{inr(recovered)} resolved so far</span></>}
          </p>
        </div>
        <a href="/api/report" className="rounded-md border border-ink/25 bg-sheet px-4 py-2 text-[15px] font-medium hover:border-ink/50">Download report (CSV)</a>
      </header>

      <section className="grid gap-px overflow-hidden rounded-[6px] bg-rule shadow-[var(--shadow-sheet)] sm:grid-cols-2 lg:grid-cols-4">
        {groups.map((g) => (
          <Link key={g.key} href={`/app/exceptions?group=${g.key}`} className="group bg-sheet p-5 hover:bg-[#fffffd]">
            <p className="text-[15px] font-semibold">{g.label}</p>
            <p className={`display num mt-2 text-3xl font-semibold ${g.key === "recover" && g.sum > 0 ? "text-bahi" : ""}`}>{inrShort(g.sum)}</p>
            <p className="mt-1 text-sm text-ink-3">{g.n} finding{g.n === 1 ? "" : "s"} · {g.blurb}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <section className="margin-rule rounded-[6px] bg-sheet shadow-[var(--shadow-sheet)]">
          <div className="flex items-baseline justify-between border-b border-rule py-4 pl-8 sm:pl-14 pr-5">
            <h2 className="display text-xl font-semibold">Largest first</h2>
            <Link href="/app/exceptions" className="text-sm font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline">All findings</Link>
          </div>
          <ul>
            {open.slice(0, 8).map((e) => (
              <li key={e.id} className="border-b border-rule-2 last:border-0">
                <Link href={`/app/exceptions?open=${e.id}`} className="flex items-start gap-4 py-3.5 pl-8 sm:pl-14 pr-5 hover:bg-paper/60">
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${SEV[e.severity]}`} aria-label={`${e.severity} severity`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug text-ink">{e.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-3">{TYPE_LABEL[e.type]} · {fmtDate(e.date)}</span>
                  </span>
                  <span className="num shrink-0 text-[15px] font-semibold">{inr(e.impact)}</span>
                </Link>
              </li>
            ))}
            {!open.length && <li className="py-10 pl-8 sm:pl-14 pr-5 text-ink-2">Nothing open. Every finding has been resolved or set aside.</li>}
          </ul>
        </section>

        <div className="space-y-8">
          <section className="rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-sheet)]">
            <h2 className="display text-xl font-semibold">Where it&rsquo;s leaking</h2>
            <ul className="mt-4 space-y-3">
              {byType.map(([t, v]) => (
                <li key={t}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{TYPE_LABEL[t as keyof typeof TYPE_LABEL]} <span className="text-ink-3">({v.n})</span></span>
                    <span className="num font-medium">{inrShort(v.sum)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-rule-2">
                    <div className="h-1.5 rounded-full bg-ink" style={{ width: `${Math.max(3, (v.sum / maxType) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-sheet)]">
            <h2 className="display text-xl font-semibold">Matching coverage</h2>
            <dl className="mt-3 space-y-2 text-[15px]">
              <div className="flex justify-between"><dt className="text-ink-2">Bank entries read</dt><dd className="num">{a.stats.bankTxns.toLocaleString("en-IN")}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-2">Settlements found in bank</dt><dd className="num">{a.stats.settlementsMatched} of {a.stats.settlementsTotal}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-2">Invoices matched to receipts</dt><dd className="num">{a.stats.invoicesPaid} of {a.stats.invoicesTotal}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-2">Receivables open</dt><dd className="num">{inr(a.stats.receivablesOpen)}</dd></div>
            </dl>
          </section>
        </div>
      </div>

      <section className="rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-sheet)] sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display text-xl font-semibold">Cash over the next 60 days</h2>
          <p className="text-sm text-ink-2">Today <span className="num font-semibold text-ink">{inr(a.stats.openingBalance)}</span> · in 30 days <span className={`num font-semibold ${in30 < ws.settings.cashBuffer ? "text-bahi" : "text-ink"}`}>{inr(in30)}</span></p>
        </div>
        <div className="mt-4"><ForecastChart points={a.forecast} buffer={ws.settings.cashBuffer} opening={a.stats.openingBalance} asOf={a.asOf} /></div>
        <Link href="/app/cashflow" className="mt-2 inline-block text-sm font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline">See the assumptions</Link>
      </section>
    </div>
  );
}
