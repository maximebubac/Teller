import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Drizzle-Schema (SQLite). Bewusst portabel gehalten: keine SQLite-Sonderfunktionen,
 * damit ein Wechsel auf Postgres (drizzle-orm/pg-core) nur das Schema-Modul betrifft.
 */

export const recipes = sqliteTable(
  "recipes",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    shortTitle: text("short_title").notNull(),
    minutes: integer("minutes").notNull().default(0),
    servings: real("servings").notNull(),
    /** JSON-Array: ["vegetarisch", "vegan"] */
    diet: text("diet", { mode: "json" }).$type<string[]>().notNull(),
    kind: text("kind").notNull(),
    status: text("status", { enum: ["vollstaendig", "unvollstaendig"] }).notNull().default("vollstaendig"),
    sourceKind: text("source_kind", { enum: ["web", "tiktok", "instagram"] }).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    creator: text("creator"),
    views: integer("views"),
    badge: text("badge"),
    /** Nur verlinkt, nie heruntergeladen */
    imageUrl: text("image_url"),
    tint: text("tint"),
    viral: integer("viral", { mode: "boolean" }).notNull().default(false),
    imported: integer("imported", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("recipes_source_url_idx").on(t.sourceUrl)],
);

export const recipeIngredients = sqliteTable(
  "recipe_ingredients",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    raw: text("raw"),
    amount: real("amount"),
    amountMax: real("amount_max"),
    unit: text("unit").notNull().default(""),
    name: text("name").notNull(),
    note: text("note"),
    productId: text("product_id"),
    baseQty: real("base_qty").notNull().default(0),
    pantry: integer("pantry", { mode: "boolean" }).notNull().default(false),
    matchConfidence: real("match_confidence"),
    qtyEstimated: integer("qty_estimated", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("recipe_ingredients_recipe_idx").on(t.recipeId)],
);

export const recipeSteps = sqliteTable(
  "recipe_steps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
  },
  (t) => [index("recipe_steps_recipe_idx").on(t.recipeId)],
);
