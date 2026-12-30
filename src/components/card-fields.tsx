import type { ContentValues, FieldErrors } from "@/lib/card-content";
import { OCCASION_LABELS } from "@/lib/cards";
import { field } from "@/components/ui";

export function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
      {errors[0]}
    </p>
  ) : null;
}

export const errorProps = (id: string, errors?: string[]) =>
  errors?.length ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

const label = "block text-sm font-medium";

/** Shared by the staff form and the customer form. */
export function CardFields({
  values,
  errors = {},
  consentLabel,
}: {
  values: ContentValues;
  errors?: FieldErrors;
  consentLabel: string;
}) {
  return (
    <>
      <div>
        <label htmlFor="recipient_name" className={label}>
          Recipient name
        </label>
        <input
          id="recipient_name"
          name="recipient_name"
          autoComplete="off"
          maxLength={80}
          defaultValue={values.recipient_name}
          className={field}
          {...errorProps("recipient_name", errors.recipient_name)}
        />
        <FieldError id="recipient_name" errors={errors.recipient_name} />
      </div>
      <div>
        <label htmlFor="sender_name" className={label}>
          Sender name (optional)
        </label>
        <input
          id="sender_name"
          name="sender_name"
          autoComplete="off"
          maxLength={80}
          defaultValue={values.sender_name}
          className={field}
          {...errorProps("sender_name", errors.sender_name)}
        />
        <FieldError id="sender_name" errors={errors.sender_name} />
      </div>
      <div>
        <label htmlFor="message" className={label}>
          Message (up to 500 characters)
        </label>
        <textarea
          id="message"
          name="message"
          rows={6}
          defaultValue={values.message}
          className={field}
          {...errorProps("message", errors.message)}
        />
        <FieldError id="message" errors={errors.message} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="occasion" className={label}>
            Occasion
          </label>
          {/* The key keeps the choice when React resets the form after a save. */}
          <select
            key={values.occasion}
            id="occasion"
            name="occasion"
            defaultValue={values.occasion}
            className={field}
            {...errorProps("occasion", errors.occasion)}
          >
            <option value="">Choose one</option>
            {Object.entries(OCCASION_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <FieldError id="occasion" errors={errors.occasion} />
        </div>
        <div>
          <label htmlFor="occasion_date" className={label}>
            Occasion date (optional)
          </label>
          <input
            id="occasion_date"
            name="occasion_date"
            type="date"
            defaultValue={values.occasion_date}
            className={field}
            {...errorProps("occasion_date", errors.occasion_date)}
          />
          <FieldError id="occasion_date" errors={errors.occasion_date} />
        </div>
      </div>
      <div className="rounded-md border border-stone-200 bg-white p-4 text-sm">
        <p className="font-medium">Privacy notice</p>
        <p className="mt-1 text-stone-600">
          We save these names and this message only to make the flower card. Shop staff can read
          them, and so can anyone who scans the card’s QR code or has its link. Unfinished drafts
          are deleted after 30 days. An approved card stays online until the shop removes it, and
          you can ask the shop to remove it at any time.
        </p>
        <label className="mt-3 flex items-start gap-2">
          <input
            key={String(values.consent)}
            id="consent"
            name="consent"
            type="checkbox"
            defaultChecked={values.consent}
            className="mt-0.5 size-5 shrink-0 accent-rose-700"
            {...errorProps("consent", errors.consent)}
          />
          {consentLabel}
        </label>
        <FieldError id="consent" errors={errors.consent} />
      </div>
    </>
  );
}
