"use client";
import { useActionState } from "react";
import { contactAction, type ContactState } from "./actions";
import { SubmitButton } from "@/components/ui/client";
import { Alert } from "@/components/ui";

export function ContactForm() {
  const [s, act] = useActionState<ContactState, FormData>(contactAction, {});
  if (s.ok) return <Alert tone="success" title="Message sent">Thanks for reaching out. I read every message, though I may not be able to reply to all of them.</Alert>;
  const f = s.fields ?? {};
  return (
    <form action={act} className="space-y-4" noValidate>
      {s.error && <Alert tone="error">{s.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="cn">Name</label><input id="cn" name="name" required autoComplete="name" defaultValue={f.name} className="input" /></div>
        <div className="field"><label className="label" htmlFor="ce">Email</label><input id="ce" name="email" type="email" required autoComplete="email" defaultValue={f.email} className="input" /></div>
      </div>
      <div className="field"><label className="label" htmlFor="cs">Subject (optional)</label><input id="cs" name="subject" defaultValue={f.subject} className="input" /></div>
      <div className="field"><label className="label" htmlFor="cm">Message</label><textarea id="cm" name="message" rows={6} required defaultValue={f.message} className="input" /></div>
      <div aria-hidden className="hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="hint">Please don&apos;t send medical details. I&apos;m not a medical professional and can&apos;t give medical advice.</p>
      <SubmitButton className="btn btn-primary" pendingLabel="Sending…">Send message</SubmitButton>
    </form>
  );
}
