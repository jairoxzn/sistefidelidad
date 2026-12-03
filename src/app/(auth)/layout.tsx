import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-7 bg-[radial-gradient(60rem_30rem_at_50%_-8rem,#dcebfb,transparent)] p-4 py-10">
      <Link href="/"><Logo /></Link>
      <div className="w-full max-w-md rounded-3xl border border-black/5 bg-card p-6 shadow-float sm:p-9 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1+p]:mt-1">{children}</div>
    </main>
  );
}
