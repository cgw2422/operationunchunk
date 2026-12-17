// Today's Mission Report: filled only from the owner's own records for the chosen date, unrecorded
// stats are marked (never zero or copied from another day), and other admins can't use it.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { loadUser, type AuthUser } from "@/lib/auth/core";
import { createUserWithRoles } from "@/lib/founder";
import { saveOperation } from "@/lib/tracking/operations";
import { saveCheckIn } from "@/lib/tracking/checkin";
import { buildMissionReport, reportOptions } from "@/lib/newsletter/mission-report";
import { renderEmail } from "@/lib/newsletter/render";
import { makeBlock } from "@/shared/newsletter";
import { addDays, todayIn } from "@/shared/dates";
import { resetDb } from "./helpers";

let owner: AuthUser;
let admin: AuthUser;
const today = todayIn("America/Chicago");
const start = addDays(today, -10);
const d1 = addDays(start, 2);
const d2 = addDays(start, 4);

beforeAll(async () => {
  const f = await resetDb();
  owner = (await loadUser(f.id))!;
  admin = (await loadUser((await createUserWithRoles({ email: "admin2@example.test", name: "Site Admin", password: "admin-password-12345", roles: ["admin"] })).id))!;
  await saveOperation(owner.id, { name: "Operation UnChunk", startDate: start, startWeight: "324", goalWeight: "180" });
  await saveCheckIn(owner.id, { clientId: "mr-test-0001", date: d1, time: "07:00", values: { weight: "320", glucose: "101", ketones: "0.8" }, confirmUnusual: false });
  await saveCheckIn(owner.id, { clientId: "mr-test-0002", date: d2, time: "07:00", values: { systolic: "126", diastolic: "80" }, confirmUnusual: false });
});
afterAll(async () => { await db.$disconnect(); });

describe("mission report", () => {
  it("other admins can't pull anyone's tracking data", async () => {
    await expect(reportOptions(admin, d1)).rejects.toThrow(/owner/);
    await expect(buildMissionReport(admin, d1, { metrics: ["glucose"], milestoneIds: [], journal: [], photoIds: [] })).rejects.toThrow(/owner/);
  });

  it("uses that date's readings and marks the rest as not recorded", async () => {
    const r = await buildMissionReport(owner, d2, { metrics: ["bloodPressure", "glucose", "ketones"], milestoneIds: [], journal: [], photoIds: ["not-a-real-photo"] });
    expect(r.day).toBe(5);
    const m = Object.fromEntries(r.metrics.map((x) => [x.label, x.value]));
    expect(m["Blood pressure"]).toBe("126/80");
    expect(m["Blood glucose"]).toBeNull(); // recorded on d1, not d2: never carried forward
    const current = r.headline.find((h) => h.label === "Current")!;
    expect(current.value).toMatch(/320/);
    expect(current.note).toMatch(/Not weighed on this date/);
    expect(r.headline.find((h) => h.label === "Total lost")!.value).toMatch(/^4/);
    expect(r.photos).toEqual([]); // only already-public photo copies from that date
    const block = { ...makeBlock("missionReport"), props: { heading: "Today's Mission Report", report: r } };
    const { html, text } = renderEmail([block], { issueNumber: 1, issueDate: d2, subject: "x" });
    expect(html).toContain("126/80");
    expect(text).toMatch(/Not recorded on this date/);
  });

  it("rejects future dates", async () => {
    await expect(buildMissionReport(owner, addDays(today, 2), { metrics: [], milestoneIds: [], journal: [], photoIds: [] })).rejects.toThrow(/earlier/);
  });
});
