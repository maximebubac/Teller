import { describe, expect, it } from "vitest";
import { discountPercent, formatEuro, formatEuroCompact, formatViews } from "@/lib/core/format";

const nbsp = " ";

describe("Formatierung", () => {
  it("formatiert Cent deutsch", () => {
    expect(formatEuro(6240)).toBe(`62,40${nbsp}€`);
    expect(formatEuro(5)).toBe(`0,05${nbsp}€`);
    expect(formatEuro(123456)).toBe(`1.234,56${nbsp}€`);
  });

  it("lässt bei glatten Beträgen die Nachkommastellen weg", () => {
    expect(formatEuroCompact(8000)).toBe(`80${nbsp}€`);
    expect(formatEuroCompact(8050)).toBe(`80,50${nbsp}€`);
  });

  it("kürzt Aufrufzahlen", () => {
    expect(formatViews(2_400_000)).toBe("2,4 Mio.");
    expect(formatViews(890_000)).toBe("890 Tsd.");
    expect(formatViews(512)).toBe("512");
  });

  it("rundet Rabatte ab und fängt Sonderfälle ab", () => {
    expect(discountPercent(999, 699)).toBe(30);
    expect(discountPercent(229, 149)).toBe(34);
    expect(discountPercent(100, 120)).toBe(0);
    expect(discountPercent(0, 0)).toBe(0);
  });
});
