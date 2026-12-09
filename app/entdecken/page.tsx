import type { Metadata } from "next";
import { DiscoverScreen } from "@/components/screens/discover-screen";

export const metadata: Metadata = { title: "Entdecken · Teller" };

export default function Page() {
  return <DiscoverScreen />;
}
