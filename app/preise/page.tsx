import type { Metadata } from "next";
import { PricesScreen } from "@/components/screens/prices-screen";

export const metadata: Metadata = { title: "Preise · Teller" };

export default function Page() {
  return <PricesScreen />;
}
