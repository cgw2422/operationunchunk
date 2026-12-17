"use client";
import { useActionState } from "react";
import { uploadPhotoAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function PhotoUpload({ today, unit, date }: { today: string; unit: string; date?: string }) {
  const [state, action] = useActionState<FormState, FormData>(uploadPhotoAction, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="field"><label className="label" htmlFor="ph">Photos</label><input id="ph" name="photos" type="file" accept="image/*" multiple required className="input min-h-12" /><p className="hint">Take a photo or choose from your library. Stored privately and optimized; location and camera metadata are removed.</p></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="field"><label className="label" htmlFor="ph-d">Date</label><input id="ph-d" name="date" type="date" defaultValue={date ?? today} max={today} className="input" /></div>
        <div className="field"><label className="label" htmlFor="ph-p">Pose</label><select id="ph-p" name="pose" className="input"><option value="FRONT">Front</option><option value="SIDE">Side</option><option value="BACK">Back</option><option value="CUSTOM">Other</option></select></div>
        <div className="field"><label className="label" htmlFor="ph-w">Weight ({unit})</label><input id="ph-w" name="weight" type="text" inputMode="decimal" className="input" placeholder="that day’s weigh-in" /></div>
        <div className="field"><label className="label" htmlFor="ph-l">Caption</label><input id="ph-l" name="label" maxLength={200} className="input" placeholder="optional" /></div>
      </div>
      <div className="field"><label className="label" htmlFor="ph-n">Private notes</label><input id="ph-n" name="notes" className="input" /></div>
      <p className="hint">Leave weight blank to link the weigh-in you recorded on that date (if there is one).</p>
      {state.errors && <p role="alert" className="error-text">{Object.values(state.errors)[0]}</p>}
      {state.ok && <p role="status" className="font-semibold text-mission">{state.message}</p>}
      <SubmitButton className="btn btn-primary justify-self-start" pendingLabel="Uploading…">Upload</SubmitButton>
    </form>
  );
}
