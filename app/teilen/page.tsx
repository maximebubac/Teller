import type { Metadata } from "next";
import { ShareScreen } from "@/components/screens/share-screen";
import { linkFromShare } from "@/lib/recipes/shared-link";

export const metadata: Metadata = { title: "Rezept übernehmen · Teller" };

type Params = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value)?.slice(0, 4000) ?? null;
}

/** Ziel von „Teilen → Teller“ (Web Share Target im Manifest). */
export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const link = linkFromShare({ url: first(params.url), text: first(params.text), title: first(params.title) });
  return <ShareScreen link={link} />;
}
