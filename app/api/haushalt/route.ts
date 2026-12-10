import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { StoredStateSchema } from "@/lib/app/state";
import { getDb } from "@/lib/db/client";
import { getHousehold, saveHousehold } from "@/lib/db/household-repo";
import { apiError, guardJsonWrite } from "@/lib/net/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 300_000;
const Body = z.object({ baseVersion: z.number().int().min(0), state: StoredStateSchema });

/** Aktueller Stand des geteilten Haushalts (version 0 = noch keiner angelegt). */
export async function GET() {
  const record = await getHousehold(await getDb());
  return NextResponse.json(
    { ok: true, version: record?.version ?? 0, state: record?.state ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}

/** Neuen Stand speichern – nur auf Basis der aktuellen Version, sonst 409 mit dem aktuellen Stand. */
export async function PUT(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const text = await req.text();
  if (text.length > MAX_BYTES) return apiError(413, "Der Haushalt ist zu groß zum Speichern.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return apiError(400, "Ungültige Anfrage.");
  }
  const body = Body.safeParse(json);
  if (!body.success) return apiError(400, "Ungültiger Haushalts-Stand.");
  const result = await saveHousehold(await getDb(), body.data.baseVersion, body.data.state);
  if (result.ok) return NextResponse.json({ ok: true, version: result.version });
  return NextResponse.json(
    { ok: false, message: "Inzwischen geändert.", version: result.current?.version ?? 0, state: result.current?.state ?? null },
    { status: 409 },
  );
}
