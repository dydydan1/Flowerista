"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Cards" },
  { href: "/dashboard/settings", label: "Settings" },
];

export function DashboardNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard" className="flex gap-4 text-sm">
      {links.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="py-2 font-medium text-stone-600 underline-offset-8 hover:text-stone-900 aria-[current=page]:text-rose-700 aria-[current=page]:underline"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
