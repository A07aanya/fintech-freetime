"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/app", label: "Overview" },
  { href: "/app/exceptions", label: "Findings" },
  { href: "/app/cashflow", label: "Cash flow" },
  { href: "/app/sources", label: "Data sources" },
  { href: "/app/settings", label: "Settings" },
];

export function Nav({ business, email, openCount }: { business: string; email: string; openCount: number }) {
  const path = usePathname();
  const router = useRouter();
  const active = (h: string) => (h === "/app" ? path === "/app" : path.startsWith(h));
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }
  return (
    <aside className="bg-ink text-sheet lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col">
      <div className="flex items-center justify-between px-5 py-4 lg:block lg:py-6">
        <Link href="/app" aria-label="Overview"><Logo light /></Link>
        <button onClick={logout} className="text-sm text-sheet/70 hover:text-sheet lg:hidden">Log out</button>
      </div>
      <p className="hidden px-5 text-[13px] leading-snug text-sheet/60 lg:block">{business}</p>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:mt-6 lg:flex-col lg:overflow-visible lg:pb-0">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active(l.href) ? "page" : undefined}
            className={`flex shrink-0 items-center justify-between rounded-md px-3 py-2 text-[15px] ${active(l.href) ? "bg-sheet/12 font-semibold text-sheet" : "text-sheet/75 hover:bg-sheet/6 hover:text-sheet"}`}
          >
            {l.label}
            {l.href === "/app/exceptions" && openCount > 0 && (
              <span className="num ml-2 rounded-full bg-bahi px-2 py-0.5 text-xs font-semibold text-sheet">{openCount}</span>
            )}
          </Link>
        ))}
      </nav>
      <div className="mt-auto hidden border-t border-sheet/10 px-5 py-4 lg:block">
        <p className="truncate text-[13px] text-sheet/60">{email}</p>
        <button onClick={logout} className="mt-1 text-sm text-sheet/80 hover:text-sheet">Log out</button>
      </div>
    </aside>
  );
}
