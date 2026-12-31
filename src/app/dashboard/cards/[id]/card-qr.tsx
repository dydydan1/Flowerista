import { QrCode } from "@/components/qr-code";
import { formatDateTime } from "@/lib/cards";

export function CardQr({
  url,
  scanCount,
  lastScannedAt,
}: {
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
        {new URL(url).hostname === "localhost" && (
          <p className="mt-3 text-sm text-amber-800">
            Do not print this one. It opens only on this computer until the app is online.
          </p>
        )}
      </div>
    </section>
  );
}
