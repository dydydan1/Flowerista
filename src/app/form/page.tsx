import type { Metadata } from "next";
import { CustomerForm } from "./customer-form";

export const metadata: Metadata = { title: "Write your flower card" };

export default function FormPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <CustomerForm />
    </main>
  );
}
