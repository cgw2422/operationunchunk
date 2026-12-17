"use client";
/** Sign out, and stop this device's offline page from queuing check-ins for this account. */
export function SignOutForm({ className = "btn btn-ghost btn-sm" }: { className?: string }) {
  return (
    <form action="/logout" method="post" onSubmit={() => { try { localStorage.removeItem("ou-last-user"); localStorage.removeItem("ou-units"); } catch { /* storage blocked */ } }}>
      <button className={className} type="submit">Sign out</button>
    </form>
  );
}
