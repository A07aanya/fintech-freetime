import { requireContext } from "@/lib/auth";
import { SettingsForm } from "@/components/SettingsForm";

export const metadata = { title: "Settings · MoneyOS" };

export default async function Page() {
  const { ws } = await requireContext();
  return <SettingsForm name={ws.name} settings={ws.settings} apiKey={ws.apiKey} />;
}
