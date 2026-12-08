import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getContext } from "@/lib/auth";

const ROWS: { d: string; t: string; book: string; bank: string; flag?: string }[] = [
  { d: "03 Nov", t: "PayGate payout SETL100217", book: "24,318.40", bank: "0.00", flag: "never credited" },
  { d: "05 Nov", t: "Kulkarni Auto · SCB/1052", book: "1,48,680.00", bank: "1,45,700.00", flag: "short by 2,980 · TDS?" },
  { d: "07 Nov", t: "Kraft Paper Mills · NEFT", book: "96,300.00", bank: "1,92,600.00", flag: "paid twice" },
  { d: "05 Nov", t: "Pragati Capital EMI", book: "38,500.00", bank: "39,850.00", flag: "+1,350 unexplained" },
  { d: "12 Nov", t: "Rent · Omkar Estates", book: "85,000.00", bank: "85,000.00" },
  { d: "14 Nov", t: "Sahyadri Foods · SCB/1058", book: "70,800.00", bank: "70,800.00" },
];

export default async function Home() {
  const ctx = await getContext();
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="flex items-center gap-2 text-[15px]">
          {ctx ? (
            <Link href="/app" className="rounded-md bg-ink px-4 py-2 font-medium text-sheet hover:bg-[#2a3550]">Open your workspace</Link>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-3 py-2 text-ink-2 hover:text-ink">Log in</Link>
              <Link href="/signup" className="rounded-md bg-ink px-4 py-2 font-medium text-sheet hover:bg-[#2a3550]">Create free account</Link>
            </>
          )}
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-10 lg:grid-cols-[1fr_1.08fr]">
        <div>
          <h1 className="display text-[2.7rem] font-semibold leading-[1.08] tracking-[-0.01em] text-ink sm:text-[3.4rem]">
            Find the money your books say you have and your bank says you don&rsquo;t.
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-ink-2">
            MoneyOS lines up your bank statement, UPI and gateway payouts, invoices, GSTR-1 and loan EMIs, then lists every
            rupee that doesn&rsquo;t match, largest first, with the letter to get it back.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href={ctx ? "/app" : "/signup"} className="rounded-md bg-bahi px-5 py-3 font-semibold text-sheet shadow-[var(--shadow-sheet)] hover:bg-[#8c0f24]">
              {ctx ? "Open your workspace" : "Reconcile your first month"}
            </Link>
            <span className="text-[15px] text-ink-3">Works with CSV exports from any Indian bank, Tally, Zoho Books or Vyapar.</span>
          </div>
        </div>

        <figure className="relative">
          <div className="margin-rule ruled overflow-hidden rounded-[6px] bg-sheet shadow-[var(--shadow-lift)]" style={{ ["--m" as string]: "3.6rem", ["--m-sm" as string]: "3.6rem" }}>
            <div className="flex items-baseline justify-between border-b border-rule py-4 pl-[4.6rem] pr-5">
              <span className="display text-lg font-semibold">November reconciliation</span>
              <span className="text-sm text-ink-3">Shreeyash Corrugated</span>
            </div>
            <table className="num w-full text-[13.5px]">
              <thead>
                <tr className="text-left text-ink-3">
                  <th className="py-2 pl-[4.6rem] font-medium">Entry</th>
                  <th className="hidden py-2 text-right font-medium sm:table-cell">Books</th>
                  <th className="py-2 pr-5 text-right font-medium">Bank</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r, i) => (
                  <tr key={i} className="h-12 align-middle">
                    <td className="relative pl-[4.6rem] pr-2">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-ink-3">{r.d}</span>
                      <span className={r.flag ? "text-ink" : "text-ink-2"}>{r.t}</span>
                      {r.flag && <span className="display block text-[13px] italic leading-tight text-bahi">{r.flag}</span>}
                    </td>
                    <td className="hidden whitespace-nowrap text-right text-ink-2 sm:table-cell">{r.book}</td>
                    <td className={`whitespace-nowrap pr-5 text-right ${r.flag ? "text-bahi" : "text-ink-2"}`}>
                      <span className="relative inline-block">
                        {r.bank}
                        {r.flag && (
                          <svg className="pointer-events-none absolute -inset-x-2 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+16px)] overflow-visible" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
                            <path className="ink-stroke" style={{ ["--len" as string]: 260, animationDelay: `${0.5 + i * 0.25}s` }} d="M6 16 C 8 3, 92 1, 95 14 C 97 27, 10 30, 4 18 C 2 12, 20 5, 40 4" fill="none" stroke="#a3122a" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
                          </svg>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-baseline justify-between border-t-2 border-double border-ink/70 py-4 pl-[4.6rem] pr-5">
              <span className="text-[15px] text-ink-2">Recoverable this month</span>
              <span className="display num text-2xl font-semibold text-bahi">₹1,24,948</span>
            </div>
          </div>
          <figcaption className="mt-3 pl-1 text-sm text-ink-3">An example from the built-in sample business.</figcaption>
        </figure>
      </section>

      <section className="border-y border-rule bg-sheet">
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-6 py-20 md:grid-cols-3">
          <div className="md:col-span-1">
            <h2 className="display text-3xl font-semibold leading-tight">What it catches</h2>
            <p className="mt-4 max-w-sm leading-relaxed text-ink-2">
              Thirteen checks run every time you add data. Each finding shows the evidence, the rupee impact and what to do next.
            </p>
          </div>
          <dl className="grid gap-x-10 gap-y-7 sm:grid-cols-2 md:col-span-2">
            {[
              ["Payouts that never arrived", "A gateway or UPI settlement marked paid with no matching bank credit."],
              ["Overcharged fees", "MDR above your agreed rate, grouped by month and method."],
              ["Duplicate debits", "The same vendor or UPI payment going out twice."],
              ["Overdue and short-paid invoices", "With MSMED Act interest worked out and TDS short-pays told apart."],
              ["EMI problems", "Missed instalments, bounce charges and amounts that quietly changed."],
              ["GST gaps", "Invoices missing from GSTR-1, value mismatches, and entries your books don't have."],
              ["Money nobody explained", "Credits with no invoice, which often means unbooked sales."],
              ["Cash running short", "A 60-day projection from your balance, receivables, run-rate and EMIs."],
            ].map(([t, d]) => (
              <div key={t} className="border-l-2 border-bahi/60 pl-4">
                <dt className="font-semibold text-ink">{t}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-ink-2">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="display text-3xl font-semibold">How a month gets closed</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {[
            ["Add your exports", "Upload CSVs from net banking, your gateway dashboard and your accounting software. Columns are matched for you, or push data in through the API."],
            ["Review what doesn't add up", "Findings are ranked by rupees at stake. Open one to see the exact entries on both sides."],
            ["Recover it", "Send the drafted reminder, gateway query or bank dispute, then mark it resolved. Export the full list for your CA."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="display mt-0.5 text-3xl font-semibold leading-none text-thread">{i + 1}</span>
              <div>
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1.5 leading-relaxed text-ink-2">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-14 max-w-3xl border-t border-rule pt-6 text-[15px] leading-relaxed text-ink-3">
          MoneyOS reads the files you give it. It never moves money, holds funds or connects to your bank on its own. Findings are
          prompts to check, not legal or tax advice; confirm anything you act on with your CA.
        </p>
      </section>
    </main>
  );
}
