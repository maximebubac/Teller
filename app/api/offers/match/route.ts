import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { PLZ_COOKIE, sanitizePlz } from "@/lib/data/app-data";
import { getDb } from "@/lib/db/client";
import { applyOverrideToOffers, listOffersByIds, saveOverride } from "@/lib/db/offers-repo";
import { overrideKey } from "@/lib/offers/matching";
import { apiError, guardJsonWrite } from "@/lib/net/api";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";

export const runtime = "nodejs";

const Body = z.object({
  offerId: z.string().min(1).max(200),
  /** Produkt bestätigen – oder null für „passt nicht“ */
  productId: z.string().min(1).max(100).nullable(),
});

/** Nutzerentscheidung zu einem unsicheren Treffer – gilt auch für dasselbe Angebot in späteren Wochen. */
export async function POST(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError(400, "Ungültige Anfrage.");
  const { offerId, productId } = body.data;
  if (productId !== null && !CATALOG_BY_ID.has(productId)) return apiError(400, "Unbekanntes Produkt.");

  const db = await getDb();
  const plz = sanitizePlz(req.cookies.get(PLZ_COOKIE)?.value);
  const [offer] = await listOffersByIds(db, plz, [offerId]);
  if (!offer) return apiError(404, "Angebot nicht gefunden.");

  await saveOverride(db, overrideKey(offer), productId);
  await applyOverrideToOffers(db, [{ id: offer.id, plz }], productId);
  return NextResponse.json({ ok: true });
}
