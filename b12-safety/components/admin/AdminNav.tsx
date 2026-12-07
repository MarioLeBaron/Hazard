"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export function AdminNav({ items, logoutLabel }: { items: { href: string; label: string; badge?: boolean }[]; logoutLabel: string }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b-4 border-ink bg-neutral-100 px-2" aria-label="Admin">
      {items.map((i) => {
        const on = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} data-testid={`nav-${i.href.split("/").pop()}`}
            className={`relative whitespace-nowrap px-3 py-3 text-base font-bold ${on ? "border-b-4 border-ink bg-white" : "text-neutral-700"}`}>
            {i.label}
            {i.badge && <span className="absolute right-0.5 top-1.5 h-3 w-3 rounded-full bg-bad" aria-hidden />}
          </Link>
        );
      })}
      <button type="button" className="ml-auto whitespace-nowrap px-3 py-3 text-base font-bold text-neutral-700 underline"
        onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }).catch(() => {}); router.replace("/login"); }}>
        {logoutLabel}
      </button>
    </nav>
  );
}
