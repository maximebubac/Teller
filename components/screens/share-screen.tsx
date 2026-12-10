"use client";

import Link from "next/link";
import { ImportField } from "./discover-screen";
import { PageHeader } from "../ui/page-header";

/** Über „Teilen“ geöffnet: Link sofort importieren, danach zum Rezept. */
export function ShareScreen({ link }: { link: string | null }) {
  return (
    <main className="px-5 pb-tabbar">
      <PageHeader label="Geteilt mit Teller" title="Rezept übernehmen" />
      {link ? (
        <ImportField initialUrl={link} autoStart />
      ) : (
        <>
          <p className="mb-4 rounded-[14px] bg-card px-4 py-3 text-[15px] text-ink-2">
            Im geteilten Inhalt war kein Link. Füge den Link zum Video oder Rezept hier ein.
          </p>
          <ImportField />
        </>
      )}
      <Link href="/entdecken" className="mt-6 inline-flex min-h-11 items-center text-[15px] text-ink-2 hover:text-ink">
        Zu Entdecken
      </Link>
    </main>
  );
}
