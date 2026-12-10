import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
    sourceKind: text("source_kind", { enum: ["web", "tiktok", "instagram", "ki", "teller"] }).notNull(),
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
    /** Beschreibung des Social-Beitrags (für erneutes Auslesen) */
    sourceCaption: text("source_caption"),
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
    /** Menge stand nicht in der Quelle, sondern ist ein KI-Vorschlag */
    qtySuggested: integer("qty_suggested", { mode: "boolean" }).notNull().default(false),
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

/** Preisbasis: Normalpreis je Produkt, Laden und Quelle (Startwert, Altpreis aus Angebot, Korrektur) */
export const prices = sqliteTable(
  "prices",
  {
    productId: text("product_id").notNull(),
    store: text("store").notNull(),
    source: text("source", { enum: ["startwert", "angebot", "kassenbon", "korrektur"] }).notNull(),
    cents: integer("cents").notNull(),
    label: text("label").notNull(),
    /** YYYY-MM-DD */
    observedAt: text("observed_at").notNull(),
    estimated: integer("estimated", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.productId, t.store, t.source] })],
);

/** Zwischengespeicherte Angebote je PLZ und Quelle (abgelaufene werden gelöscht) */
export const offers = sqliteTable(
  "offers",
  {
    id: text("id").notNull(),
    plz: text("plz").notNull(),
    provider: text("provider").notNull(),
    store: text("store").notNull(),
    name: text("name").notNull(),
    brand: text("brand"),
    priceCents: integer("price_cents").notNull(),
    oldPriceCents: integer("old_price_cents"),
    quantity: real("quantity").notNull(),
    unit: text("unit").notNull(),
    unitPriceCents: integer("unit_price_cents"),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to").notNull(),
    category: text("category").notNull(),
    imageUrl: text("image_url"),
    source: text("source").notNull(),
    sourceUrl: text("source_url"),
    productId: text("product_id"),
    confidence: real("confidence").notNull().default(0),
    matchStatus: text("match_status", { enum: ["auto", "vorschlag", "bestaetigt", "abgelehnt", "keins"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.id, t.plz] }), index("offers_plz_valid_idx").on(t.plz, t.validTo)],
);

/** Protokoll der Abrufe: höchstens einer pro Tag, PLZ und Quelle */
export const offerFetches = sqliteTable(
  "offer_fetches",
  {
    plz: text("plz").notNull(),
    provider: text("provider").notNull(),
    /** YYYY-MM-DD des letzten Versuchs */
    fetchedOn: text("fetched_on").notNull(),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    count: integer("count").notNull().default(0),
    rejected: integer("rejected").notNull().default(0),
    message: text("message"),
  },
  (t) => [primaryKey({ columns: [t.plz, t.provider] })],
);

/** Nutzerentscheidungen zum Matching: Produkt bestätigt oder (product_id = null) abgelehnt */
export const matchOverrides = sqliteTable("match_overrides", {
  key: text("key").primaryKey(),
  productId: text("product_id"),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }).notNull(),
});

/** Täglicher Feed „Gerade viral“ (KI-Websuche): Rezept-IDs mit Rang je Tag */
export const feedItems = sqliteTable(
  "feed_items",
  {
    day: text("day").notNull(),
    /** Ohne Fremdschlüssel: saveRecipe ersetzt Rezeptzeilen, das darf den Feed nicht leeren. */
    recipeId: text("recipe_id").notNull(),
    rank: integer("rank").notNull(),
    /** Kurze Begründung der Websuche, z. B. „über 2 Mio. Aufrufe diese Woche“ (nicht überprüft) */
    reason: text("reason"),
  },
  (t) => [primaryKey({ columns: [t.day, t.recipeId] })],
);

/** Letzter Lauf wiederkehrender Aufgaben (z. B. Viral-Feed), für „höchstens einmal täglich“ */
export const jobRuns = sqliteTable("job_runs", {
  job: text("job").primaryKey(),
  ranOn: text("ran_on").notNull(),
  ok: integer("ok", { mode: "boolean" }).notNull(),
  count: integer("count").notNull().default(0),
  message: text("message"),
});

/** Geteilter Haushalt: App-Zustand (Plan, Liste, Vorrat …) aller angemeldeten Geräte, mit Versionszähler */
export const household = sqliteTable("household", {
  id: integer("id").primaryKey(),
  state: text("state").notNull(),
  version: integer("version").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});
