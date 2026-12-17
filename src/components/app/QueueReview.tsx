"use client";
import { useCallback, useEffect, useState } from "react";
import { enqueue, flushQueue, listQueue, removeQueued, QUEUE_EVENT, type QueuedCheckIn } from "./offline-queue";

/** Check-ins waiting on this device, including any the server refused (with the reason). */
export function QueueReview({ userId }: { userId: string }) {
  const [items, setItems] = useState<QueuedCheckIn[]>([]);
  const load = useCallback(async () => { try { setItems(await listQueue(userId)); } catch { setItems([]); } }, [userId]);
  useEffect(() => {
    load();
    window.addEventListener(QUEUE_EVENT, load);
    return () => window.removeEventListener(QUEUE_EVENT, load);
  }, [load]);
  if (!items.length) return null;
  return (
    <section id="queue" aria-labelledby="queue-title" className="panel scroll-mt-20 p-4">
      <h2 id="queue-title" className="font-heading text-lg font-extrabold">Saved on this phone</h2>
      <ul className="mt-2 divide-y divide-stone-200">
        {items.map((i) => (
          <li key={i.clientId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span>
              <b>{i.payload.date} {i.payload.time}</b> · {i.label}
              {i.status === "error" ? <span className="block text-danger">Not saved: {i.error}</span> : <span className="block text-stone-700">Waiting to sync</span>}
            </span>
            <span className="flex gap-2">
              {i.status === "error" && <button type="button" className="btn btn-outline btn-sm" onClick={async () => { await enqueue({ ...i, status: "pending", error: undefined }); await flushQueue(userId); }}>Try again</button>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Discard this check-in from this phone? It hasn't been saved to your account.")) removeQueued(i.clientId); }}>Discard</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
