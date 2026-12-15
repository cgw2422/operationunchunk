import { Logo } from "@/components/brand/Logo";

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="paper flex min-h-screen flex-col">
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-5 py-8 sm:py-12">
        <div className="flex justify-center"><Logo size={120} priority imgClassName="h-[104px] w-auto sm:h-[120px]" /></div>
        <div className="mt-6 rounded-xl border border-stone-200 bg-[#fffdf8] p-6 shadow-[0_12px_30px_-16px_rgba(32,35,30,.6)]">
          <h1 className="font-display text-4xl"><span className="swoosh inline-block pb-[0.18em] [background-size:100%_0.16em]">{title}</span></h1>
          <div className="mt-5">{children}</div>
        </div>
      </main>
      <div aria-hidden className="h-24 bg-[url('/brand/art/forest-band-mobile.svg')] bg-cover bg-bottom sm:h-32 sm:bg-[url('/brand/art/forest-band.svg')]" />
      <div aria-hidden className="canvas-forest h-6" />
    </div>
  );
}
