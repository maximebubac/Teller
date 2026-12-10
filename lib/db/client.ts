import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";
import { syncSeedPrices } from "./prices-repo";
import { syncBuiltinRecipes } from "./seed";

export type Db = LibSQLDatabase<typeof schema>;

const MIGRATIONS = join(process.cwd(), "lib/db/migrations");

/** Öffnet eine Datenbank, spielt Migrationen ein und hält die mitgelieferten Rezepte aktuell. */
export async function openDb(url: string): Promise<Db> {
  if (url.startsWith("file:") && !url.includes(":memory:")) {
    const path = url.slice("file:".length);
    mkdirSync(join(path, ".."), { recursive: true });
  }
  const client = createClient({ url });
  await client.execute("PRAGMA foreign_keys = ON");
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  await syncBuiltinRecipes(db);
  await syncSeedPrices(db);
  return db;
}

const globalForDb = globalThis as unknown as { tellerDb?: Promise<Db> };

/** App-weite Datenbank (eine Verbindung pro Prozess, auch bei Hot Reload). */
export function getDb(): Promise<Db> {
  globalForDb.tellerDb ??= openDb(process.env.DATABASE_URL ?? `file:${join(process.cwd(), "data", "teller.db")}`).catch(
    (error) => {
      globalForDb.tellerDb = undefined;
      throw error;
    },
  );
  return globalForDb.tellerDb;
}
