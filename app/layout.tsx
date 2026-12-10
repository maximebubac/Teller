import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { TellerProvider } from "@/components/teller-provider";
import { TabBar } from "@/components/tab-bar";
import { Pwa } from "@/components/pwa";
import { cookies } from "next/headers";
import { loadAppData, PLZ_COOKIE, sanitizePlz } from "@/lib/data/app-data";
import { getDb } from "@/lib/db/client";
import { configuredPassword, SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

// Rezepte, Preise und Angebote kommen aus der lokalen Datenbank – bei jedem Aufruf frisch, nicht beim Build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teller",
  description: "Abendessen für die Woche – nach Budget, Rezepten und Wochenangeboten.",
  applicationName: "Teller",
  appleWebApp: { capable: true, title: "Teller", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const jar = await cookies();
  const password = configuredPassword();
  // Geschützt und nicht angemeldet (nur die Anmeldeseite kommt so weit): keine Daten mitschicken
  if (password && !(await verifySessionToken(jar.get(SESSION_COOKIE)?.value, password))) {
    return (
      <html lang="de">
        <body>
          <div className="mx-auto min-h-dvh w-full max-w-[480px]">{children}</div>
        </body>
      </html>
    );
  }
  const plz = sanitizePlz(jar.get(PLZ_COOKIE)?.value);
  const data = await loadAppData(await getDb(), plz);
  return (
    <html lang="de">
      <body>
        <TellerProvider data={data}>
          <div className="mx-auto min-h-dvh w-full max-w-[480px]">{children}</div>
          <TabBar />
          <Pwa />
        </TellerProvider>
      </body>
    </html>
  );
}
