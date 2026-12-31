"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CardEditor } from "@/components/card-editor";
import {
  checkEdit,
  openEdit,
  openForm,
  saveForm,
  submitEdit,
  submitForm,
  type OpenedForm,
} from "./actions";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Reads the private token from the part of the link after #. edit changes an approved card. */
export function CustomerForm({ edit = false }: { edit?: boolean }) {
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  return token === null ? (
    <p>Loading…</p>
  ) : (
    <FormForToken key={token} token={token} edit={edit} />
  );
}

function FormForToken({ token, edit }: { token: string; edit: boolean }) {
  const [form, setForm] = useState<OpenedForm>();

  useEffect(() => {
    let current = true;
    (edit ? openEdit : openForm)(token).then(
      (result) => current && setForm(result),
      () => current && setForm({ status: "failed" }),
    );
    return () => {
      current = false;
    };
  }, [token, edit]);

  if (!form) return <p>Loading…</p>;
  if (form.status === "open") return <Editor token={token} edit={edit} form={form} />;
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
  edit,
  form,
}: {
  token: string;
  edit: boolean;
  form: Extract<OpenedForm, { status: "open" }>;
}) {
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold">{edit ? "Thank you! Your changes were sent." : "Thank you! Your card was sent."}</h1>
        <p className="mt-2 text-stone-600">
          {edit
            ? "The approved card stays online until the flower shop approves your changes. The QR code stays the same."
            : "The flower shop will review it and print it for your order. To change something, message the shop."}
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">
        {edit ? "Change your flower card" : "Write your flower card"}
      </h1>
      <p className="mt-2 mb-6 break-words text-stone-600">Order {form.orderReference}</p>
      {edit && (
        <p className="mb-6 max-w-xl text-stone-600">
          {form.waiting
            ? "Your last changes are still waiting for review. You can change them again here."
            : "The approved card stays online until the shop approves your changes."}
        </p>
      )}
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
        save={edit ? undefined : saveForm.bind(null, token, false)}
        check={edit ? checkEdit : saveForm.bind(null, token, true)}
        submit={async (values, updatedAt) => {
          const result = await (edit ? submitEdit : submitForm)(token, values, updatedAt);
          if (result.updatedAt) setSent(true);
          return result;
        }}
      />
    </>
  );
}
