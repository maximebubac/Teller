import { expect, test, type Page } from "@playwright/test";
import type { AiSuggestion } from "@/lib/ai/suggestions";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { buildSuggestionRecipe } from "@/lib/recipes/suggestion-service";

/** Smoke-Test: die Hauptabläufe einmal durchklicken – ohne Internet und ohne echte KI. */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("Wochenplan: Budget, Einkaufsmodus und Neu planen", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/plan$/);
  await expect(page.getByRole("heading", { name: "Diese Woche" })).toBeVisible();
  await expect(page.getByText("Wochenbudget")).toBeVisible();
  const days = page.locator('a[href*="/rezepte/"][href*="tag="]');
  await expect(days).toHaveCount(7);

  const modes = page.getByRole("group", { name: "Einkaufen bei" });
  await modes.getByRole("button", { name: "Lidl" }).click();
  await expect(modes.getByRole("button", { name: "Lidl" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/nur Lidl/)).toBeVisible();

  await page.getByRole("button", { name: "Neu planen" }).click();
  await expect(days).toHaveCount(7);
  expect(errors).toEqual([]);
});

test("Erster Start: Wochenplan wird automatisch berechnet und schöpft das Budget aus", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/plan");
  // Gespeicherter Stand bekommt die aktuelle Woche, sobald der Planer gerechnet hat
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("teller:v1") ?? "{}").planWeek ?? null), {
      timeout: 15_000,
    })
    .toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("teller:v1")!));
  expect(stored.plan).not.toEqual([
    "ofengemuese-feta",
    "linsen-dal",
    "teriyaki-bowl",
    "pasta-limone",
    "lachs-stampf",
    "chili-sin-carne",
    "kuerbisrisotto",
  ]);
  // Standardbudget 60 €: Plan kostet mindestens 50 € und höchstens 60 €
  // (Betrag zählt animiert hoch – darum abwarten statt einmal lesen)
  const total = page.getByText(/^≈?\s?\d+,\d{2}\s?€$/).first();
  const euros = async () => Number((await total.textContent())!.replace(/[^\d,]/g, "").replace(",", "."));
  await expect.poll(euros).toBeGreaterThanOrEqual(50);
  expect(await euros()).toBeLessThanOrEqual(60);
  expect(errors).toEqual([]);
});

test("Rezept aus dem Plan öffnen und Zubereitung lesen", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/plan");
  await page.locator('a[href*="tag=0"]').click();
  await expect(page.getByText("Montag · Abendessen")).toBeVisible();
  await page.getByRole("tab", { name: "Zubereitung" }).click();
  await expect(page.getByRole("tabpanel", { name: "Zubereitung" }).locator("li").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Zur Einkaufsliste/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Einkaufsliste: abhaken bleibt nach dem Neuladen erhalten", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/liste");
  await expect(page.getByRole("heading", { name: "Einkaufsliste" })).toBeVisible();
  await expect(page.getByText(/Optimale Route|Route/).first()).toBeVisible();
  const first = page.getByRole("checkbox").first();
  await first.click();
  await expect(first).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(/1 von \d+ erledigt/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Angebote zeigen Testdaten mit Quelle", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/angebote");
  await expect(page.getByText(/Quelle: Testdaten/)).toBeVisible();
  await expect(page.getByText(/−\d+\s?%/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

const SUGGESTION: AiSuggestion = {
  title: "Paprika-Hähnchen aus der Pfanne",
  teaser: "Nutzt Hähnchenbrust und Paprika aus dem Angebot.",
  servings: 2,
  minutes: 25,
  ingredients: ["400 g Hähnchenbrust", "2 Paprika", "1 Zwiebel", "150 g Reis", "Salz"],
  steps: ["Reis kochen.", "Hähnchen in Streifen schneiden und anbraten.", "Paprika und Zwiebel zugeben und 8 Minuten braten."],
  offersUsed: ["Hähnchenbrustfilet"],
};

test("KI-Vorschlag übernehmen und einplanen", async ({ page }) => {
  const errors = collectErrors(page);
  // Nur der KI-Aufruf wird ersetzt – das Übernehmen läuft echt über den Server.
  await page.route("**/api/recipes/vorschlaege", async (route) => {
    const body = route.request().postDataJSON() as { action: string };
    if (body.action !== "vorschlagen") return route.fallback();
    await route.fulfill({
      json: { ok: true, offerCount: 12, dropped: 0, previews: [{ suggestion: SUGGESTION, recipe: buildSuggestionRecipe(SUGGESTION, CATALOG_BY_ID) }] },
    });
  });
  await page.goto("/entdecken");
  await page.getByRole("button", { name: "5 Rezepte vorschlagen" }).click();
  const list = page.getByRole("list", { name: "KI-Vorschläge" });
  await expect(list.getByText(SUGGESTION.title)).toBeVisible();
  await expect(list.getByText(/\/ Portion/)).toBeVisible();
  await list.getByRole("button", { name: "Übernehmen" }).click();

  await expect(page).toHaveURL(/\/rezepte\/.+\?neu=1/);
  await expect(page.getByText("Neu · KI-Vorschlag")).toBeVisible();
  await expect(page.getByText(/Von der KI erdacht/)).toBeVisible();
  await page.getByRole("button", { name: /In den Plan übernehmen/ }).click();
  await page.getByRole("dialog", { name: "Welchen Tag ersetzen?" }).getByRole("button").nth(2).click();
  await expect(page).toHaveURL(/\/plan$/);
  await expect(page.getByText(SUGGESTION.title)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Offline: Plan und Liste kommen aus dem Speicher", async ({ page, context }) => {
  await page.goto("/plan");
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 20_000 });
  // Warten, bis der Service Worker Plan und Liste vorgemerkt hat
  await expect
    .poll(async () => page.evaluate(async () => (await (await caches.open("teller-seiten-v1")).keys()).length), { timeout: 20_000 })
    .toBeGreaterThanOrEqual(3);

  await context.setOffline(true);
  await page.goto("/liste");
  await expect(page.getByRole("heading", { name: "Einkaufsliste" })).toBeVisible();
  await expect(page.getByText("Offline – gespeicherter Stand")).toBeVisible();
  await page.goto("/preise");
  await expect(page.getByRole("heading", { name: "Gerade offline" })).toBeVisible();
  await context.setOffline(false);
});

test("Manifest mit Icons für den Home-Bildschirm", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = (await res.json()) as { icons: { src: string; purpose: string }[]; share_target: unknown };
  expect(manifest.icons.map((i) => i.purpose)).toContain("maskable");
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect(manifest.share_target).toBeTruthy();
});
