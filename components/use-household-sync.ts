"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeStates, statesEqual } from "@/lib/app/merge";
import type { Action, AppState } from "@/lib/app/state";

/**
 * „Haushalt teilen“: gleicht Plan, Einkaufsliste, Vorrat, Bewertungen und Einstellungen über den
 * Teller-Server zwischen Geräten ab. Pro Gerät ein- und ausschaltbar (localStorage).
 *
 * - Änderungen gehen kurz nach dem Tippen an den Server (mit der zuletzt bekannten Version).
 * - Alle paar Sekunden und beim Zurückkehren in die App holt das Gerät neue Stände.
 * - Hat ein anderes Gerät inzwischen geändert, wird zusammengeführt (lib/app/merge.ts).
 * - Ohne Netz bleibt alles lokal und wird beim nächsten Abgleich nachgeholt.
 */

const SYNC_KEY = "teller:haushalt:v1";
const POLL_MS = 8000;
const PUSH_DELAY_MS = 500;

export type SyncStatus = "aus" | "verbindet" | "verbunden" | "offline" | "fehler";

interface Meta {
  version: number;
  /** Letzter mit dem Server abgeglichener Stand (Basis für die Zusammenführung) */
  base: AppState | null;
}

interface ServerReply {
  ok: boolean;
  version: number;
  state: unknown;
  message?: string;
}

function readMeta(): Meta | null {
  try {
    const raw = window.localStorage.getItem(SYNC_KEY);
    return raw ? (JSON.parse(raw) as Meta) : null;
  } catch {
    return null;
  }
}

function writeMeta(meta: Meta | null) {
  try {
    if (meta) window.localStorage.setItem(SYNC_KEY, JSON.stringify(meta));
    else window.localStorage.removeItem(SYNC_KEY);
  } catch {
    // Speicher nicht verfügbar: Abgleich läuft nur bis zum Neuladen
  }
}

async function request(method: "GET" | "PUT", body?: unknown): Promise<ServerReply> {
  const res = await fetch("/api/haushalt", {
    method,
    cache: "no-store",
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json().catch(() => null)) as ServerReply | null;
  if (res.status === 409 && json) return json;
  if (!res.ok || !json) throw new Error(json?.message ?? `Fehler ${res.status}`);
  return json;
}

export interface HouseholdSync {
  status: SyncStatus;
  lastSync: Date | null;
  error: string | null;
  enable: () => Promise<void>;
  disable: () => void;
}

export function useHouseholdSync(
  state: AppState,
  dispatch: React.Dispatch<Action>,
  ready: boolean,
  /** Prüft und bereinigt einen Stand vom Server (unbekannte Rezepte usw.) */
  normalize: (raw: unknown) => AppState | null,
): HouseholdSync {
  const [status, setStatus] = useState<SyncStatus>("aus");
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);
  const metaRef = useRef<Meta | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  stateRef.current = state;

  const setMeta = (meta: Meta | null) => {
    metaRef.current = meta;
    writeMeta(meta);
  };

  /** Server-Stand mit dem lokalen zusammenführen und übernehmen; liefert den neuen lokalen Stand. */
  const absorb = useCallback(
    (version: number, raw: unknown): AppState => {
      const local = stateRef.current;
      const remote = raw ? normalize(raw) : null;
      if (!remote) {
        setMeta({ version, base: null });
        return local;
      }
      const merged = normalize(mergeStates(metaRef.current?.base ?? null, local, remote)) ?? remote;
      setMeta({ version, base: remote });
      if (!statesEqual(merged, local)) {
        stateRef.current = merged;
        dispatch({ type: "replace", state: merged });
      }
      return merged;
    },
    [dispatch, normalize],
  );

  const push = useCallback(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const meta = metaRef.current;
      if (!meta) return;
      const local = stateRef.current;
      if (meta.base && statesEqual(local, meta.base)) return;
      const reply = await request("PUT", { baseVersion: meta.version, state: local });
      if (reply.ok) {
        setMeta({ version: reply.version, base: local });
        return;
      }
      // Inzwischen von einem anderen Gerät geändert: zusammenführen und erneut senden
      absorb(reply.version, reply.state);
    }
  }, [absorb]);

  const pull = useCallback(async () => {
    const meta = metaRef.current;
    if (!meta) return;
    const reply = await request("GET");
    if (reply.version !== meta.version) absorb(reply.version, reply.state);
    await push();
  }, [absorb, push]);

  /** Aufgaben nacheinander ausführen und den Zustand melden */
  const run = useCallback((task: () => Promise<void>) => {
    queue.current = queue.current.then(async () => {
      if (!metaRef.current) return;
      try {
        await task();
        setStatus("verbunden");
        setLastSync(new Date());
        setError(null);
      } catch (e) {
        const offline = typeof navigator !== "undefined" && !navigator.onLine;
        setStatus(offline || e instanceof TypeError ? "offline" : "fehler");
        setError(e instanceof Error ? e.message : null);
      }
    });
    return queue.current;
  }, []);

  // Beim Start: eingeschaltet? Dann gleich abgleichen.
  useEffect(() => {
    if (!ready) return;
    const meta = readMeta();
    if (!meta) return;
    metaRef.current = meta;
    setStatus("verbindet");
    void run(pull);
  }, [ready, run, pull]);

  // Regelmäßig und beim Zurückkehren in die App neue Stände holen
  useEffect(() => {
    if (!ready || status === "aus") return;
    const tick = () => {
      if (document.visibilityState === "visible") void run(pull);
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [ready, status, run, pull]);

  // Eigene Änderungen kurz nach dem Tippen senden
  useEffect(() => {
    if (!ready || !metaRef.current) return;
    const timer = window.setTimeout(() => void run(push), PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, ready, run, push]);

  const enable = useCallback(async () => {
    setStatus("verbindet");
    setError(null);
    try {
      const reply = await request("GET");
      const remote = reply.state ? normalize(reply.state) : null;
      if (remote) {
        const ok = window.confirm(
          "Es gibt schon einen geteilten Haushalt. Beitreten? Plan, Einkaufsliste und Vorrat auf diesem Gerät werden durch den gemeinsamen Stand ersetzt.",
        );
        if (!ok) {
          setStatus("aus");
          return;
        }
        setMeta({ version: reply.version, base: remote });
        stateRef.current = remote;
        dispatch({ type: "replace", state: remote });
      } else {
        // Noch kein Haushalt: dieses Gerät legt ihn mit seinem Stand an
        setMeta({ version: reply.version, base: null });
      }
      await run(push);
    } catch (e) {
      setMeta(null);
      setStatus("fehler");
      setError(e instanceof Error ? e.message : "Verbinden hat nicht geklappt.");
    }
  }, [dispatch, normalize, push, run]);

  const disable = useCallback(() => {
    setMeta(null);
    setStatus("aus");
    setLastSync(null);
    setError(null);
  }, []);

  return { status, lastSync, error, enable, disable };
}
