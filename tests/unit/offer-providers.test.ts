import { describe, expect, it, vi } from "vitest";
import { STORE_IDS } from "@/lib/core/stores";
import { JsonFeedProvider } from "@/lib/offers/json-feed-provider";
import { OpenPricesProvider, storeFromLocation, toOffer } from "@/lib/offers/open-prices-provider";
import { createProviders } from "@/lib/offers/registry";
import { validateOffers } from "@/lib/offers/service";

const NOW = new Date(2026, 11, 10, 9);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Form laut veröffentlichter Open-Prices-Dokumentation */
function priceRow(over: Record<string, unknown> = {}) {
  return {
    id: 4711,
    price: 1.49,
    price_is_discounted: true,
    price_without_discount: 2.29,
    price_per: null,
    currency: "EUR",
    date: "2026-12-09",
    category_tag: null,
    product: { product_name: "Feta Hirtenkäse", brands: "Milbona,Lidl", product_quantity: 200, product_quantity_unit: "g", image_url: null },
    location: { osm_name: "Lidl", osm_brand: "Lidl", osm_address_postcode: "10178", osm_address_country: "Deutschland" },
    ...over,
  };
}

describe("Open Prices", () => {
  const all = new Set(STORE_IDS);

  it("erkennt Läden an Marke oder Name", () => {
    expect(storeFromLocation({ osm_brand: "EDEKA", osm_name: "EDEKA Müller" })).toBe("edeka");
    expect(storeFromLocation({ osm_name: "ALDI Nord" })).toBe("aldi");
    expect(storeFromLocation({ osm_name: "Netto" })).toBeNull();
  });

  it("macht aus einem Aktionspreis ein gültiges Angebot", () => {
    const offer = toOffer(priceRow(), "10115", all, "2026-12-06");
    expect(offer).toMatchObject({ id: "openprices-4711", store: "lidl", priceCents: 149, oldPriceCents: 229, quantity: 200, unit: "g", brand: "Milbona" });
    expect(offer).toMatchObject({ validFrom: "2026-12-09", validTo: "2026-12-12" });
    expect(validateOffers([offer]).valid).toHaveLength(1);
  });

  it("verwirft fremde Regionen, alte Meldungen, Normalpreise und Unbekanntes", () => {
    expect(toOffer(priceRow({ location: { osm_brand: "Lidl", osm_address_postcode: "80331" } }), "10115", all, "2026-12-06")).toBeNull();
    expect(toOffer(priceRow({ date: "2026-11-01" }), "10115", all, "2026-12-06")).toBeNull();
    expect(toOffer(priceRow({ price_is_discounted: false }), "10115", all, "2026-12-06")).toBeNull();
    expect(toOffer(priceRow({ currency: "CHF" }), "10115", all, "2026-12-06")).toBeNull();
    expect(toOffer({ unerwartet: true }, "10115", all, "2026-12-06")).toBeNull();
    expect(toOffer(priceRow(), "10115", new Set(["rewe"] as const), "2026-12-06")).toBeNull();
  });

  it("nutzt den Kilopreis bei loser Ware", () => {
    const offer = toOffer(priceRow({ price_per: "KILOGRAM", product: null, category_tag: "en:bananas", price: 1.19, price_without_discount: null }), "10115", all, "2026-12-06");
    expect(offer).toMatchObject({ quantity: 1, unit: "kg", name: "bananas", priceCents: 119 });
  });

  it("fragt nur Aktionspreise der letzten Tage ab und blättert", async () => {
    const fetchImpl = vi.fn(async (url: URL | RequestInfo) => {
      const u = new URL(String(url));
      expect(u.searchParams.get("price_is_discounted")).toBe("true");
      expect(u.searchParams.get("date__gte")).toBe("2026-12-06");
      const page = Number(u.searchParams.get("page"));
      return json({ items: page === 1 ? Array.from({ length: 100 }, (_, i) => priceRow({ id: i })) : [priceRow({ id: 999 })], pages: 2 });
    });
    const provider = new OpenPricesProvider({ fetchImpl: fetchImpl as unknown as typeof fetch, now: () => NOW });
    const offers = await provider.fetchOffers("10115", STORE_IDS);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(offers).toHaveLength(101);
  });

  it("meldet HTTP-Fehler, damit der Dienst die alten Angebote behält", async () => {
    const provider = new OpenPricesProvider({ fetchImpl: (async () => json({}, 503)) as unknown as typeof fetch, now: () => NOW });
    await expect(provider.fetchOffers("10115", STORE_IDS)).rejects.toThrow(/503/);
  });
});

describe("JSON-Feed", () => {
  it("liest Arrays und { offers }, setzt PLZ und Token ein", async () => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer geheim");
      return json({ offers: [{ store: "lidl", name: "A" }, { store: "netto", name: "B" }] });
    });
    const provider = new JsonFeedProvider("https://feed.example/angebote?plz={plz}", { token: "geheim", fetchImpl: fetchImpl as unknown as typeof fetch });
    const raw = await provider.fetchOffers("10115", STORE_IDS);
    expect(String(fetchImpl.mock.calls[0][0])).toBe("https://feed.example/angebote?plz=10115");
    expect(raw).toEqual([{ store: "lidl", name: "A" }]);
  });

  it("verlangt https", () => {
    expect(() => new JsonFeedProvider("http://feed.example")).toThrow(/https/);
  });
});

describe("Quellen-Auswahl", () => {
  it("schaltet Quellen über OFFER_PROVIDERS", () => {
    expect(createProviders({}).map((p) => p.id)).toEqual(["mock"]);
    expect(createProviders({ OFFER_PROVIDERS: "openprices,feed" }).map((p) => p.id)).toEqual(["openprices"]);
    expect(createProviders({ OFFER_PROVIDERS: "feed", OFFER_FEED_URL: "https://x.example/f.json" }).map((p) => p.id)).toEqual(["feed"]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(createProviders({ OFFER_PROVIDERS: "feed", OFFER_FEED_URL: "ftp://x" })).toEqual([]);
    warn.mockRestore();
  });
});
