export function PillarIcon({ k, className = "h-12 w-12" }: { k: string; className?: string }) {
  if (k === "faith")
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden>
        <path d="M24 6v36M14 16h20" strokeLinecap="square" />
      </svg>
    );
  if (k === "family")
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
        <circle cx="16" cy="13" r="5" /><circle cx="33" cy="17" r="4" />
        <path d="M7 40v-9a9 9 0 0 1 18 0v9M26 40v-7a7 7 0 0 1 14 0v7" />
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
      <path d="M4 40 18 18l8 11 6-8 12 19Z" strokeLinejoin="round" /><circle cx="35" cy="10" r="4" />
    </svg>
  );
}
