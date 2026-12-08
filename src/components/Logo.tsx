export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${light ? "text-sheet" : "text-ink"}`}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect x="1" y="1" width="24" height="24" rx="3" fill="#a3122a" />
        <path d="M8 1v24M10 1v24" stroke="#f3d9a0" strokeWidth="1" />
        <path d="M13.5 8h7M13.5 13h7M13.5 18h4.5" stroke="#fbfbf8" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="display text-[1.35rem] font-semibold tracking-tight">MoneyOS</span>
    </span>
  );
}
