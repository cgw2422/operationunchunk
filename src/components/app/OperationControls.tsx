"use client";
import { useActionState } from "react";
import { deleteOperationAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

/** Permanent deletion: requires the exact operation name, a checkbox and the account password. */
export function DeleteOperationForm({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteOperationAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="field">
        <label className="label" htmlFor="del-confirm">Type the operation name to confirm: <span className="font-mono normal-case">{name}</span></label>
        <input id="del-confirm" name="confirm" className="input" autoComplete="off" aria-invalid={!!e.confirm} />
        {e.confirm && <p className="error-text">{e.confirm}</p>}
      </div>
      <div className="field">
        <label className="label" htmlFor="del-pw">Your password</label>
        <input id="del-pw" name="password" type="password" className="input" autoComplete="current-password" aria-invalid={!!e.password} />
        {e.password && <p className="error-text">{e.password}</p>}
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="ack" className="mt-1" /> I understand this permanently deletes this operation, its daily missions, goal history and operation milestones, and unpublishes its mission logs. It can&apos;t be undone.</label>
      {e.ack && <p className="error-text">{e.ack}</p>}
      {e._ && <p role="alert" className="error-text">{e._}</p>}
      <SubmitButton className="btn btn-danger btn-sm">Delete operation permanently</SubmitButton>
    </form>
  );
}
