import { describe, expect, it } from "vitest";
import { formatWeekdayDate, isoWeek, startOfWeek, weekLabel } from "@/lib/core/dates";
import { offerWeek } from "@/lib/offers/mock-provider";

describe("Datum", () => {
  it("berechnet die ISO-Kalenderwoche", () => {
    expect(isoWeek(new Date(2026, 11, 9))).toBe(50);
    expect(isoWeek(new Date(2027, 0, 1))).toBe(53); // Freitag gehört zur KW 53 von 2026
    expect(isoWeek(new Date(2025, 11, 29))).toBe(1);
  });

  it("beginnt Wochen am Montag", () => {
    expect(startOfWeek(new Date(2026, 11, 13)).getDate()).toBe(7); // Sonntag → Montag davor
    expect(startOfWeek(new Date(2026, 11, 7)).getDate()).toBe(7);
  });

  it("baut das Wochen-Label wie im Design", () => {
    expect(weekLabel(new Date(2026, 11, 9))).toBe("KW 50 · 7.–13. Dez");
    expect(weekLabel(new Date(2025, 11, 31))).toBe("KW 1 · 29. Dez – 4. Jan");
  });

  it("Prospektwoche endet am Samstag", () => {
    expect(formatWeekdayDate(offerWeek(new Date(2026, 11, 9)).to)).toBe("Sa., 12. Dez");
  });
});
