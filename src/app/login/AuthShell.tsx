import { Logo } from "@/components/brand/Logo";
import { MountainArt } from "@/components/brand/Art";

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="paper flex min-h-screen flex-col">
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-5 py-10">
        <div className="flex justify-center"><Logo size={72} /></div>
        <div className="mt-8 border-2 border-charcoal bg-[#fffdf8] p-6 shadow-[6px_6px_0_#20231E]">
          <h1 className="font-display text-4xl">{title}</h1>
          <div className="mt-5">{children}</div>
        </div>
      </main>
      <MountainArt className="h-24 w-full overflow-hidden [&>svg]:h-full [&>svg]:w-full" seed={3} />
    </div>
  );
}
