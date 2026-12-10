import type { Metadata } from "next";
import { Suspense } from "react";
import { OfferImportScreen } from "@/components/screens/offer-import-screen";

export const metadata: Metadata = { title: "Angebote übernehmen · Teller" };

export default function Page() {
  return (
    <Suspense>
      <OfferImportScreen />
    </Suspense>
  );
}
