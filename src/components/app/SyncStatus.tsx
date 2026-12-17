"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { flushQueue, listQueue, QUEUE_EVENT } from "./offline-queue";

/**
 * Shows check-ins saved on this device that haven't reached the server yet, and sends them when
 * the connection returns. Each queued check-in carries its own id, so a resend can't duplicate it.
 */
export function SyncStatus({ userId, units }: { userId: string; units: { weight: string; volume: string } }) {
  const router = useRouter();
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(0);
  const [offline, setOffline] = useState(false);
  const [signIn, setSignIn] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const q = await listQueue(userId);
      setPending(q.filter((x) => x.status !== "error").length);
      setFailed(q.filter((x) => x.status === "error").length);
    } catch { /* IndexedDB unavailable (private mode): nothing queued */ }
  }, [userId]);

  const sync = useCallback(async () => {
    try {
      const r = await flushQueue(userId);
      setSignIn(!!r.needsSignIn);
      if (r.sent) router.refresh();
    } catch { /* ignore */ }
    refresh();
  }, [userId, router, refresh]);

  useEffect(() => {
    // Lets the offline page queue a check-in for this account (on this device only).
    try { localStorage.setItem("ou-last-user", userId); localStorage.setItem("ou-units", JSON.stringify(units)); } catch { /* storage blocked */ }
  }, [userId, units.weight, units.volume]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setOffline(!navigator.onLine);
    sync();
    const on = () => { setOffline(false); sync(); };
    const off = () => setOffline(true);
    const changed = () => refresh();
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(QUEUE_EVENT, changed);
    const vis = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener(QUEUE_EVENT, changed);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [sync, refresh]);

  if (!pending && !failed && !offline) return null;
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-signal bg-[#fff5e8] px-3 py-2 text-sm">
      <span>
        {offline ? "You're offline. " : ""}
        {pending ? `${pending} check-in${pending === 1 ? "" : "s"} saved on this phone, waiting to sync.` : offline ? "New check-ins will be saved on this phone and synced later." : ""}
        {failed ? ` ${failed} couldn't be saved — open Check-In to review.` : ""}
        {signIn ? " Sign in again to finish syncing." : ""}
      </span>
      {!offline && pending > 0 && <button type="button" className="btn btn-outline btn-sm" onClick={sync}>Sync now</button>}
      {failed > 0 && <Link href="/app/check-in#queue" className="btn btn-ghost btn-sm">Review</Link>}
    </div>
  );
}
