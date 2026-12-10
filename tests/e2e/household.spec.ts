import { expect, test, type Page } from "@playwright/test";

/** Zwei Geräte (eigene Browser-Profile) teilen einen Haushalt über denselben Teller-Server. */

async function enableSharing(page: Page) {
  await page.goto("/onboarding");
  const toggle = page.getByRole("switch", { name: "Mit dem Haushalt teilen" });
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await expect(page.getByText(/Geteilt · abgeglichen/)).toBeVisible({ timeout: 10_000 });
}

test("Haushalt teilen: Abhaken erscheint auf dem anderen Gerät", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on("pageerror", (e) => errors.push(e.message));

  // Gerät A legt den Haushalt an, Gerät B tritt bei (Rückfrage bestätigen)
  await a.goto("/plan");
  await enableSharing(a);
  b.on("dialog", (d) => void d.accept());
  await b.goto("/plan");
  await enableSharing(b);

  // Gleicher Plan auf beiden Geräten
  const planOf = (p: Page) => p.locator('a[href*="/rezepte/"][href*="tag="]').allInnerTexts();
  await a.goto("/plan");
  await b.goto("/plan");
  await expect.poll(async () => JSON.stringify(await planOf(b)), { timeout: 15_000 }).toBe(JSON.stringify(await planOf(a)));

  // A hakt ab → B sieht den Haken nach dem nächsten Abgleich
  await a.goto("/liste");
  await b.goto("/liste");
  const firstA = a.getByRole("checkbox").first();
  const name = (await firstA.innerText()).split("\n")[0];
  await firstA.click();
  const sameOnB = b.getByRole("checkbox").filter({ hasText: name }).first();
  await expect(sameOnB).toHaveAttribute("aria-checked", "true", { timeout: 20_000 });

  // B trägt Vorrat ein → A bekommt ihn auch
  const secondB = b.getByRole("button", { name: /hab ich zu Hause/ }).nth(1);
  const stockName = (await secondB.getAttribute("aria-label"))!.split(":")[0];
  await secondB.click();
  await expect(a.getByRole("region", { name: "Vorrat zu Hause" }).getByText(stockName)).toBeVisible({ timeout: 20_000 });

  expect(errors).toEqual([]);
});
