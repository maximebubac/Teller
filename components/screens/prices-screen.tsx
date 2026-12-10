"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Receipt, Search } from "lucide-react";
import { AISLES, type Product, type StorePrice } from "@/lib/core/types";
import { formatEuro } from "@/lib/core/format";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { IconButton } from "../ui/icon-button";

function formatDate(iso?: string): string {
  return iso ? iso.split("-").reverse().join(".") : "";
}

/** „2,49“ / „2.49“ / „2“ → Cent */
export function parseEuroInput(text: string): number | null {
  const cleaned = text.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 ? cents : null;
}

/** Preisbasis ansehen und Normalpreise je Laden korrigieren. */
export function PricesScreen() {
  const router = useRouter();
  const { productById, state } = useTeller();
  const [query, setQuery] = useState("");
  const stores = state.settings.favoriteStores;
  const products = useMemo(() => [...productById.values()], [productById]);
  const q = query.trim().toLowerCase();
  const filtered = q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;

  return (
    <main className="px-5 pb-16">
      <div className="pt-[calc(env(safe-area-inset-top)+44px)]">
        <IconButton icon={ChevronLeft} label="Zurück" onClick={() => router.push("/onboarding")} />
      </div>
      <header className="pt-5 pb-5">
        <p className="label-caps text-ink-2">Preisbasis</p>
        <h1 className="mt-1.5 text-title">Normalpreise</h1>
        <p className="mt-2 text-[15px] text-ink-2">
          Pro Packung, ohne Angebot. Tippe auf einen Preis, um ihn zu korrigieren. Deine Korrektur gilt vor allen anderen Werten, danach Preise von deinen Kassenbons.
        </p>
      </header>

      <Link href="/preise/kassenbon" className="mb-4 flex min-h-[56px] items-center gap-3 rounded-card bg-card px-4 transition hover:bg-line">
        <Receipt size={18} strokeWidth={1.8} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">Kassenbon fotografieren</span>
          <span className="block text-[13px] text-ink-3">Teller lernt die echten Preise deines Ladens</span>
        </span>
        <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Link>

      <label className="flex h-12 items-center gap-2.5 rounded-[14px] bg-card px-4">
        <Search size={18} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
        <span className="sr-only">Produkt suchen</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Produkt suchen"
          className="min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-ink-3 focus:outline-none"
        />
      </label>

      {AISLES.map((aisle) => {
        const items = filtered.filter((p) => p.aisle === aisle.id);
        if (items.length === 0) return null;
        return (
          <section key={aisle.id} className="mt-6">
            <h2 className="label-caps mb-2 px-1 text-ink-2">{aisle.label}</h2>
            <Card className="divide-y divide-line">
              {items.map((product) => (
                <ProductPrices key={product.id} product={product} stores={stores} />
              ))}
            </Card>
          </section>
        );
      })}
      {filtered.length === 0 && <p className="mt-8 text-center text-[15px] text-ink-2">Kein Produkt gefunden.</p>}
    </main>
  );
}

function ProductPrices({ product, stores }: { product: Product; stores: readonly StoreId[] }) {
  return (
    <div className="px-4 py-3">
      <p className="text-[16px] font-medium">
        {product.name} <span className="text-[14px] font-normal text-ink-3">· {product.pack.label}</span>
      </p>
      <ul className="mt-1 flex flex-col">
        {stores.map((store) => (
          <li key={store}>
            <PriceCell product={product} store={store} price={product.prices[store]} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PriceCell({ product, store, price }: { product: Product; store: StoreId; price?: StorePrice }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (cents: number | null) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/prices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: product.id, store, cents }),
      });
      if (!res.ok) throw new Error();
      setEditing(false);
      router.refresh();
    } catch {
      setError("Nicht gespeichert");
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <form
        className="flex items-center gap-1.5 py-1"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = parseEuroInput(value);
          if (cents === null) setError("z. B. 2,49");
          else void save(cents);
        }}
      >
        <label className="sr-only" htmlFor={`p-${product.id}-${store}`}>
          Normalpreis {product.name} bei {STORE_LABEL[store]} in Euro
        </label>
        <input
          id={`p-${product.id}-${store}`}
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          className="h-10 w-20 rounded-[10px] bg-line px-2 text-[15px] tabular-nums focus:outline-none"
          aria-invalid={Boolean(error)}
        />
        <button type="submit" disabled={busy} className="h-10 rounded-[10px] bg-ink px-3 text-[14px] font-semibold text-canvas disabled:opacity-60">
          OK
        </button>
        {error && <span className="text-[12px] text-accent">{error}</span>}
      </form>
    );
  }

  if (!price) {
    return (
      <p className="flex min-h-11 items-center justify-between text-[14px]">
        <span className="text-ink-2">{STORE_LABEL[store]}</span>
        <span className="text-ink-3">nicht geführt</span>
      </p>
    );
  }

  const corrected = price.source === "korrektur";
  return (
    <div className="flex min-h-11 items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setValue((price.regularCents / 100).toFixed(2).replace(".", ","));
          setEditing(true);
        }}
        className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-[10px] px-2 py-1 text-left transition-colors hover:bg-line/60"
        aria-label={`${STORE_LABEL[store]}: ${formatEuro(price.regularCents)} – korrigieren`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-ink-2">{STORE_LABEL[store]}</span>
          <span className="block truncate text-[12px] text-ink-3">
            {price.sourceLabel} · {formatDate(price.observedAt)}
          </span>
        </span>
        <span className="shrink-0 text-[16px] tabular-nums">
          {price.estimated ? "≈ " : ""}
          {formatEuro(price.regularCents)}
        </span>
      </button>
      {corrected && (
        <button
          type="button"
          onClick={() => void save(null)}
          disabled={busy}
          className="min-h-11 shrink-0 text-[13px] text-ink-2 underline-offset-2 hover:underline"
          aria-label={`Korrektur für ${STORE_LABEL[store]} entfernen`}
        >
          Zurücksetzen
        </button>
      )}
    </div>
  );
}
