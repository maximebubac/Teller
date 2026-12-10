import { NextResponse, type NextRequest } from "next/server";
import { AiError } from "@/lib/ai/client";
import {
  flyerExtractor,
  IMAGE_TYPES,
  MAX_FLYER_FILES,
  MAX_FLYER_TEXT,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  type FlyerFile,
  type ImageType,
} from "@/lib/ai/flyer-extraction";
import { toIsoDate } from "@/lib/core/dates";
import { isStoreId, STORE_LABEL } from "@/lib/core/stores";
import { PLZ_COOKIE, sanitizePlz } from "@/lib/data/app-data";
import { getDb } from "@/lib/db/client";
import { apiError, clientIp, isSameOrigin } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { ImportError, saveImportedOffers } from "@/lib/offers/import-service";

export const runtime = "nodejs";
export const maxDuration = 300;

// Jede Übernahme ist ein größerer KI-Aufruf.
const limiter = new RateLimiter(4, 10 * 60_000);

/**
 * „Angebote übernehmen“: Der Nutzer gibt Text, Screenshots oder ein PDF seines Prospekts;
 * die KI liest die Angebote aus, Teller prüft und speichert sie für den Laden.
 * Erwartet multipart/form-data: store, text?, sourceUrl?, files[]?
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError(403, "Anfrage von fremder Seite abgelehnt.");
  if (!req.headers.get("content-type")?.includes("multipart/form-data")) return apiError(415, "Erwartet ein Formular.");
  const extractor = flyerExtractor();
  if (!extractor) return apiError(422, "Zum Übernehmen von Prospekten ist ein KI-Schlüssel nötig (siehe Einstellungen → KI).");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError(400, "Das Formular konnte nicht gelesen werden.");
  }
  const store = String(form.get("store") ?? "");
  if (!isStoreId(store)) return apiError(400, "Bitte einen Laden wählen.");
  const text = String(form.get("text") ?? "").trim();
  if (text.length > MAX_FLYER_TEXT) return apiError(413, "Der Text ist zu lang. Bitte nur die Angebotsseite kopieren.");
  const sourceUrl = parseSourceUrl(form.get("sourceUrl"));

  const uploads = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (uploads.length > MAX_FLYER_FILES) return apiError(413, `Höchstens ${MAX_FLYER_FILES} Dateien auf einmal.`);
  const files: FlyerFile[] = [];
  for (const file of uploads) {
    if (file.type === "application/pdf") {
      if (file.size > MAX_PDF_BYTES) return apiError(413, "Das PDF ist größer als 20 MB.");
      files.push({ kind: "pdf", data: Buffer.from(await file.arrayBuffer()) });
    } else if ((IMAGE_TYPES as readonly string[]).includes(file.type)) {
      if (file.size > MAX_IMAGE_BYTES) return apiError(413, `„${file.name}“ ist größer als 5 MB.`);
      files.push({ kind: "image", mediaType: file.type as ImageType, data: Buffer.from(await file.arrayBuffer()) });
    } else {
      return apiError(415, `„${file.name}“: nur Bilder (JPG, PNG, WebP) oder PDF.`);
    }
  }
  if (!text && files.length === 0) return apiError(400, "Bitte Text einfügen oder Screenshots bzw. ein PDF wählen.");

  const ip = clientIp(req);
  if (!limiter.take(ip)) {
    return apiError(429, "Bitte ein paar Minuten warten und dann erneut versuchen.", { "retry-after": String(limiter.retryAfter(ip)) });
  }

  const now = new Date();
  try {
    const output = await extractor({ storeLabel: STORE_LABEL[store], today: toIsoDate(now), text, files });
    const db = await getDb();
    const plz = sanitizePlz(req.cookies.get(PLZ_COOKIE)?.value);
    const result = await saveImportedOffers(db, plz, store, output, { now, sourceUrl });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ImportError) return apiError(422, error.message);
    if (error instanceof AiError) return apiError(error.code === "ueberlastet" ? 429 : 502, error.message);
    throw error;
  }
}

function parseSourceUrl(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && value.length <= 500 ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
