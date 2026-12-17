import { requireTrackerPage } from "@/lib/auth/session";
import { InstallPrompt } from "@/components/app/InstallPrompt";

export const metadata = { title: "Install the app" };

export default async function InstallPage() {
  await requireTrackerPage("/app/install");
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="font-display text-5xl">Install the app</h1>
        <p className="mt-1 text-stone-700">Add Operation UnChunk to your home screen. It opens full-screen, straight to Mission Control while you&apos;re signed in, and keeps you signed in on that phone.</p>
      </div>
      <InstallPrompt />
      <section className="panel p-4" aria-labelledby="ios">
        <h2 id="ios" className="font-heading text-xl font-extrabold">iPhone or iPad (Safari)</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li>Open this site in <b>Safari</b> (other iPhone browsers may not offer it).</li>
          <li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li>
          <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>. Open it from the new UnChunk icon.</li>
        </ol>
      </section>
      <section className="panel p-4" aria-labelledby="android">
        <h2 id="android" className="font-heading text-xl font-extrabold">Android (Chrome)</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li>Open this site in <b>Chrome</b>.</li>
          <li>Tap the <b>⋮</b> menu in the top-right corner.</li>
          <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>
          <li>Confirm. Open it from your home screen or app drawer.</li>
        </ol>
      </section>
      <section className="panel p-4 text-sm" aria-labelledby="offline">
        <h2 id="offline" className="font-heading text-xl font-extrabold">Offline</h2>
        <p className="mt-2">Without a connection you can still record a quick check-in. It&apos;s kept on that phone only and syncs to your account automatically the next time you open the app online. A yellow banner shows anything still waiting. Pages and your history need a connection, and for privacy they&apos;re never stored on the phone.</p>
        <p className="mt-2">Signing out stops that phone from saving offline check-ins for your account.</p>
      </section>
    </div>
  );
}
