"use client";
import { useId, useState } from "react";

export function NewsletterForm({ source, buttonLabel = "Subscribe for Free", consentText, dark = false, compact = false }: { source: string; buttonLabel?: string; consentText: string; dark?: boolean; compact?: boolean }) {
  const id = useId();
  const [state, setState] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("sending");
    setMsg("");
    const params = new URLSearchParams(window.location.search);
    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: fd.get("email"),
          consent: fd.get("consent") === "on",
          website: fd.get("website"),
          source,
          utm_source: params.get("utm_source"),
          utm_medium: params.get("utm_medium"),
          utm_campaign: params.get("utm_campaign"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setState("ok");
      setMsg(data.message || "You're in! Check your inbox to confirm.");
    } catch (err) {
      setState("error");
      setMsg((err as Error).message);
    }
  }
  if (state === "ok") {
    return (
      <div role="status" className={`border-l-4 border-signal px-4 py-3 ${dark ? "bg-charcoal-700 text-bone" : "bg-bone-200"}`}>
        <p className="font-heading font-extrabold uppercase tracking-wide">Welcome to the mission!</p>
        <p className="mt-1 text-sm">{msg}</p>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate={false} className="w-full">
      <div className={`flex ${compact ? "flex-col sm:flex-row" : "flex-col sm:flex-row"} gap-2`}>
        <label htmlFor={`${id}-email`} className="sr-only">Email address</label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Email address"
          className="input min-w-0 flex-1"
          aria-describedby={msg ? `${id}-msg` : undefined}
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={state === "sending"}>
          {state === "sending" ? "Subscribing…" : buttonLabel}
        </button>
      </div>
      {/* honeypot */}
      <div aria-hidden="true" className="absolute left-[-10000px] h-px w-px overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className={`mt-2.5 flex items-start gap-2 text-xs leading-snug ${dark ? "text-bone/85" : "text-stone-700"}`}>
        <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 accent-[#556B2F]" />
        <span>{consentText}</span>
      </label>
      {state === "error" && (
        <p id={`${id}-msg`} role="alert" className={`mt-2 text-sm font-semibold ${dark ? "text-signal" : "text-danger"}`}>{msg}</p>
      )}
    </form>
  );
}
