import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { mergeStates } from "@/lib/app/merge";
import { createInitialState, reducer, StoredStateSchema, type AppState } from "@/lib/app/state";
import { openDb } from "@/lib/db/client";
import { clearHousehold, getHousehold, saveHousehold } from "@/lib/db/household-repo";
import { DEFAULT_PLAN } from "@/lib/mock/default-plan";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const base: AppState = { ...createInitialState(DEFAULT_PLAN), planWeek: "2026-12-07" };
const act = (s: AppState, ...actions: Parameters<typeof reducer>[1][]) => actions.reduce(reducer, s);

describe("Haushalt zusammenführen", () => {
  it("verliert keine Haken, wenn zwei Personen gleichzeitig abhaken", () => {
    const a = act(base, { type: "toggleChecked", productId: "spaghetti" });
    const b = act(base, { type: "toggleChecked", productId: "zwiebeln" }, { type: "setStock", productId: "reis", qty: 500 });
    const merged = mergeStates(base, a, b);
    expect(merged.checked).toEqual({ spaghetti: true, zwiebeln: true });
    expect(merged.stock).toEqual({ reis: 500 });
  });

  it("übernimmt Abhaken-Rücknahmen und Einstellungen der anderen Seite", () => {
    const start = act(base, { type: "toggleChecked", productId: "spaghetti" });
    const a = act(start, { type: "updateSettings", patch: { budgetCents: 8000 } });
    const b = act(start, { type: "toggleChecked", productId: "spaghetti" }, { type: "updateSettings", patch: { persons: 3 } });
    const merged = mergeStates(start, a, b);
    expect(merged.checked).toEqual({});
    expect(merged.settings).toMatchObject({ budgetCents: 8000, persons: 3 });
  });

  it("nimmt bei verschiedenen Planwochen den Stand der neueren Woche komplett", () => {
    const next = act(base, { type: "newWeek", week: "2026-12-14", plan: [...DEFAULT_PLAN].reverse() });
    const old = act(base, { type: "toggleChecked", productId: "spaghetti" });
    expect(mergeStates(base, old, next)).toBe(next);
    expect(mergeStates(base, next, old)).toBe(next);
  });

  it("gibt beim ersten Verbinden dem Server recht und bei echten Konflikten diesem Gerät", () => {
    const local = act(base, { type: "updateSettings", patch: { budgetCents: 7000 } });
    const remote = act(base, { type: "updateSettings", patch: { budgetCents: 9000 } });
    expect(mergeStates(null, local, remote)).toBe(remote);
    expect(mergeStates(base, local, remote).settings.budgetCents).toBe(7000);
  });
});

describe("Haushalt in der Datenbank", () => {
  it("speichert nur auf Basis der aktuellen Version", async () => {
    const dir = mkdtempSync(join(tmpdir(), "teller-haushalt-"));
    dirs.push(dir);
    const db = await openDb(`file:${join(dir, "t.db")}`);
    expect(await getHousehold(db)).toBeNull();

    expect(await saveHousehold(db, 0, base)).toEqual({ ok: true, version: 1 });
    const second = await saveHousehold(db, 0, base);
    expect(second.ok).toBe(false);

    const changed = act(base, { type: "toggleChecked", productId: "spaghetti" });
    expect(await saveHousehold(db, 1, changed)).toEqual({ ok: true, version: 2 });
    const stale = await saveHousehold(db, 1, base);
    expect(stale).toMatchObject({ ok: false, current: { version: 2 } });
    expect((await getHousehold(db))?.state).toMatchObject({ checked: { spaghetti: true } });

    await clearHousehold(db);
    expect(await getHousehold(db)).toBeNull();
  });

  it("prüft gesendete Stände mit demselben Schema wie den Gerätespeicher", () => {
    expect(StoredStateSchema.safeParse(base).success).toBe(true);
    expect(StoredStateSchema.safeParse({ ...base, plan: ["nur-eins"] }).success).toBe(false);
    expect(StoredStateSchema.safeParse({ hallo: "welt" }).success).toBe(false);
  });
});
