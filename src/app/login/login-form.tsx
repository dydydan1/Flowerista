"use client";

import { useActionState } from "react";
import { field, primaryButton } from "@/components/ui";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);

  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          defaultValue={state?.email}
          className={field}
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          className={field}
        />
      </label>
      <p role="alert" className="text-sm text-red-700 empty:hidden">
        {state?.error}
      </p>
      <button
        disabled={pending}
        className={`w-full ${primaryButton}`}
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
