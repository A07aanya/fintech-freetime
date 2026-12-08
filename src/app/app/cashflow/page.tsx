import { requireContext } from "@/lib/auth";
import { loadAnalysisById } from "@/lib/server";
import { EmptyState } from "@/components/EmptyState";
import { ForecastChart } from "@/components/ForecastChart";
import { inr, fmtDate } from "@/lib/format";

export const metadata = { title: "Cash flow · MoneyOS" };

export default async function Page() {
  const { ws } = await requireContext();
  const a = await loadAnalysisById(ws.id);
  if (!a.hasData) return <EmptyState />;
  const weeks: { start: string; end: string; inflow: number; outflow: number; close: number }[] = [];
  for (let i = 0; i < a.forecast.length; i += 7) {
    const w = a.forecast.slice(i, i + 7);
    weeks.push({ start: w[0].date, end: w.at(-1)!.date, inflow: w.reduce((s, p) => s + p.inflow, 0), outflow: w.reduce((s, p) => s + p.outflow, 0), close: w.at(-1)!.balance });
  }
  const min = a.forecast.reduce((m, p) => (p.balance < m.balance ? p : m), a.forecast[0]);
  return (
    <div className="space-y-8">
      <header>
        <h1 className="display text-4xl font-semibold">Cash flow</h1>
        <p className="mt-2 max-w-2xl leading-relaxed text-ink-2">
          A 60-day projection starting from your latest bank balance. Lowest point: <span className="num font-semibold text-ink">{inr(min.balance)}</span> on {fmtDate(min.date)}.
        </p>
      </header>
      <section className="rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-sheet)] sm:p-6">
        <ForecastChart points={a.forecast} buffer={ws.settings.cashBuffer} opening={a.stats.openingBalance} asOf={a.asOf} height={300} />
      </section>
      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <section className="margin-rule overflow-x-auto rounded-[6px] bg-sheet shadow-[var(--shadow-sheet)]">
          <h2 className="display border-b border-rule py-4 pl-8 sm:pl-14 pr-5 text-xl font-semibold">Week by week</h2>
          <table className="num w-full text-[14px]">
            <thead><tr className="text-left text-ink-3"><th className="py-2 pl-8 sm:pl-14 font-medium">Week</th><th className="py-2 text-right font-medium">Money in</th><th className="py-2 text-right font-medium">Money out</th><th className="py-2 pr-5 text-right font-medium">Closing</th></tr></thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.start} className="border-t border-rule-2">
                  <td className="py-2.5 pl-8 sm:pl-14">{fmtDate(w.start)}</td>
                  <td className="py-2.5 text-right text-leaf">{inr(w.inflow)}</td>
                  <td className="py-2.5 text-right">{inr(w.outflow)}</td>
                  <td className={`py-2.5 pr-5 text-right font-semibold ${w.close < ws.settings.cashBuffer ? "text-bahi" : ""}`}>{inr(w.close)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="rounded-[6px] bg-sheet p-5 shadow-[var(--shadow-sheet)]">
          <h2 className="display text-xl font-semibold">Assumptions</h2>
          <ul className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-2">
            <li>Starting balance <span className="num font-semibold text-ink">{inr(a.stats.openingBalance)}</span>, the last balance in your bank statement.</li>
            <li>Spending continues at <span className="num font-semibold text-ink">{inr(a.stats.monthlyBurn)}</span> a month, the average of the last 90 days excluding EMIs and one-off items such as advances or asset purchases.</li>
            <li>Gateway and UPI payouts continue at their recent daily rate.</li>
            <li>Open invoices are counted at their likely value: 85% if not yet due, 60% if up to 30 days late, 35% up to 90 days, 10% beyond.</li>
            <li>Scheduled EMIs leave on their due dates.</li>
          </ul>
          <p className="mt-4 text-sm text-ink-3">Change your minimum comfortable balance under Settings.</p>
        </section>
      </div>
    </div>
  );
}
