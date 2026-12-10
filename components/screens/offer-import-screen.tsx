"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ClipboardPaste, ExternalLink, FileImage, X } from "lucide-react";
import { formatWeekdayDate } from "@/lib/core/dates";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import { cleanOfferLink } from "@/lib/app/state";
import { bookmarkletCode, storeFromUrl } from "@/lib/offers/import-reminder";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { ChipGroup } from "../ui/chip-group";
import { PageHeader } from "../ui/page-header";
import { PillButton } from "../ui/pill-button";

interface ImportResult {
  store: StoreId;
  validFrom: string;
  validTo: string;
  count: number;
  usable: number;
  suggestions: number;
  loyaltySkipped: number;
  rejected: number;
}

const MAX_FILES = 10;
const isoToDate = (iso: string) => new Date(`${iso}T12:00:00`);

/** „Angebote übernehmen“: Prospekt der Woche per Text, Screenshots oder PDF in Teller holen. */
export function OfferImportScreen() {
  const { state, dispatch, aiAvailable, importedWeeks } = useTeller();
  const router = useRouter();
  const params = useSearchParams();
  const { favoriteStores, offerLinks } = state.settings;

  const fromBookmarklet = cleanOfferLink(params.get("quelle") ?? undefined);
  const initialStore = storeFromUrl(fromBookmarklet) ?? (params.get("laden") as StoreId | null) ?? "edeka";
  const [store, setStore] = useState<StoreId>(favoriteStores.includes(initialStore) ? initialStore : favoriteStores[0]);
  const [link, setLink] = useState(offerLinks[store] ?? "");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Vom Lesezeichen geöffnet: Link der Angebotsseite merken, falls für die Kette noch keiner gespeichert ist.
  useEffect(() => {
    const target = storeFromUrl(fromBookmarklet);
    if (fromBookmarklet && target && !offerLinks[target]) {
      dispatch({ type: "setOfferLink", store: target, url: fromBookmarklet });
      if (target === store) setLink(fromBookmarklet);
    }
    // Nur beim Öffnen auswerten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseStore = (next: StoreId) => {
    setStore(next);
    setLink(offerLinks[next] ?? "");
    setResult(null);
    setError(null);
  };

  const saveLink = () => {
    const trimmed = link.trim();
    if (!trimmed) {
      if (offerLinks[store]) dispatch({ type: "setOfferLink", store, url: null });
      return;
    }
    const clean = cleanOfferLink(trimmed);
    if (clean) dispatch({ type: "setOfferLink", store, url: clean });
  };
  const linkInvalid = link.trim() !== "" && !cleanOfferLink(link.trim());
  const savedLink = offerLinks[store];

  const paste = async () => {
    setError(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) setText(clip);
      else setError("Die Zwischenablage ist leer.");
    } catch {
      setError("Kein Zugriff auf die Zwischenablage – bitte lange ins Textfeld tippen und „Einsetzen“ wählen.");
    }
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)].slice(0, MAX_FILES));
    if (fileInput.current) fileInput.current.value = "";
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    const form = new FormData();
    form.set("store", store);
    if (text.trim()) form.set("text", text.trim());
    const source = savedLink ?? fromBookmarklet;
    if (source) form.set("sourceUrl", source);
    for (const file of files) form.append("files", file);
    try {
      const res = await fetch("/api/offers/import", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as ({ ok: boolean; message?: string } & Partial<ImportResult>) | null;
      if (!res.ok || !body?.ok) throw new Error(body?.message ?? `Fehler ${res.status}`);
      setResult(body as ImportResult);
      setText("");
      setFiles([]);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Übernehmen hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const current = importedWeeks.find((w) => w.store === store);
  const canSubmit = aiAvailable && !busy && (text.trim().length > 0 || files.length > 0);

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader label={<Link href="/angebote" className="hover:text-ink">‹ Angebote</Link>} title="Angebote übernehmen" />
      <p className="-mt-2 mb-4 text-[15px] leading-snug text-ink-2">
        Hol jede Woche die echten Angebote deines Markts in Teller: Angebotsseite öffnen, Inhalt übergeben, fertig. Die KI
        liest Produkte und Preise heraus.
      </p>

      <ChipGroup
        label="Laden"
        layoutId="import-store"
        options={favoriteStores.map((s) => ({ value: s, label: STORE_LABEL[s] }))}
        value={store}
        onChange={chooseStore}
      />

      {current && !result && (
        <p className="mt-3 px-1 text-[14px] text-ink-2">
          Aktuell: {current.count} übernommene {STORE_LABEL[store]}-Angebote, gültig bis {formatWeekdayDate(isoToDate(current.validTo))}.
        </p>
      )}

      {!aiAvailable && (
        <Card className="mt-4 px-5 py-4">
          <p className="text-[17px]">Dafür braucht Teller den Claude-Schlüssel</p>
          <p className="mt-1 text-[14px] leading-snug text-ink-2">
            Die Angebote werden von der KI aus dem Prospekt gelesen. Wie du den Schlüssel einrichtest, steht unter{" "}
            <Link href="/onboarding" className="text-accent underline">
              Einstellungen → KI
            </Link>
            .
          </p>
        </Card>
      )}

      <section className="mt-6" aria-labelledby="step1">
        <h2 id="step1" className="text-section">
          1. Angebotsseite öffnen
        </h2>
        <Card className="mt-2 p-4">
          <label htmlFor="offer-link" className="text-[14px] text-ink-2">
            Link zu den Angeboten deines {STORE_LABEL[store]}-Markts
          </label>
          <input
            id="offer-link"
            type="url"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onBlur={saveLink}
            placeholder="https://…"
            aria-invalid={linkInvalid}
            className="mt-1.5 h-11 w-full rounded-tile bg-line px-3 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-accent"
          />
          {linkInvalid && <p className="mt-1 text-[13px] text-accent">Bitte einen vollständigen https-Link einfügen.</p>}
          {savedLink && !linkInvalid && (
            <a
              href={savedLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-canvas hover:bg-white"
            >
              Angebotsseite öffnen <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />
            </a>
          )}
          <p className="mt-2 text-[13px] leading-snug text-ink-3">
            Teller merkt sich den Link und erinnert dich jede Woche, sobald die alten Angebote abgelaufen sind.
          </p>
        </Card>
      </section>

      <section className="mt-6" aria-labelledby="step2">
        <h2 id="step2" className="text-section">
          2. Inhalt übergeben
        </h2>
        <Card className="mt-2 p-4">
          <label htmlFor="offer-text" className="text-[14px] text-ink-2">
            Seitentext: auf der Angebotsseite alles markieren und kopieren, hier einfügen
          </label>
          <textarea
            id="offer-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder="Hier einfügen …"
            className="mt-1.5 w-full rounded-tile bg-line p-3 text-[15px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <PillButton variant="quiet" onClick={paste} className="gap-2 bg-line text-[15px]">
              <ClipboardPaste size={16} strokeWidth={1.8} aria-hidden="true" /> Aus Zwischenablage
            </PillButton>
            {text && (
              <PillButton variant="quiet" onClick={() => setText("")} className="bg-line text-[15px]">
                Leeren
              </PillButton>
            )}
          </div>
          {text && <p className="mt-1 text-[13px] text-ink-3">{text.length.toLocaleString("de-DE")} Zeichen</p>}

          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[14px] text-ink-2">Oder: Screenshots bzw. Prospekt als PDF (bis {MAX_FILES} Dateien)</p>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              onChange={(e) => addFiles(e.target.files)}
              className="sr-only"
              id="offer-files"
            />
            <label
              htmlFor="offer-files"
              className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-line px-5 text-[15px] font-semibold text-ink hover:bg-raised"
            >
              <FileImage size={16} strokeWidth={1.8} aria-hidden="true" /> Dateien wählen
            </label>
            {files.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1">
                {files.map((file, i) => (
                  <li key={`${file.name}-${i}`} className="flex items-center justify-between gap-2 text-[14px]">
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      aria-label={`${file.name} entfernen`}
                      className="flex size-11 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
                    >
                      <X size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </section>

      <PillButton onClick={submit} disabled={!canSubmit} className="mt-6 w-full">
        {busy ? "KI liest den Prospekt … (bis zu 2 Minuten)" : `${STORE_LABEL[store]}-Angebote übernehmen`}
      </PillButton>

      {error && (
        <p role="alert" className="mt-3 px-1 text-[14px] text-accent">
          {error}
        </p>
      )}

      {result && (
        <Card role="status" className="mt-4 px-5 py-4">
          <p className="text-[17px] font-semibold">
            {result.count} {STORE_LABEL[result.store]}-Angebote übernommen
          </p>
          <p className="mt-1 text-[14px] leading-snug text-ink-2">
            Gültig {formatWeekdayDate(isoToDate(result.validFrom))} bis {formatWeekdayDate(isoToDate(result.validTo))}.{" "}
            {result.usable} passen zu Produkten aus deinen Rezepten
            {result.suggestions > 0 ? `, ${result.suggestions} warten unter „Passt das?“ auf deine Bestätigung` : ""}.
            {result.loyaltySkipped > 0 ? ` ${result.loyaltySkipped} Preise nur mit App oder Coupon wurden ausgelassen.` : ""}
          </p>
          <p className="mt-2 text-[13px] text-ink-3">Bitte kurz prüfen: Die KI kann sich bei Preisen verlesen.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/angebote"
              className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-canvas hover:bg-white"
            >
              Angebote ansehen
            </Link>
            <PillButton
              variant="quiet"
              className="bg-line text-[15px]"
              onClick={() => {
                dispatch({ type: "requestReplan" });
                router.push("/plan");
              }}
            >
              Plan mit neuen Angeboten berechnen
            </PillButton>
          </div>
        </Card>
      )}

      <Bookmarklet />

      <p className="mt-8 px-1 text-[12px] leading-snug text-ink-3">
        Teller ruft die Seiten der Supermärkte nicht selbst ab. Du öffnest die Angebotsseite in deinem Browser und gibst
        weiter, was du dort siehst. Der Inhalt geht zur Auswertung an die Claude-API und wird danach nur als Angebotsliste in
        deiner Teller-Datenbank gespeichert. Preise nur mit App oder Coupon werden nicht übernommen.
      </p>
    </main>
  );
}

/** Lesezeichen „→ Teller“ zum Ziehen in die Lesezeichenleiste (Computer) oder zum Kopieren (Handy). */
function Bookmarklet() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const anchor = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const next = bookmarkletCode(window.location.origin);
    setCode(next);
    // React erlaubt keine javascript:-Links im JSX – für ein Lesezeichen ist genau das gewollt.
    anchor.current?.setAttribute("href", next);
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="mt-8">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between text-left"
      >
        <span className="text-section">Noch schneller: Lesezeichen</span>
        <ChevronDown size={16} strokeWidth={1.8} className={`text-ink-2 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <Card className="mt-2 p-4 text-[14px] leading-snug text-ink-2">
          <p>
            Mit dem Lesezeichen „→ Teller“ reicht auf der Angebotsseite ein Tipp: Es kopiert den sichtbaren Text und öffnet
            diese Seite. Dann nur noch „Aus Zwischenablage“ und „Übernehmen“.
          </p>
          <p className="mt-3 font-semibold text-ink">Am Computer</p>
          <p>Diesen Knopf in die Lesezeichenleiste ziehen:</p>
          <a
            ref={anchor}
            onClick={(e) => e.preventDefault()}
            className="mt-2 inline-flex min-h-11 cursor-grab items-center rounded-full bg-accent px-5 text-[15px] font-semibold text-canvas"
          >
            → Teller
          </a>
          <p className="mt-3 font-semibold text-ink">Am iPhone (Safari)</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Diese Seite als Lesezeichen sichern (Teilen → Lesezeichen hinzufügen), Name „→ Teller“.</li>
            <li>Code unten kopieren.</li>
            <li>Lesezeichen → Bearbeiten → „→ Teller“ antippen und die Adresse durch den Code ersetzen.</li>
          </ol>
          <PillButton variant="quiet" onClick={copy} className="mt-3 bg-line text-[15px]">
            {copied ? "Code kopiert" : "Code kopieren"}
          </PillButton>
          <p className="mt-3 text-[13px] text-ink-3">
            Zeigt die Angebotsseite den Prospekt nur als Bilder, enthält der kopierte Text keine Preise. Dann Screenshots
            machen und oben unter „Dateien wählen“ hochladen.
          </p>
        </Card>
      )}
    </section>
  );
}
