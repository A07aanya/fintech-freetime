"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Something went wrong. Try again.");
    router.push("/app");
    router.refresh();
  }
  const field = "mt-1.5 w-full rounded-md border border-rule bg-sheet px-3 py-2.5 text-[15px] outline-none focus:border-ink-2";
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <Link href="/" aria-label="MoneyOS home"><Logo /></Link>
      <form onSubmit={submit} className="margin-rule mt-8 w-full max-w-[26rem] rounded-[6px] bg-sheet py-8 pl-8 sm:pl-14 pr-7 shadow-[var(--shadow-lift)]">
        <h1 className="display text-2xl font-semibold">{mode === "login" ? "Log in" : "Create your account"}</h1>
        <p className="mt-1 text-[15px] text-ink-2">{mode === "login" ? "Welcome back." : "Free while in early access. No card needed."}</p>
        <div className="mt-6 space-y-4">
          {mode === "signup" && (
            <>
              <label className="block text-sm font-medium">Your name<input name="name" className={field} autoComplete="name" /></label>
              <label className="block text-sm font-medium">Business name<input name="business" required className={field} autoComplete="organization" /></label>
            </>
          )}
          <label className="block text-sm font-medium">Email<input name="email" type="email" required className={field} autoComplete="email" /></label>
          <label className="block text-sm font-medium">Password
            <input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} className={field} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          </label>
        </div>
        {err && <p role="alert" className="mt-4 rounded-md bg-bahi-soft px-3 py-2 text-sm text-bahi">{err}</p>}
        <button disabled={busy} className="mt-6 w-full rounded-md bg-ink py-2.5 font-semibold text-sheet hover:bg-[#2a3550] disabled:opacity-60">
          {busy ? "One moment…" : mode === "login" ? "Log in" : "Create account"}
        </button>
        <p className="mt-5 text-sm text-ink-2">
          {mode === "login" ? <>New here? <Link className="font-medium text-ink underline underline-offset-2" href="/signup">Create an account</Link></> : <>Already have an account? <Link className="font-medium text-ink underline underline-offset-2" href="/login">Log in</Link></>}
        </p>
      </form>
    </main>
  );
}
