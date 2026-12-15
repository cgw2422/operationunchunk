"use server";
import { redirect } from "next/navigation";
import { assertTracker } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { buildReport } from "@/lib/tracking/reports";
import { getTrackerContext } from "@/lib/tracking/context";
import { dbDate, isLocalDate, formatShortDate, daysBetween } from "@/shared/dates";
import { fromGrams, round, weightLabel, formatMinutes } from "@/shared/units";
import { newBlockId, type ArticleBlock } from "@/shared/blocks";
import { uniqueArticleSlug } from "@/lib/articles";
import { audit } from "@/lib/audit";

const PERIODS = ["WEEKLY", "MONTHLY", "ANNUAL", "CUSTOM"] as const;

export async function saveReportAction(fd: FormData) {
  const u = await assertTracker();
  const period = String(fd.get("period"));
  const from = String(fd.get("from")), to = String(fd.get("to"));
  if (!PERIODS.includes(period as never) || !isLocalDate(from) || !isLocalDate(to) || to < from || daysBetween(from, to) > 3700) return;
  const rep = await buildReport(u.id, from, to);
  const report = await db.progressReport.create({
    data: { userId: u.id, period: period as (typeof PERIODS)[number], startDate: dbDate(from), endDate: dbDate(to), data: JSON.parse(JSON.stringify(rep)) },
  });
  if (fd.get("draft") && can(u, "articles.manage")) {
    const ctx = await getTrackerContext(u.id);
    const wu = ctx.prefs.weightUnit;
    const title = period === "MONTHLY" ? `Monthly Recap: ${formatShortDate(from)} – ${formatShortDate(to)}` : `Weekly Debrief: ${formatShortDate(from)} – ${formatShortDate(to)}`;
    const lines: string[] = [];
    if (rep.weight.change != null) lines.push(`Weight change: ${rep.weight.change > 0 ? "+" : ""}${round(fromGrams(rep.weight.change, wu), 1)} ${weightLabel(wu)} across ${rep.weight.weighIns} weigh-ins.`);
    if (rep.exercise.workouts || rep.exercise.minutes) lines.push(`Workouts: ${rep.exercise.workouts} (${formatMinutes(rep.exercise.minutes)}).`);
    if (rep.activity.totalSteps) lines.push(`Steps: ${rep.activity.totalSteps.toLocaleString()}.`);
    if (rep.milestones.length) lines.push(`Milestones: ${rep.milestones.map((m) => m.title).join(", ")}.`);
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const body: ArticleBlock[] = [
      { id: newBlockId(), type: "callout", props: { tone: "info", title: "Draft from your private report", html: "<p>Review every number below and remove anything you don't want public. Nothing here is published until you approve it.</p>" } },
      { id: newBlockId(), type: "heading", role: "numbers", props: { level: 2, text: "By the numbers" } },
      { id: newBlockId(), type: "text", role: "numbers", props: { html: lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "<p></p>" } },
      { id: newBlockId(), type: "heading", role: "biggestWin", props: { level: 2, text: "Biggest win" } },
      { id: newBlockId(), type: "text", role: "biggestWin", props: { html: "<p></p>" } },
      { id: newBlockId(), type: "heading", role: "struggles", props: { level: 2, text: "What was hard" } },
      { id: newBlockId(), type: "text", role: "struggles", props: { html: "<p></p>" } },
      { id: newBlockId(), type: "heading", role: "nextMission", props: { level: 2, text: "Next mission" } },
      { id: newBlockId(), type: "text", role: "nextMission", props: { html: "<p></p>" } },
    ];
    const article = await db.article.create({
      data: { type: period === "MONTHLY" ? "MONTHLY_RECAP" : "WEEKLY_DEBRIEF", title, slug: await uniqueArticleSlug(title), body: body as object[], authorId: u.id, status: "DRAFT" },
    });
    await db.progressReport.update({ where: { id: report.id }, data: { articleId: article.id } });
    await audit(u.id, "report.draft_article", "Article", article.id);
    redirect(`/admin/articles/${article.id}`);
  }
  redirect(`/app/reports?period=${period}&${period === "CUSTOM" ? `from=${from}&to=${to}` : `anchor=${from}`}`);
}
