"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { resetPasswordAction } from "@/app/forgot-password/actions";

export function ResetForm({ minLength }: { minLength: number }) {
  // The token travels in the URL fragment so it is never sent to the server in a URL. Read it once,
  // then remove it from the address bar and history.
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const read = useRef<string | null>(null);
  useEffect(() => {
    // Read exactly once (effects can run twice in development), then clear the fragment.
    if (read.current === null) {
      read.current = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
      if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    }
    setToken(read.current);
  }, []);

  if (token === null) return <p className="text-sm text-stone-700">Checking your link…</p>;
  if (done) {
    return (
      <div role="status" className="space-y-4 text-sm">
        <p className="rounded-md border-l-4 border-mission bg-mission-100 px-4 py-3">Your password has been changed and you&apos;ve been signed out everywhere.</p>
        <Link href="/login" className="btn btn-primary w-full">Sign in</Link>
      </div>
    );
  }
  if (!token) {
    return (
      <div className="space-y-4 text-sm">
        <p role="alert" className="rounded-md border-l-4 border-danger bg-bone-200 px-4 py-3">This reset link is incomplete. Open the link from your email again, or request a new one.</p>
        <Link href="/forgot-password" className="btn btn-outline w-full">Request a new link</Link>
      </div>
    );
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => {
          const r = await resetPasswordAction(token, String(fd.get("password") || ""), String(fd.get("confirm") || ""));
          if (r.ok) setDone(true);
          else setError(r.error ?? "Something went wrong.");
        });
      }}
    >
      <div className="field">
        <label className="label" htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={minLength} required className="input" aria-describedby="pw-hint" />
        <p id="pw-hint" className="hint">At least {minLength} characters. A short phrase is easiest to remember.</p>
      </div>
      <div className="field">
        <label className="label" htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={minLength} required className="input" />
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error} {/expired|invalid/i.test(error) && <Link href="/forgot-password" className="underline">Request a new link</Link>}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
