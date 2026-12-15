// Solid pictograms for the three pillars, matching the approved mockup (cross, family, heart-beat).
export function PillarIcon({ k, className = "h-12 w-12" }: { k: string; className?: string }) {
  if (k === "faith")
    return (
      <svg viewBox="0 0 48 48" className={className} fill="currentColor" aria-hidden>
        <path d="M20.5 3h7v11.5H39v7H27.5V45h-7V21.5H9v-7h11.5Z" />
      </svg>
    );
  if (k === "family")
    return (
      <svg viewBox="0 0 48 48" className={className} fill="currentColor" aria-hidden>
        <circle cx="24" cy="11" r="5.5" /><circle cx="11" cy="15" r="4.5" /><circle cx="37" cy="15" r="4.5" />
        <path d="M15 42V29a9 9 0 0 1 18 0v13Z" /><path d="M3 42V31a8 8 0 0 1 12.6-6.5A12 12 0 0 0 13 29v13Z" /><path d="M45 42V31a8 8 0 0 0-12.6-6.5A12 12 0 0 1 35 29v13Z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M24 42S5 30.5 5 17.5A10 10 0 0 1 24 12a10 10 0 0 1 19 5.5C43 30.5 24 42 24 42Z" />
      <path d="M8 24h9l3-6 5 11 3-5h12" />
    </svg>
  );
}
