import Link from "next/link";
export const metadata = { title: "Not allowed" };
export default function Forbidden() {
  return (
    <div className="max-w-xl space-y-3">
      <h1 className="font-display text-5xl">Not allowed</h1>
      <p>Your role doesn&apos;t include access to that section. Ask the founder to adjust your role if you need it.</p>
      <Link href="/admin" className="btn btn-outline">Back to dashboard</Link>
    </div>
  );
}
