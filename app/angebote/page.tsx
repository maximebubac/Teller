import type { Metadata } from "next";
import { OffersScreen } from "@/components/screens/offers-screen";

export const metadata: Metadata = { title: "Angebote · Teller" };

export default function Page() {
  return <OffersScreen />;
}
