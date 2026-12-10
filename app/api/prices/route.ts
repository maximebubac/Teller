import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { toIsoDate } from "@/lib/core/dates";
import { STORE_IDS } from "@/lib/core/stores";
import { getDb } from "@/lib/db/client";
import { removePriceCorrection, setPriceCorrection } from "@/lib/db/prices-repo";
import { apiError, guardJsonWrite } from "@/lib/net/api";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";

export const runtime = "nodejs";

const Body = z.object({
  productId: z.string().min(1).max(100),
  store: z.enum(STORE_IDS),
  /** Normalpreis pro Katalogpackung in Cent – null entfernt die Korrektur */
  cents: z.number().int().min(1).max(100_000).nullable(),
});

/** Eigene Preiskorrektur speichern oder entfernen */
export async function POST(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError(400, "Bitte einen gültigen Preis angeben.");
  const { productId, store, cents } = body.data;
  if (!CATALOG_BY_ID.has(productId)) return apiError(400, "Unbekanntes Produkt.");

  const db = await getDb();
  if (cents === null) await removePriceCorrection(db, productId, store);
  else await setPriceCorrection(db, productId, store, cents, toIsoDate(new Date()));
  return NextResponse.json({ ok: true });
}
