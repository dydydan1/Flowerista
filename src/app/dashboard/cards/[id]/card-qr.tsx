import Link from "next/link";
import { LocalAddressWarning } from "@/components/local-address-warning";
import { QrCode } from "@/components/qr-code";
import { primaryButton, secondaryButton } from "@/components/ui";
import { formatDateTime } from "@/lib/cards";

export function CardQr({
  cardId,
  url,
  scanCount,
  lastScannedAt,
}: {
  cardId: string;
  url: string;
  scanCount: number;
  lastScannedAt: string | null;
}) {
  return (
    <section className="mb-8 flex max-w-xl flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4 sm:flex-row">
      <QrCode value={url} className="size-44 shrink-0" />
      <div className="min-w-0">
        <h2 className="font-semibold">Card QR code</h2>
        <p className="mt-1 text-sm text-stone-600">
          It stays the same when the card is edited or printed again.
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener"
          className="mt-2 inline-block text-sm font-medium text-rose-700 underline underline-offset-4"
        >
          Open the recipient’s page
        </a>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <div>
            <dt className="text-stone-600">Scans</dt>
            <dd className="font-medium">{scanCount}</dd>
          </div>
          <div>
            <dt className="text-stone-600">Last scan</dt>
            <dd className="font-medium">
              {lastScannedAt ? formatDateTime(lastScannedAt) : "Not scanned yet"}
            </dd>
          </div>
        </dl>
        <div className="my-4 flex flex-wrap gap-3">
          <Link href={`/dashboard/cards/${cardId}/print`} className={primaryButton}>
            Print or reprint
          </Link>
          <a href={`/dashboard/cards/${cardId}/qr`} download className={secondaryButton}>
            Download QR
          </a>
        </div>
        <LocalAddressWarning url={url} />
      </div>
    </section>
  );
}
