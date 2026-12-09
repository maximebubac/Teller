import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { TellerProvider } from "@/components/teller-provider";
import { TabBar } from "@/components/tab-bar";
import { getDb } from "@/lib/db/client";
import { listRecipes } from "@/lib/db/recipes-repo";

// Rezepte kommen aus der lokalen Datenbank – bei jedem Aufruf frisch, nicht beim Build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teller",
  description: "Abendessen für die Woche – nach Budget, Rezepten und Wochenangeboten.",
  applicationName: "Teller",
  appleWebApp: { capable: true, title: "Teller", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const recipes = await listRecipes(await getDb());
  return (
    <html lang="de">
      <body>
        <TellerProvider recipes={recipes}>
          <div className="mx-auto min-h-dvh w-full max-w-[480px]">{children}</div>
          <TabBar />
        </TellerProvider>
      </body>
    </html>
  );
}
