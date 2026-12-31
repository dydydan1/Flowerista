import Link from "next/link";
import { logout } from "@/app/login/actions";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DashboardNav } from "./nav";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data: brand } = await supabase.from("brand_settings").select("brand_name").single();

  return (
    <>
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="max-w-full truncate text-lg font-semibold">
            {brand?.brand_name ?? "Flowerista"}
          </Link>
          <DashboardNav />
          <form action={logout} className="ml-auto flex min-w-0 items-center gap-3 text-sm">
            <span className="hidden max-w-48 truncate text-stone-600 sm:inline">
              {staff.display_name}
            </span>
            <button className="py-2 font-medium underline-offset-4 hover:underline">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8 print:p-0">{children}</main>
    </>
  );
}
