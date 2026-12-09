import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { TellerProvider } from "@/components/teller-provider";
import { TabBar } from "@/components/tab-bar";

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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de">
      <body>
        <TellerProvider>
          <div className="mx-auto min-h-dvh w-full max-w-[480px]">{children}</div>
          <TabBar />
        </TellerProvider>
      </body>
    </html>
  );
}
