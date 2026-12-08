import { requireContext } from "@/lib/auth";
import { getSourceMeta } from "@/lib/store";
import { Sources } from "@/components/Sources";

export const metadata = { title: "Data sources · MoneyOS" };

export default async function Page() {
  const { ws } = await requireContext();
  const meta = await getSourceMeta(ws.id);
  return <Sources meta={meta} sample={!!ws.sample} />;
}
