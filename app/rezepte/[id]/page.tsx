import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeDetail } from "@/components/screens/recipe-detail";
import { RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";

type Params = Promise<{ id: string }>;
type Search = Promise<{ tag?: string | string[] }>;

export function generateStaticParams() {
  return RECIPES.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  return { title: `${RECIPE_BY_ID.get(id)?.title ?? "Rezept"} · Teller` };
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  if (!RECIPE_BY_ID.has(id)) notFound();
  const { tag } = await searchParams;
  const day = Number(Array.isArray(tag) ? tag[0] : tag);
  return <RecipeDetail recipeId={id} dayParam={Number.isInteger(day) && day >= 0 && day < 7 ? day : null} />;
}
