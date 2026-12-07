import Link from "next/link";
import { Logo } from "@/components/ui/logo";

/** The centred card used by the sign-in, registration and password pages. */
export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground sm:px-5 sm:py-12">
      <section className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <Link href="/" aria-label="Packetwise home" className="inline-flex text-xl font-bold tracking-tight"><Logo /></Link>
        <h1 className="mt-8 text-2xl font-semibold sm:text-3xl">{title}</h1>
        {intro && <p className="mt-2 mb-8 text-sm text-muted">{intro}</p>}
        {!intro && <div className="mb-8" />}
        {children}
      </section>
    </main>
  );
}
