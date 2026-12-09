const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euroWhole = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const amountFmt = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

/** 6240 → „62,40 €“ (geschütztes Leerzeichen vor €) */
export function formatEuro(cents: number): string {
  return euro.format(Math.round(cents) / 100);
}

/** 8000 → „80 €“, 8050 → „80,50 €“ */
export function formatEuroCompact(cents: number): string {
  return cents % 100 === 0 ? euroWhole.format(cents / 100) : formatEuro(cents);
}

/** 1.5 → „1,5“ */
export function formatAmount(value: number): string {
  return amountFmt.format(value);
}

/** 2_400_000 → „2,4 Mio.“, 890_000 → „890 Tsd.“ */
export function formatViews(views: number): string {
  if (views >= 1_000_000) return `${oneDecimal.format(views / 1_000_000)} Mio.`;
  if (views >= 1_000) return `${Math.round(views / 1_000)} Tsd.`;
  return String(views);
}

/** Rabatt in ganzen Prozent, abgerundet wie auf Prospekten üblich. */
export function discountPercent(regularCents: number, offerCents: number): number {
  if (regularCents <= 0 || offerCents >= regularCents) return 0;
  return Math.floor(((regularCents - offerCents) / regularCents) * 100);
}
