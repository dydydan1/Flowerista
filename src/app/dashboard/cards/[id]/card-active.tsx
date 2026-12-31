"use client";

import { secondaryButton } from "@/components/ui";
import { setCardActive } from "../actions";
import { useAction } from "./use-action";

export function CardActive({ cardId, active }: { cardId: string; active: boolean }) {
  const { run, pending, error } = useAction();
  return (
    <section className="my-8 max-w-xl rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">{active ? "Deactivate card" : "This card is deactivated"}</h2>
      <p className="mt-1 mb-3 text-sm text-stone-600">
        {active
          ? "The QR code will show “Card unavailable” and the edit link will stop working. You can turn the card on again."
          : "Its QR code shows “Card unavailable”. Turning it on brings back the same card, QR code and status."}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!active || window.confirm("Deactivate this card? Its QR code will stop showing it."))
            run(() => setCardActive(cardId, !active));
        }}
        className={secondaryButton}
      >
        {active ? "Deactivate" : "Reactivate"}
      </button>
      <div className="mt-2">{error}</div>
    </section>
  );
}
