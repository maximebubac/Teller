import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { deleteImportedRecipe } from "@/lib/db/recipes-repo";
import { apiError, isSameOrigin } from "@/lib/net/api";

export const runtime = "nodejs";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return apiError(403, "Anfrage von fremder Seite abgelehnt.");
  const { id } = await params;
  const deleted = await deleteImportedRecipe(await getDb(), id);
  if (!deleted) return apiError(404, "Rezept nicht gefunden.");
  return NextResponse.json({ ok: true });
}
