import type { Metadata } from "next";
import { ReceiptScreen } from "@/components/screens/receipt-screen";

export const metadata: Metadata = { title: "Kassenbon · Teller" };

export default function Page() {
  return <ReceiptScreen />;
}
