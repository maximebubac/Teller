import type { AppState } from "./state";

/**
 * Drei-Wege-Zusammenführung für den geteilten Haushalt.
 *
 * base   = letzter gemeinsamer Stand (zuletzt mit dem Server abgeglichen)
 * local  = Stand auf diesem Gerät
 * remote = Stand auf dem Server (von einem anderen Gerät geändert)
 *
 * Regeln:
 * - Gehören local und remote zu verschiedenen Planwochen, gilt der Stand der neueren Woche komplett
 *   (Plan, Haken und Vorrat gehören zusammen).
 * - Sonst wird Feld für Feld entschieden: wer gegenüber base etwas geändert hat, gewinnt. Bei Objekten
 *   (Einstellungen, Haken, Vorrat, Bewertungen) einzeln je Schlüssel – so gehen gleichzeitige Haken
 *   zweier Personen nicht verloren.
 * - Haben beide dasselbe Feld unterschiedlich geändert, gewinnt dieses Gerät (die jüngste Handlung hier).
 * - Listen wie der Plan zählen als Ganzes.
 */

const KEYED: ReadonlySet<string> = new Set(["settings", "checked", "stock", "ratings"]);

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function pick<T>(base: T, local: T, remote: T): T {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  return local;
}

function mergeRecord(base: Record<string, unknown>, local: Record<string, unknown>, remote: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const value = pick(base[key], local[key], remote[key]);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

export function mergeStates(base: AppState | null, local: AppState, remote: AppState): AppState {
  if (local.planWeek && remote.planWeek && local.planWeek !== remote.planWeek) {
    return local.planWeek > remote.planWeek ? local : remote;
  }
  // Ohne gemeinsamen Stand (erstes Verbinden) gilt der Server
  if (!base) return remote;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(local) as (keyof AppState)[]) {
    result[key] = KEYED.has(key)
      ? mergeRecord(base[key] as Record<string, unknown>, local[key] as Record<string, unknown>, remote[key] as Record<string, unknown>)
      : pick(base[key], local[key], remote[key]);
  }
  return result as unknown as AppState;
}

export function statesEqual(a: AppState | null, b: AppState | null): boolean {
  return same(a, b);
}
