import type { Metadata } from "next";
import { CustomerForm } from "../form/customer-form";

export const metadata: Metadata = { title: "Change your flower card" };

export default function EditPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <CustomerForm edit />
    </main>
  );
}
