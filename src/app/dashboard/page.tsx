import type { Metadata } from "next";
import { logout } from "@/app/login/actions";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const staff = await requireStaff();
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="mt-2 text-stone-600">Signed in as {staff.display_name}</p>
      <form action={logout} className="mt-6">
        <button className="rounded-md border border-stone-300 px-4 py-2 font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">
          Sign out
        </button>
      </form>
    </main>
  );
}
