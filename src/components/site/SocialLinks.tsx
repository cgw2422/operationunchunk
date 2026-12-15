const ICONS: Record<string, string> = {
  tiktok: "M16.6 5.8a4.3 4.3 0 0 1-3.4-3.8h-3v13.2a2.6 2.6 0 1 1-1.9-2.5V9.6a5.7 5.7 0 1 0 4.9 5.6V8.6a7.3 7.3 0 0 0 4.3 1.4V7a4.3 4.3 0 0 1-.9-1.2Z",
  youtube: "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15V9l5.2 3Z",
  instagram: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4ZM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM12 3c-2.4 0-2.7 0-3.7.1-3.3.1-4.9 1.7-5 5C3 9.3 3 9.6 3 12s0 2.7.1 3.7c.1 3.3 1.7 4.9 5 5 1 .1 1.3.1 3.9.1s2.7 0 3.7-.1c3.3-.1 4.9-1.7 5-5 .1-1 .1-1.3.1-3.7s0-2.7-.1-3.7c-.1-3.3-1.7-4.9-5-5C14.7 3 14.4 3 12 3Z",
  facebook: "M14 8V6.2c0-.8.2-1.2 1.4-1.2H17V2h-2.6C11.3 2 10 3.5 10 6v2H8v3h2v11h4V11h2.7l.3-3Z",
};
const NAMES: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", facebook: "Facebook" };

export function SocialLinks({ social, className = "" }: { social: Record<string, string>; className?: string }) {
  const entries = Object.entries(social).filter(([k, v]) => v && ICONS[k]);
  if (!entries.length) return null;
  return (
    <ul className={`flex gap-2 ${className}`}>
      {entries.map(([k, v]) => (
        <li key={k}>
          <a href={v} target="_blank" rel="noopener noreferrer" aria-label={`Operation Unchunk on ${NAMES[k]}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-current hover:text-signal">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden><path d={ICONS[k]} /></svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
