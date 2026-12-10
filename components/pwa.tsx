"use client";

import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/* ---------- Online-Status ---------- */

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/* ---------- „Zum Home-Bildschirm“ (Android/Chrome: beforeinstallprompt) ---------- */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installEvent: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const notifyInstall = () => installListeners.forEach((l) => l());

function subscribeInstall(onChange: () => void) {
  installListeners.add(onChange);
  return () => installListeners.delete(onChange);
}

export type InstallState =
  | { kind: "installiert" }
  | { kind: "knopf"; install: () => Promise<void> }
  | { kind: "ios" }
  | { kind: "browser-menue" };

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

/** Was die Einstellungen zum Installieren anzeigen sollen. Auf dem Server: nichts Besonderes („browser-menue“). */
export function useInstallState(): InstallState {
  const event = useSyncExternalStore(subscribeInstall, () => installEvent, () => null);
  const standalone = useSyncExternalStore(subscribeInstall, isStandalone, () => false);
  const ios = useSyncExternalStore(subscribeInstall, isIos, () => false);
  if (standalone) return { kind: "installiert" };
  if (event) {
    return {
      kind: "knopf",
      install: async () => {
        await event.prompt();
        await event.userChoice;
        installEvent = null;
        notifyInstall();
      },
    };
  }
  return ios ? { kind: "ios" } : { kind: "browser-menue" };
}

/* ---------- Service Worker ---------- */

function post(message: unknown) {
  navigator.serviceWorker?.controller?.postMessage(message);
}

/** Bereits geladene /_next/static-Dateien an den Service Worker melden, damit die Seite offline vollständig ist. */
function rememberLoadedFiles() {
  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(`${location.origin}/_next/static/`));
  post({ type: "dateien-merken", urls });
}

/**
 * Registriert den Service Worker (nur im Produktions-Build – im Entwicklungsmodus stört er das Neuladen)
 * und zeigt einen Hinweis, wenn keine Verbindung besteht.
 */
export function Pwa() {
  const online = useOnline();
  const pathname = usePathname();

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // eigener Knopf in den Einstellungen statt Browser-Leiste
      installEvent = e as InstallPromptEvent;
      notifyInstall();
    };
    const onInstalled = () => {
      installEvent = null;
      notifyInstall();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (navigator.serviceWorker.controller) rememberLoadedFiles();
          else navigator.serviceWorker.addEventListener("controllerchange", rememberLoadedFiles, { once: true });
        })
        .catch(() => {
          /* ohne Service Worker läuft Teller normal weiter, nur nicht offline */
        });
    }

    // Beim Verlassen der App den aktuellen Stand von Plan und Liste sichern.
    const onHide = () => {
      if (document.visibilityState === "hidden" && navigator.onLine) post({ type: "seiten-aktualisieren" });
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  // Nach jedem Seitenwechsel (höchstens einmal pro Minute, siehe sw.js) Plan und Liste auffrischen.
  useEffect(() => {
    if (navigator.onLine) post({ type: "seiten-aktualisieren" });
  }, [pathname]);

  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-50 flex justify-center"
        >
          <span className="inline-flex h-8 items-center gap-2 rounded-full border border-line bg-card/90 px-3.5 text-[13px] font-medium text-ink-2 backdrop-blur-xl">
            <WifiOff size={14} strokeWidth={1.8} aria-hidden="true" />
            Offline – gespeicherter Stand
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
