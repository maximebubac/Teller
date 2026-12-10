import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeDetail } from "@/components/screens/recipe-detail";
import { getDb } from "@/lib/db/client";
import { getRecipe } from "@/lib/db/recipes-repo";

type Params = Promise<{ id: string }>;
type Search = Promise<{ tag?: string | string[]; neu?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const recipe = await getRecipe(await getDb(), id);
  // TODO(Betrieb): Für gelöschte Rezepte sendet Next 15 hier HTTP 200 statt 404 (der Inhalt ist die
  // deutsche „Nicht gefunden“-Seite). Ursache ist nicht der Metadaten-Stream (ohne generateMetadata
  // getestet) – vermutlich das dynamische Root-Layout. Für eine private App ohne Suchmaschinen unkritisch.
  return { title: recipe ? `${recipe.title} · Teller` : "Nicht gefunden · Teller" };
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const recipe = await getRecipe(await getDb(), id);
  if (!recipe) notFound();
  const { tag, neu } = await searchParams;
  const day = Number(Array.isArray(tag) ? tag[0] : tag);
  return (
    <RecipeDetail
      initialRecipe={recipe}
      isNew={neu === "1"}
      dayParam={Number.isInteger(day) && day >= 0 && day < 7 ? day : null}
    />
  );
}
