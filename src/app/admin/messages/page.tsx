import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader } from "@/components/admin/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { messageAction } from "../actions";

export const metadata = { title: "Messages" };
export default async function Messages() {
  await requirePermissionPage("settings.manage");
  const msgs = await db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="max-w-4xl">
      <AdminHeader title="Messages" description="Submissions from the contact form." />
      {msgs.length === 0 && <p className="text-sm text-stone-700">No messages yet.</p>}
      <ul className="space-y-3">{msgs.map((m) => (
        <li key={m.id} className={`panel p-4 ${m.handledAt ? "opacity-70" : ""}`}>
          <p className="text-sm"><strong>{m.name}</strong> · <a className="underline" href={`mailto:${m.email}`}>{m.email}</a> · <span className="text-stone-700">{m.createdAt.toLocaleString()}</span></p>
          {m.subject && <p className="font-semibold">{m.subject}</p>}
          <p className="mt-1 whitespace-pre-wrap text-sm">{m.message}</p>
          <div className="mt-2 flex gap-2">
            <form action={messageAction}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="action" value={m.handledAt ? "unread" : "handled"} /><SubmitButton className="btn btn-outline btn-sm">{m.handledAt ? "Mark unread" : "Mark handled"}</SubmitButton></form>
            <form action={messageAction}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="action" value="delete" /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this message?">Delete</ConfirmButton></form>
          </div>
        </li>))}</ul>
    </div>
  );
}
