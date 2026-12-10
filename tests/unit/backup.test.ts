import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterAll, describe, expect, it } from "vitest";
import { backupDir, isLocalDatabase, KEEP_BACKUPS, weeklyBackup } from "@/lib/db/backup";
import { openDb } from "@/lib/db/client";

const dirs: string[] = [];
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), "teller-sicherung-"));
  dirs.push(dir);
  return dir;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("Wöchentliche Sicherung", () => {
  it("legt eine vollständige Kopie an – höchstens eine pro Woche", async () => {
    const root = tmp();
    const db = await openDb(`file:${join(root, "teller.db")}`);
    const dir = join(root, "sicherungen");

    const first = await weeklyBackup(db, { now: new Date(2026, 11, 7, 9), dir });
    expect(first.created).toBe("2026-12-07");
    const copy = createClient({ url: `file:${join(dir, "teller-2026-12-07.db")}` });
    const recipes = await copy.execute("select count(*) as n from recipes");
    expect(Number(recipes.rows[0].n)).toBeGreaterThan(70);
    copy.close();

    expect((await weeklyBackup(db, { now: new Date(2026, 11, 11, 9), dir })).created).toBeNull();
    expect((await weeklyBackup(db, { now: new Date(2026, 11, 14, 9), dir })).created).toBe("2026-12-14");
    expect((await weeklyBackup(db, { now: new Date(2026, 11, 14, 20), dir, force: true })).created).toBe("2026-12-14");
  });

  it(`behält die letzten ${KEEP_BACKUPS} und löscht ältere`, async () => {
    const root = tmp();
    const db = await openDb(`file:${join(root, "teller.db")}`);
    const dir = join(root, "sicherungen");
    await weeklyBackup(db, { now: new Date(2026, 0, 5), dir });
    for (let i = 1; i <= 10; i++) writeFileSync(join(dir, `teller-2025-0${(i % 9) + 1}-1${i % 10}.db`), "alt");
    writeFileSync(join(dir, "notizen.txt"), "bleibt");
    const result = await weeklyBackup(db, { now: new Date(2026, 0, 6), dir });
    expect(result.created).toBeNull();
    expect(result.backups).toHaveLength(KEEP_BACKUPS);
    expect(result.backups[0]).toBe("2026-01-05");
    expect(readdirSync(dir).filter((n) => n.endsWith(".db"))).toHaveLength(KEEP_BACKUPS);
    expect(readdirSync(dir)).toContain("notizen.txt");
  });

  it("sichert nur lokale Datenbanken und nimmt einen eigenen Ordner", () => {
    expect(isLocalDatabase({})).toBe(true);
    expect(isLocalDatabase({ DATABASE_URL: "libsql://beispiel.turso.io" })).toBe(false);
    expect(backupDir({ TELLER_SICHERUNG_ORDNER: "/mnt/usb/teller" })).toBe("/mnt/usb/teller");
    expect(backupDir({})).toBe(join(process.cwd(), "data", "sicherungen"));
  });
});
