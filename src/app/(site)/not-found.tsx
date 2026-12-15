import Link from "next/link";
import { MountainArt } from "@/components/brand/Art";

export default function NotFound() {
  return (
    <section className="canvas-dark relative overflow-hidden text-bone">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 opacity-40" aria-hidden><MountainArt seed={404} height={260} /></div>
      <div className="relative mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="eyebrow text-signal">404 · Off the trail</p>
        <h1 className="font-display text-6xl sm:text-7xl">Page Not Found</h1>
        <p className="mt-4 text-bone/85">That page doesn&apos;t exist (or it moved). Let&apos;s get you back on the mission.</p>
        <p className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/" className="btn btn-primary">Home</Link><Link href="/daily-logs" className="btn btn-outline border-bone text-bone">Daily Logs</Link><Link href="/articles" className="btn btn-outline border-bone text-bone">Articles</Link></p>
      </div>
    </section>
  );
}
