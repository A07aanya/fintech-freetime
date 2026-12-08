"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function EmptyState() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function loadSample() {
    setBusy(true);
    await fetch("/api/sample", { method: "POST" });
    router.refresh();
  }
  return (
    <div className="margin-rule ruled rounded-[6px] bg-sheet py-12 pl-12 pr-6 sm:pl-16 sm:pr-8 shadow-[var(--shadow-sheet)]">
      <h1 className="display text-3xl font-semibold">Your ledger is empty</h1>
      <p className="mt-3 max-w-xl leading-relaxed text-ink-2">
        Add at least a bank statement. Each extra source (gateway payouts, invoices, GSTR-1, loan schedule) unlocks more checks.
        Or explore first with four months of data from a fictional packaging manufacturer.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/app/sources" className="rounded-md bg-ink px-4 py-2.5 font-semibold text-sheet hover:bg-[#2a3550]">Add your files</Link>
        <button onClick={loadSample} disabled={busy} className="rounded-md border border-ink/25 bg-sheet px-4 py-2.5 font-semibold text-ink hover:border-ink/50 disabled:opacity-60">
          {busy ? "Loading sample…" : "Load the sample business"}
        </button>
      </div>
    </div>
  );
}
