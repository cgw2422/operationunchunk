// Status badge and the pause / resume / complete / reopen / archive controls for an operation.
import { Badge } from "@/components/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { operationStatusAction } from "@/app/app/actions";

type Status = "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
const LABEL: Record<Status, string> = { ACTIVE: "Active", PAUSED: "Paused", COMPLETED: "Completed", ARCHIVED: "Archived" };

export function StatusBadge({ status }: { status: Status }) {
  return <Badge tone={status === "ACTIVE" ? "green" : status === "PAUSED" ? "orange" : "stone"}>{LABEL[status]}</Badge>;
}

export function OperationStatusButtons({ op, today, returnTo }: { op: { id: string; status: Status; name: string }; today: string; returnTo: string }) {
  const hidden = (action: string) => (<><input type="hidden" name="id" value={op.id} /><input type="hidden" name="action" value={action} /><input type="hidden" name="returnTo" value={returnTo} /></>);
  return (
    <div className="flex flex-wrap items-start gap-2">
      {op.status === "ACTIVE" && <form action={operationStatusAction}>{hidden("pause")}<SubmitButton className="btn btn-outline btn-sm">Pause operation</SubmitButton></form>}
      {op.status === "PAUSED" && <form action={operationStatusAction}>{hidden("resume")}<SubmitButton className="btn btn-primary btn-sm">Resume operation</SubmitButton></form>}
      {(op.status === "ACTIVE" || op.status === "PAUSED") && (
        <details className="w-full sm:w-auto"><summary className="btn btn-outline btn-sm cursor-pointer list-none">Complete operation…</summary>
          <form action={operationStatusAction} className="mt-2 flex flex-wrap items-end gap-2 border border-stone-200 bg-[#fffdf8] p-3">
            {hidden("complete")}
            <div className="field"><label className="label" htmlFor={`end-${op.id}`}>End date</label><input id={`end-${op.id}`} name="endDate" type="date" max={today} defaultValue={today} className="input w-auto" /></div>
            <div className="field"><label className="label" htmlFor={`note-${op.id}`}>Note (optional)</label><input id={`note-${op.id}`} name="note" maxLength={500} className="input" /></div>
            <ConfirmButton className="btn btn-primary btn-sm" message={`Complete "${op.name}"? Everything stays in your history and you can reopen it later.`}>Complete</ConfirmButton>
          </form></details>
      )}
      {(op.status === "COMPLETED" || op.status === "ARCHIVED") && <form action={operationStatusAction}>{hidden("reopen")}<ConfirmButton className="btn btn-outline btn-sm" message="Reopen this operation? If another operation is current, it will be marked completed (nothing is deleted).">Reopen operation</ConfirmButton></form>}
      {op.status === "COMPLETED" && <form action={operationStatusAction}>{hidden("archive")}<SubmitButton className="btn btn-ghost btn-sm">Archive</SubmitButton></form>}
      {op.status === "ARCHIVED" && <form action={operationStatusAction}>{hidden("unarchive")}<SubmitButton className="btn btn-ghost btn-sm">Restore from archive</SubmitButton></form>}
    </div>
  );
}
