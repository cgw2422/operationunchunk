import { describe, it, expect } from "vitest";
import { dailyWeights, rollingAverage, progressSummary, sumNutrients, habitDueOn } from "@/shared/calculations";

describe("progress calculations", () => {
  it("uses the earliest weigh-in of each day", () => {
    const pts = dailyWeights([
      { localDate: "2026-01-02", occurredAt: "2026-01-02T20:00:00Z", weightGrams: 101000 },
      { localDate: "2026-01-02", occurredAt: "2026-01-02T12:00:00Z", weightGrams: 100000 },
      { localDate: "2026-01-01", occurredAt: "2026-01-01T12:00:00Z", weightGrams: 102000 },
    ]);
    expect(pts).toEqual([{ date: "2026-01-01", grams: 102000 }, { date: "2026-01-02", grams: 100000 }]);
  });
  it("rolling average does not invent missing days", () => {
    const avg = rollingAverage([{ date: "2026-01-01", grams: 100000 }, { date: "2026-01-10", grams: 90000 }], 7);
    expect(avg[1].grams).toBe(90000);
  });
  it("summarises progress toward a goal", () => {
    const s = progressSummary(130000, 120000, 100000);
    expect(s.lostGrams).toBe(10000);
    expect(s.goalProgress).toBeCloseTo(1 / 3, 5);
    expect(progressSummary(null, 120000, null).lostGrams).toBeNull();
  });
  it("sums nutrients", () => {
    const n = sumNutrients([{ calories: 500, proteinG: 40 }, { calories: 250, proteinG: 10 }] as never);
    expect(n.calories).toBe(750);
    expect(n.proteinG).toBe(50);
  });
  it("knows which habits are due", () => {
    expect(habitDueOn({ frequency: "DAILY", daysOfWeek: [] }, "2026-12-15")).toBe(true);
  });
});
