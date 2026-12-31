/** A QR made while developing would be useless on a real sticker. */
export function LocalAddressWarning({ url }: { url: string }) {
  if (new URL(url).hostname !== "localhost") return null;
  return (
    <p className="text-sm text-amber-800">
      Do not use this one on an order. It opens only on this computer until the app is online.
    </p>
  );
}
