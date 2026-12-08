import { requireContext } from "@/lib/auth";
import { loadAnalysisById } from "@/lib/server";
import { EmptyState } from "@/components/EmptyState";
import { Findings } from "@/components/Findings";

export const metadata = { title: "Findings · MoneyOS" };

export default async function Page({ searchParams }: { searchParams: Promise<{ open?: string; group?: string }> }) {
  const { ws } = await requireContext();
  const a = await loadAnalysisById(ws.id);
  const sp = await searchParams;
  if (!a.hasData) return <EmptyState />;
  return <Findings items={a.items} business={ws.name} initialOpen={sp.open} initialGroup={sp.group} />;
}
