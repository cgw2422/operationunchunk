"use client";
// On-device queue for check-ins saved while offline. Stored in this browser's IndexedDB only (never
// in the service-worker cache), tagged with the signed-in user so one person's queued entries are
// never sent from another person's session. Each item keeps its client id, so replays are
// idempotent on the server (SyncReceipt): an item is never saved twice.

export interface QueuedCheckIn {
  clientId: string;
  userId: string;
  payload: { clientId: string; date: string; time: string; values: Record<string, string>; confirmUnusual: boolean };
  createdAt: number;
  status: "pending" | "error";
  error?: string;
  label: string;
}

const DB = "ou-offline";
const STORE = "checkins";
export const QUEUE_EVENT = "ou-queue-changed";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "clientId" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? (req.result as T) : undefined);
    t.onerror = () => reject(t.error);
  });
}
const changed = () => window.dispatchEvent(new Event(QUEUE_EVENT));

export function newClientId() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function enqueue(item: QueuedCheckIn) {
  await tx("readwrite", (s) => s.put(item));
  changed();
}
export async function listQueue(userId: string): Promise<QueuedCheckIn[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = ((await tx<QueuedCheckIn[]>("readonly", (s) => s.getAll() as IDBRequest<QueuedCheckIn[]>)) ?? []);
  return all.filter((i) => i.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}
export async function removeQueued(clientId: string) {
  await tx("readwrite", (s) => s.delete(clientId));
  changed();
}

export type PostResult = { ok: boolean; status: number; body: { ok?: boolean; errors?: Record<string, string>; confirm?: Record<string, string>; saved?: { field: string; kind: string; id: string }[]; duplicate?: boolean } } | { network: true };

export async function postCheckIn(payload: QueuedCheckIn["payload"]): Promise<PostResult> {
  try {
    const res = await fetch("/api/app/checkin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), credentials: "same-origin", cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok && body.ok === true, status: res.status, body };
  } catch {
    return { network: true };
  }
}

let flushing = false;
/** Send queued check-ins for this user. Stops at the first network failure or sign-in problem. */
export async function flushQueue(userId: string): Promise<{ sent: number; remaining: number; needsSignIn?: boolean }> {
  if (flushing || !navigator.onLine) return { sent: 0, remaining: (await listQueue(userId)).length };
  flushing = true;
  let sent = 0;
  let needsSignIn = false;
  try {
    for (const item of await listQueue(userId)) {
      if (item.status === "error") continue;
      const r = await postCheckIn(item.payload);
      if ("network" in r) break;
      if (r.status === 401) { needsSignIn = true; break; }
      if (r.ok) { await removeQueued(item.clientId); sent++; continue; }
      const msg = Object.values(r.body.errors ?? r.body.confirm ?? {})[0] ?? "This check-in couldn't be saved.";
      await enqueue({ ...item, status: "error", error: msg });
    }
  } finally {
    flushing = false;
  }
  return { sent, remaining: (await listQueue(userId)).length, needsSignIn };
}
