"use client";
import { useActionState } from "react";
import { saveFoodAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function SavedFoodForm({ d = {}, id }: { d?: Record<string, string>; id?: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveFoodAction, {});
  const e = state.errors ?? {};
  const inp = (name: string, label: string, p: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field"><label className="label" htmlFor={`sf-${name}`}>{label}</label><input id={`sf-${name}`} name={name} defaultValue={d[name] ?? ""} className="input" aria-invalid={!!e[name]} {...p} />{e[name] && <p className="error-text">{e[name]}</p>}</div>
  );
  return (
    <form action={action} className="grid gap-3">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="grid gap-3 sm:grid-cols-2">{inp("name", "Name", { required: true })}{inp("brand", "Brand (optional)")}</div>
      <div className="grid grid-cols-2 gap-3">{inp("servingSize", "Serving size", { type: "number", step: "0.1", inputMode: "decimal" })}{inp("servingUnit", "Unit", { placeholder: "serving" })}</div>
      <p className="hint -mt-1">Nutrition per one serving:</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{inp("calories", "Calories", { type: "number", required: true, inputMode: "numeric" })}{inp("proteinG", "Protein g", { type: "number", step: "0.1" })}{inp("carbsG", "Carbs g", { type: "number", step: "0.1" })}{inp("fatG", "Fat g", { type: "number", step: "0.1" })}</div>
      <div className="grid grid-cols-3 gap-3">{inp("fiberG", "Fiber g", { type: "number", step: "0.1" })}{inp("sugarG", "Sugar g", { type: "number", step: "0.1" })}{inp("sodiumMg", "Sodium mg", { type: "number" })}</div>
      <div className="flex gap-5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="isFavorite" defaultChecked={d.isFavorite === "on"} className="h-5 w-5 accent-[#556B2F]" /> Favorite</label><label className="flex items-center gap-2"><input type="checkbox" name="isEstimate" defaultChecked={d.isEstimate === "on"} className="h-5 w-5 accent-[#556B2F]" /> Estimated values</label></div>
      {e._ && <p className="error-text">{e._}</p>}
      <SubmitButton className="btn btn-primary justify-self-start">Save food</SubmitButton>
    </form>
  );
}
