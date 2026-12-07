import Link from "next/link";
import type { ReactNode } from "react";

const base = "flex min-h-16 w-full items-center justify-center rounded-xl border-4 border-ink px-5 text-xl font-bold active:translate-y-0.5";

export function BigLink({ href, children, primary }: { href: string; children: ReactNode; primary?: boolean }) {
  return <Link href={href} className={`${base} ${primary ? "bg-safety" : "bg-white"}`}>{children}</Link>;
}
