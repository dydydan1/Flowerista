"use client";

import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { CardFields } from "@/components/card-fields";
import { primaryButton } from "@/components/ui";
import { openForm, saveForm, type OpenedForm } from "./actions";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Reads the private token from the part of the link after #. */
export function CustomerForm() {
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  return token === null ? <p>Loading…</p> : <FormForToken key={token} token={token} />;
}

function FormForToken({ token }: { token: string }) {
  const [form, setForm] = useState<OpenedForm>();

  useEffect(() => {
    let current = true;
    openForm(token).then(
      (result) => current && setForm(result),
      () => current && setForm({ status: "failed" }),
    );
    return () => {
      current = false;
    };
  }, [token]);

  if (!form) return <p>Loading…</p>;
  if (form.status === "open") return <Editor token={token} form={form} />;
  return (
    <div role="alert">
      <h1 className="text-2xl font-semibold">
        {form.status === "closed" ? "This link is not working" : "The form could not load"}
      </h1>
      <p className="mt-2 text-stone-600">
        {form.status === "closed"
          ? "It may have been replaced or already used. Please ask the flower shop for a new link."
          : "Check your connection, then reload the page."}
      </p>
    </div>
  );
}

function Editor({
  token,
  form,
}: {
  token: string;
  form: Extract<OpenedForm, { status: "open" }>;
}) {
  const [state, action, pending] = useActionState(saveForm.bind(null, token), {
    values: form.values,
    updatedAt: form.updatedAt,
  });

  return (
    <>
      <h1 className="text-2xl font-semibold">Write your flower card</h1>
      <p className="mt-2 break-words text-stone-600">Order {form.orderReference}</p>
      <form action={action} className="mt-6 space-y-5">
        <CardFields
          values={state.values}
          errors={state.errors}
          consentLabel="I read this notice and agree."
        />
        <button disabled={pending} className={`w-full ${primaryButton}`}>
          {pending ? "Saving…" : "Save"}
        </button>
        <p role="status" className={`text-sm ${state.saved ? "text-emerald-800" : "text-red-700"}`}>
          {!pending && (state.errors ? "Please fix the fields marked above." : state.message)}
        </p>
      </form>
    </>
  );
}
