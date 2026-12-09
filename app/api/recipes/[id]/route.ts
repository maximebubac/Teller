import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { deleteImportedRecipe } from "@/lib/db/recipes-repo";

export const runtime = "nodejs";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ ok: false, message: "Anfrage von fremder Seite abgelehnt." }, { status: 403 });
  }
  const { id } = await params;
  const deleted = await deleteImportedRecipe(await getDb(), id);
  if (!deleted) return NextResponse.json({ ok: false, message: "Rezept nicht gefunden." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
