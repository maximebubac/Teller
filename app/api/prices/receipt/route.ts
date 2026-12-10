import { NextResponse, type NextRequest } from "next/server";
import { AiError } from "@/lib/ai/client";
import { receiptExtractor } from "@/lib/ai/receipt-extraction";
import { toIsoDate } from "@/lib/core/dates";
import { isStoreId } from "@/lib/core/stores";
import { getDb } from "@/lib/db/client";
import { apiError, clientIp, isSameOrigin } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { readUploads } from "@/lib/net/uploads";
import { learnFromReceipt, ReceiptError } from "@/lib/prices/receipt-service";

export const runtime = "nodejs";
export const maxDuration = 180;

const MAX_RECEIPT_FILES = 4;
const limiter = new RateLimiter(6, 10 * 60_000);

/**
 * Kassenbon fotografieren: die KI liest Produkte und Preise, Teller übernimmt sichere
 * Normalpreise in die Preisbasis des Ladens. Erwartet multipart/form-data: store, files[].
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError(403, "Anfrage von fremder Seite abgelehnt.");
  if (!req.headers.get("content-type")?.includes("multipart/form-data")) return apiError(415, "Erwartet ein Formular.");
  const extractor = receiptExtractor();
  if (!extractor) return apiError(422, "Zum Auslesen von Kassenbons ist ein KI-Schlüssel nötig (siehe Einstellungen → KI).");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError(400, "Das Formular konnte nicht gelesen werden.");
  }
  const store = String(form.get("store") ?? "");
  if (!isStoreId(store)) return apiError(400, "Bitte einen Laden wählen.");
  const upload = await readUploads(form, MAX_RECEIPT_FILES);
  if ("error" in upload) return apiError(upload.status, upload.error);
  if (upload.files.length === 0) return apiError(400, "Bitte ein Foto vom Kassenbon wählen.");

  const ip = clientIp(req);
  if (!limiter.take(ip)) {
    return apiError(429, "Bitte ein paar Minuten warten und dann erneut versuchen.", { "retry-after": String(limiter.retryAfter(ip)) });
  }

  const now = new Date();
  try {
    const output = await extractor({ today: toIsoDate(now), files: upload.files });
    const result = await learnFromReceipt(await getDb(), store, output, { now });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ReceiptError) return apiError(422, error.message);
    if (error instanceof AiError) return apiError(error.code === "ueberlastet" ? 429 : 502, error.message);
    throw error;
  }
}
