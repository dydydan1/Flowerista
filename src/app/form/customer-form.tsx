"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CardEditor } from "@/components/card-editor";
import { openForm, saveForm, submitForm, type OpenedForm } from "./actions";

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
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold">Thank you! Your card was sent.</h1>
        <p className="mt-2 text-stone-600">
          The flower shop will review it and print it for your order. To change something, message
          the shop.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Write your flower card</h1>
      <p className="mt-2 mb-6 break-words text-stone-600">Order {form.orderReference}</p>
      {form.note && (
        <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-4">
          <p className="font-medium">The shop asked for a change</p>
          <p className="mt-1 break-words whitespace-pre-wrap">{form.note}</p>
        </div>
      )}
      <CardEditor
        initial={{ ...form.values, order_reference: "", customer_contact: "" }}
        initialUpdatedAt={form.updatedAt}
        suggestions={form.suggestions}
        saveLabel="Save for later"
        consentLabel="I read this notice and agree."
        save={saveForm.bind(null, token, false)}
        check={saveForm.bind(null, token, true)}
        submit={async (values, updatedAt) => {
          const result = await submitForm(token, values, updatedAt);
          if (result.updatedAt) setSent(true);
          return result;
        }}
      />
    </>
  );
}
