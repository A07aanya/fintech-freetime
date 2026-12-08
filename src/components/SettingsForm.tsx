"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Settings } from "@/lib/types";

export function SettingsForm({ name, settings, apiKey: key0 }: { name: string; settings: Settings; apiKey: string }) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [biz, setBiz] = useState(name);
  const [rates, setRates] = useState(Object.entries(settings.feeRates));
  const [msg, setMsg] = useState("");
  const [apiKey, setApiKey] = useState(key0);
  const [reveal, setReveal] = useState(false);
  const [origin, setOrigin] = useState("https://your-app.vercel.app");
  useEffect(() => setOrigin(window.location.origin), []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...s, name: biz, feeRates: Object.fromEntries(rates.filter(([k]) => k.trim())) }) });
    setMsg(r.ok ? "Settings saved. Findings have been recalculated." : "Couldn't save. Check the values and try again.");
    router.refresh();
  }
  async function rotate() {
    if (!confirm("Create a new key? Anything using the old key will stop working.")) return;
    const r = await fetch("/api/settings/apikey", { method: "POST" });
    const j = await r.json(); setApiKey(j.apiKey); setReveal(true);
  }
  const num = (k: keyof Settings) => ({ value: String(s[k] ?? ""), onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) }) });
  const input = "mt-1 w-full rounded-md border border-rule bg-sheet px-3 py-2 text-[15px] outline-none focus:border-ink-2";

  return (
    <div className="max-w-3xl">
      <h1 className="display text-4xl font-semibold">Settings</h1>
      <form onSubmit={save} className="mt-8 space-y-8">
        <section className="rounded-[6px] bg-sheet p-6 shadow-[var(--shadow-sheet)]">
          <h2 className="display text-xl font-semibold">Business</h2>
          <label className="mt-4 block text-sm font-medium">Business name<input value={biz} onChange={(e) => setBiz(e.target.value)} className={input} /></label>
          <p className="mt-2 text-sm text-ink-3">Used to sign the reminder and dispute drafts.</p>
        </section>

        <section className="rounded-[6px] bg-sheet p-6 shadow-[var(--shadow-sheet)]">
          <h2 className="display text-xl font-semibold">Agreed gateway fees</h2>
          <p className="mt-1 text-[15px] text-ink-2">Your contracted fee as a percentage of the transaction, by payment method as it appears in your settlement report.</p>
          <div className="mt-4 space-y-2">
            {rates.map(([k, v], i) => (
              <div key={i} className="flex items-center gap-2">
                <input aria-label="Payment method" value={k} onChange={(e) => setRates(rates.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} className={input + " mt-0 flex-1"} />
                <input aria-label={`Fee for ${k}`} type="number" step="0.01" min="0" max="10" value={v} onChange={(e) => setRates(rates.map((r, j) => (j === i ? [r[0], Number(e.target.value)] : r)))} className={input + " num mt-0 w-28"} />
                <span className="text-ink-3">%</span>
                <button type="button" onClick={() => setRates(rates.filter((_, j) => j !== i))} className="px-2 text-sm text-ink-3 hover:text-bahi" aria-label={`Remove ${k}`}>Remove</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setRates([...rates, ["", 0]])} className="mt-3 text-sm font-semibold underline underline-offset-2">Add a method</button>
          <label className="mt-5 block text-sm font-medium">Allowed variance before flagging (%)<input type="number" step="1" {...num("feeTolerancePct")} className={input + " num w-40"} /></label>
        </section>

        <section className="grid gap-5 rounded-[6px] bg-sheet p-6 shadow-[var(--shadow-sheet)] sm:grid-cols-2">
          <h2 className="display text-xl font-semibold sm:col-span-2">Rules</h2>
          <label className="block text-sm font-medium">Days a settlement may take to reach the bank<input type="number" {...num("settlementWindowDays")} className={input + " num"} /></label>
          <label className="block text-sm font-medium">MSME payment limit (days)<input type="number" {...num("msmePaymentDays")} className={input + " num"} /></label>
          <label className="block text-sm font-medium">RBI bank rate (%) for MSME interest<input type="number" step="0.05" {...num("bankRatePct")} className={input + " num"} /><span className="mt-1 block font-normal text-ink-3">Check rbi.org.in for the current rate.</span></label>
          <label className="block text-sm font-medium">Minimum comfortable balance (₹)<input type="number" step="1000" {...num("cashBuffer")} className={input + " num"} /></label>
        </section>

        <div className="flex items-center gap-4">
          <button className="rounded-md bg-ink px-5 py-2.5 font-semibold text-sheet hover:bg-[#2a3550]">Save settings</button>
          {msg && <p role="status" className="text-[15px] text-ink-2">{msg}</p>}
        </div>
      </form>

      <section className="mt-10 rounded-[6px] bg-sheet p-6 shadow-[var(--shadow-sheet)]">
        <h2 className="display text-xl font-semibold">Ingest API</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-2">Push bank, settlement, invoice, GST or loan data from your accounting system or a scheduled script. CSV columns are matched the same way as uploads; rows are added to what&rsquo;s there.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <code className="num rounded-md bg-paper px-3 py-2 text-[13px]">{reveal ? apiKey : apiKey.slice(0, 8) + "•".repeat(24)}</code>
          <button onClick={() => setReveal(!reveal)} className="text-sm font-semibold underline underline-offset-2">{reveal ? "Hide" : "Show"}</button>
          <button onClick={rotate} className="text-sm text-ink-2 hover:text-bahi">Create a new key</button>
        </div>
        <pre className="mt-4 overflow-x-auto rounded-md bg-ink p-4 text-[12.5px] leading-relaxed text-sheet">{`curl -X POST ${origin}/api/ingest/bank \\
  -H "Authorization: Bearer ${reveal ? apiKey : "YOUR_API_KEY"}" \\
  -H "Content-Type: text/csv" \\
  --data-binary @statement.csv`}</pre>
        <p className="mt-2 text-sm text-ink-3">Endpoints: /api/ingest/bank, /settlements, /invoices, /gst, /loans. Add ?mode=replace to overwrite instead of append.</p>
      </section>
    </div>
  );
}
