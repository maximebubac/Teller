"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera, ChevronLeft, FileImage, X } from "lucide-react";
import { formatEuro } from "@/lib/core/format";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { ChipGroup } from "../ui/chip-group";
import { IconButton } from "../ui/icon-button";
import { PillButton } from "../ui/pill-button";

interface ReceiptResult {
  store: StoreId;
  date: string;
  lines: number;
  updated: { productId: string; name: string; previousCents: number | null; cents: number; packAssumed: boolean }[];
  discounted: number;
  unmatched: string[];
  implausible: string[];
}

const MAX_FILES = 4;

/** Kassenbon fotografieren → Teller lernt die echten Normalpreise des Ladens. */
export function ReceiptScreen() {
  const router = useRouter();
  const { state, evaluation, aiAvailable } = useTeller();
  const { favoriteStores, mode } = state.settings;
  const initial: StoreId = mode !== "alle" ? mode : (evaluation.stores[0] ?? favoriteStores[0]);
  const [store, setStore] = useState<StoreId>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReceiptResult | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null, input: HTMLInputElement | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)].slice(0, MAX_FILES));
    setResult(null);
    if (input) input.value = "";
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    const form = new FormData();
    form.set("store", store);
    for (const file of files) form.append("files", file);
    try {
      const res = await fetch("/api/prices/receipt", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as ({ ok: boolean; message?: string } & Partial<ReceiptResult>) | null;
      if (!res.ok || !body?.ok) throw new Error(body?.message ?? `Fehler ${res.status}`);
      setResult(body as ReceiptResult);
      setFiles([]);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Auslesen hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="px-5 pb-16">
      <div className="pt-[calc(env(safe-area-inset-top)+44px)]">
        <IconButton icon={ChevronLeft} label="Zurück" onClick={() => router.back()} />
      </div>
      <header className="pt-5 pb-5">
        <p className="label-caps text-ink-2">Preise lernen</p>
        <h1 className="mt-1.5 text-title">Kassenbon</h1>
        <p className="mt-2 text-[15px] leading-snug text-ink-2">
          Fotografiere nach dem Einkauf deinen Bon. Teller übernimmt die echten Normalpreise deines Ladens – so stimmen
          Budget und günstigste Route mit jedem Einkauf besser.
        </p>
      </header>

      <ChipGroup
        label="Laden"
        layoutId="receipt-store"
        options={favoriteStores.map((s) => ({ value: s, label: STORE_LABEL[s] }))}
        value={store}
        onChange={(s) => {
          setStore(s);
          setResult(null);
          setError(null);
        }}
      />

      {!aiAvailable && (
        <Card className="mt-4 px-5 py-4">
          <p className="text-[17px]">Dafür braucht Teller den Claude-Schlüssel</p>
          <p className="mt-1 text-[14px] leading-snug text-ink-2">
            Den Bon liest die KI. Wie du den Schlüssel einrichtest, steht unter{" "}
            <Link href="/onboarding" className="text-accent underline">
              Einstellungen → KI
            </Link>
            .
          </p>
        </Card>
      )}

      <Card className="mt-4 p-4">
        <input
          ref={camera}
          id="receipt-camera"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => addFiles(e.target.files, camera.current)}
          className="sr-only"
        />
        <input
          ref={picker}
          id="receipt-files"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          onChange={(e) => addFiles(e.target.files, picker.current)}
          className="sr-only"
        />
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor="receipt-camera"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-canvas hover:bg-white"
          >
            <Camera size={16} strokeWidth={1.8} aria-hidden="true" /> Foto aufnehmen
          </label>
          <label
            htmlFor="receipt-files"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-line px-5 text-[15px] font-semibold text-ink hover:bg-raised"
          >
            <FileImage size={16} strokeWidth={1.8} aria-hidden="true" /> Bild oder PDF wählen
          </label>
        </div>
        <p className="mt-2 text-[13px] leading-snug text-ink-3">
          Bon flach hinlegen, gut ausleuchten, ganz aufs Bild. Lange Bons in bis zu {MAX_FILES} Teilen fotografieren.
        </p>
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
      </Card>

      <PillButton onClick={submit} disabled={!aiAvailable || busy || files.length === 0} className="mt-5 w-full">
        {busy ? "KI liest den Bon …" : `Preise von ${STORE_LABEL[store]} lernen`}
      </PillButton>

      {error && (
        <p role="alert" className="mt-3 px-1 text-[14px] text-accent">
          {error}
        </p>
      )}

      {result && (
        <section role="status" className="mt-5">
          <Card className="px-5 py-4">
            <p className="text-[17px] font-semibold">
              {result.updated.length === 0
                ? "Keine neuen Preise übernommen"
                : `${result.updated.length} ${result.updated.length === 1 ? "Preis" : "Preise"} von ${STORE_LABEL[result.store]} gelernt`}
            </p>
            <p className="mt-1 text-[14px] leading-snug text-ink-2">
              {result.lines} Zeilen erkannt
              {result.discounted > 0 ? ` · ${result.discounted} mit Rabatt (zählen nicht als Normalpreis)` : ""}
              {result.unmatched.length > 0 ? ` · ${result.unmatched.length} nicht aus deinen Rezepten` : ""}.
            </p>
          </Card>
          {result.updated.length > 0 && (
            <Card className="mt-3 divide-y divide-line">
              {result.updated.map((u) => (
                <div key={u.productId} className="flex min-h-[52px] items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px]">{u.name}</span>
                    {u.packAssumed && <span className="block text-[12px] text-ink-3">übliche Packung angenommen</span>}
                  </span>
                  <span className="shrink-0 text-[15px] tabular-nums">
                    {u.previousCents !== null && u.previousCents !== u.cents && (
                      <span className="mr-2 text-ink-3 line-through">{formatEuro(u.previousCents)}</span>
                    )}
                    <span className="font-semibold">{formatEuro(u.cents)}</span>
                  </span>
                </div>
              ))}
            </Card>
          )}
          {result.implausible.length > 0 && (
            <p className="mt-3 px-1 text-[13px] leading-snug text-ink-3">
              Nicht übernommen, weil der Preis stark vom bisherigen abweicht: {result.implausible.join(", ")}. Falls er
              stimmt, unter{" "}
              <Link href="/preise" className="underline">
                Preisbasis
              </Link>{" "}
              von Hand korrigieren.
            </p>
          )}
        </section>
      )}

      <p className="mt-8 px-1 text-[12px] leading-snug text-ink-3">
        Das Foto geht zur Auswertung an die Claude-API und wird nicht gespeichert. Teller behält nur die erkannten Preise.
        Zeilen mit Rabatt oder Coupon zählen nicht als Normalpreis.
      </p>
    </main>
  );
}
