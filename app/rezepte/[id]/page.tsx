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
  // TODO(Etappe 7): Next 15 sendet bei notFound() in dieser dynamischen Route wegen Streaming
  // Status 200 (der Inhalt ist die deutsche 404-Seite). Für eine private App unkritisch.
  if (!recipe) notFound();
  return { title: `${recipe.title} · Teller` };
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
