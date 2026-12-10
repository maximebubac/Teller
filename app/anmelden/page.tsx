import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/components/screens/login-screen";

export const metadata: Metadata = { title: "Anmelden · Teller" };

export default function Page() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}
