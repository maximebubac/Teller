import { STORE_IDS, type StoreId } from "@/lib/core/stores";

/**
 * Wann erinnert Teller an „Angebote übernehmen“? (Läuft auch im Browser.)
 *
 * Ein Laden gilt als eingerichtet, sobald ein Link zu seiner Angebotsseite gespeichert ist oder
 * schon einmal ein Prospekt übernommen wurde. Liegen für ihn keine gültigen übernommenen
 * Angebote mehr vor – meist ab Montag, wenn die alten abgelaufen sind –, ist er fällig.
 */

export interface ImportedWeek {
  store: StoreId;
  /** Letzter Gültigkeitstag der übernommenen Angebote (JJJJ-MM-TT) */
  validTo: string;
  count: number;
}

/** Je Laden: bis wann die übernommenen Angebote gelten. */
export function importedWeeks(offers: readonly { provider: string; store: StoreId; validTo: string }[]): ImportedWeek[] {
  const byStore = new Map<StoreId, ImportedWeek>();
  for (const o of offers) {
    if (o.provider !== `import-${o.store}`) continue;
    const current = byStore.get(o.store);
    byStore.set(o.store, {
      store: o.store,
      validTo: current && current.validTo > o.validTo ? current.validTo : o.validTo,
      count: (current?.count ?? 0) + 1,
    });
  }
  return STORE_IDS.flatMap((s) => (byStore.has(s) ? [byStore.get(s)!] : []));
}

export function storesDueForImport(input: {
  favoriteStores: readonly StoreId[];
  offerLinks: Partial<Record<StoreId, string>>;
  /** Quellen-IDs, für die schon einmal übernommen wurde (z. B. „import-edeka“) */
  importedBefore: readonly string[];
  current: readonly ImportedWeek[];
}): StoreId[] {
  const active = new Set(input.current.map((w) => w.store));
  return input.favoriteStores.filter(
    (store) => (Boolean(input.offerLinks[store]) || input.importedBefore.includes(`import-${store}`)) && !active.has(store),
  );
}

const HOSTS: [RegExp, StoreId][] = [
  [/(^|\.)edeka\.de$/, "edeka"],
  [/(^|\.)rewe\.de$/, "rewe"],
  [/(^|\.)lidl\.de$/, "lidl"],
  [/(^|\.)aldi-(nord|sued)\.de$/, "aldi"],
  [/(^|\.)penny\.de$/, "penny"],
  [/(^|\.)kaufland\.de$/, "kaufland"],
];

/** Erkennt die Kette an der Adresse der Angebotsseite. */
export function storeFromUrl(value: string | null | undefined): StoreId | null {
  if (!value) return null;
  try {
    const host = new URL(value).hostname.toLowerCase();
    return HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Lesezeichen „→ Teller“: kopiert den sichtbaren Text der geöffneten Angebotsseite in die
 * Zwischenablage und öffnet „Angebote übernehmen“. Es liest nur, was der Nutzer selbst gerade sieht.
 */
export function bookmarkletCode(origin: string): string {
  const target = JSON.stringify(`${origin}/angebote/uebernehmen?quelle=`);
  return (
    "javascript:(()=>{" +
    "const t=document.body.innerText.slice(0,100000);" +
    `const u=${target}+encodeURIComponent(location.href);` +
    'const go=()=>window.open(u,"_blank");' +
    "if(!navigator.clipboard){go();return}" +
    'navigator.clipboard.writeText(t).then(go,()=>{alert("Kopieren nicht erlaubt – bitte die Seite markieren und kopieren.");go()})' +
    "})()"
  );
}
