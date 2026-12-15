import { describe, it, expect } from "vitest";
import { toGrams, fromGrams, formatWeight, toMl, formatVolume, formatMinutes, bmi } from "@/shared/units";
import { addDays, daysBetween, operationDay, isLocalDate, localDateOf, startOfWeek, eachDay } from "@/shared/dates";

describe("units", () => {
  it("round-trips pounds through grams", () => {
    expect(toGrams(280, "LB")).toBe(127006);
    expect(Math.round(fromGrams(toGrams(276.4, "LB"), "LB") * 10) / 10).toBe(276.4);
    expect(formatWeight(toGrams(276.4, "LB"), "LB")).toBe("276.4 lb");
    expect(formatWeight(null, "KG")).toBe("—");
  });
  it("handles water and minutes", () => {
    expect(formatVolume(toMl(64, "OZ"), "OZ")).toBe("64 oz");
    expect(formatMinutes(95)).toBe("1h 35m");
    expect(formatMinutes(20)).toBe("20m");
  });
  it("computes BMI only with a valid height", () => {
    expect(bmi(100000, 0)).toBeNull();
    expect(bmi(100000, 200)).toBe(25);
  });
});

describe("dates", () => {
  it("does calendar math on local dates", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(daysBetween("2026-01-01", "2026-01-31")).toBe(30);
    expect(operationDay("2026-01-01", "2026-01-01")).toBe(1);
    expect(operationDay("2026-01-01", "2026-01-10")).toBe(10);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(eachDay("2026-01-30", "2026-02-02")).toHaveLength(4);
    expect(startOfWeek("2026-12-17")).toBe("2026-12-13"); // weeks start on Sunday
  });
  it("uses the user's time zone for 'today'", () => {
    const instant = new Date("2026-12-15T04:30:00Z"); // still Dec 14 in Chicago
    expect(localDateOf(instant, "America/Chicago")).toBe("2026-12-14");
    expect(localDateOf(instant, "UTC")).toBe("2026-12-15");
  });
});
