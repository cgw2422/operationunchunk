import Link from "next/link";
import type { ReactNode } from "react";

export function AdminHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
      <div>
        {back && <Link href={back.href} className="text-sm font-semibold text-mission underline">← {back.label}</Link>}
        <h1 className="font-display text-4xl sm:text-5xl">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-stone-700">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, actions, id }: { title?: string; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className="panel scroll-mt-20 p-4 sm:p-5">
      {(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h2 className="font-heading text-lg font-extrabold">{title}</h2>}{actions}</div>}
      {children}
    </section>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="overflow-x-auto border-2 border-charcoal bg-white">
      <table className="w-full text-sm">
        <thead className="bg-bone-200"><tr>{head.map((h) => <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-heading text-xs uppercase tracking-wider">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-stone-200">{children}</tbody>
      </table>
      {empty && <p className="p-4 text-center text-sm text-stone-700">{empty}</p>}
    </div>
  );
}

export const STATUS_TONE: Record<string, "stone" | "green" | "orange" | "dark" | "red"> = {
  DRAFT: "stone", SCHEDULED: "orange", PUBLISHED: "green", UNPUBLISHED: "dark", ARCHIVED: "dark",
  IN_REVIEW: "orange", APPROVED: "green", EXPORTED: "orange", SENT: "green", FAILED: "red", CANCELLED: "dark",
  PENDING: "orange", RUNNING: "orange", DONE: "green", SYNCED: "green",
};

export function Flash({ msg }: { msg?: string }) {
  if (!msg) return null;
  const err = msg.startsWith("⚠️");
  return <div role={err ? "alert" : "status"} className={`mb-4 border-l-4 px-4 py-3 text-sm ${err ? "border-danger bg-[#fbe9e7]" : "border-mission bg-[#eef2e6]"}`}>{msg.replace(/^⚠️\s*/, "")}</div>;
}
