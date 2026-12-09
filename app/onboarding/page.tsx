import type { Metadata } from "next";
import { SettingsScreen } from "@/components/screens/settings-screen";

export const metadata: Metadata = { title: "Einstellungen · Teller" };

export default function Page() {
  return <SettingsScreen />;
}
