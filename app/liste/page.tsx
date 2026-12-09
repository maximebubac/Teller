import type { Metadata } from "next";
import { ListScreen } from "@/components/screens/list-screen";

export const metadata: Metadata = { title: "Einkaufsliste · Teller" };

export default function Page() {
  return <ListScreen />;
}
