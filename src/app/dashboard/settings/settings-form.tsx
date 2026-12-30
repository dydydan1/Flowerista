"use client";

import { useActionState } from "react";
import { field, primaryButton } from "@/components/ui";
import { saveSettings, type BrandValues } from "./actions";

const inputs = [
  { name: "brand_name", label: "Brand name", type: "text", maxLength: 80, required: true },
  { name: "cta_label", label: "Button text on cards", type: "text", maxLength: 40, required: true },
  {
    name: "cta_url",
    label: "Facebook or Instagram page link",
    type: "url",
    maxLength: 300,
    required: false,
  },
] as const;

export function SettingsForm({ initial }: { initial: BrandValues }) {
  const [state, action, pending] = useActionState(saveSettings, { values: initial });

  return (
    <form action={action} className="mt-6 max-w-lg space-y-5">
      {inputs.map(({ name, label, ...input }) => {
        const error = state.errors?.[name]?.[0];
        return (
          <div key={name}>
            <label htmlFor={name} className="block text-sm font-medium">
              {label}
            </label>
            <input
              id={name}
              name={name}
              {...input}
              defaultValue={state.values[name]}
              placeholder={name === "cta_url" ? "https://www.facebook.com/yourpage" : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${name}-error` : undefined}
              className={field}
            />
            {error && (
              <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        );
      })}
      <button disabled={pending} className={primaryButton}>
        {pending ? "Saving…" : "Save settings"}
      </button>
      <p role="status" className={`text-sm ${state.saved ? "text-emerald-800" : "text-red-700"}`}>
        {!pending && state.message}
      </p>
    </form>
  );
}
