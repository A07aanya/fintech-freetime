import { Nav } from "@/components/Nav";
import { requireContext, secretConfigured } from "@/lib/auth";
import { loadAnalysisById } from "@/lib/server";
import { durable } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, ws } = await requireContext();
  const a = await loadAnalysisById(ws.id);
  const open = a.items.filter((i) => i.state.status === "open" || i.state.status === "in_progress").length;
  return (
    <div className="min-h-screen">
      <Nav business={ws.name} email={user.email} openCount={open} />
      <div className="lg:pl-60">
        {(!durable || !secretConfigured) && (
          <div className="border-b border-thread/30 bg-thread-soft px-6 py-2.5 text-sm text-[#6b4d12]">
            {!durable
              ? "Storage isn't connected, so data lives in server memory and can disappear. Connect an Upstash Redis store to this project in Vercel to keep it."
              : "SESSION_SECRET isn't set. Add a long random value in your Vercel environment variables."}
          </div>
        )}
        {ws.sample && (
          <div className="border-b border-rule bg-sheet px-6 py-2.5 text-sm text-ink-2">
            You&rsquo;re looking at a fictional sample business. Replace it with your own files under Data sources.
          </div>
        )}
        <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
