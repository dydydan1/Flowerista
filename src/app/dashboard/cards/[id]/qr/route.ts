import QRCode from "qrcode";
import { getStaff } from "@/lib/auth";
import { getPrintableCard } from "@/lib/printable-card";

/** Downloads the QR as a PNG at least 1200 pixels wide, enough for 600 dpi at 2 inches. */
export async function GET(_request: Request, { params }: RouteContext<"/dashboard/cards/[id]/qr">) {
  if (!(await getStaff())) return new Response("Sign in first", { status: 401 });
  const card = await getPrintableCard((await params).id);
  if (!card) return new Response("Not found", { status: 404 });

  // Whole pixels per square keep every edge sharp.
  const png = await QRCode.toBuffer(card.url, { errorCorrectionLevel: "M", margin: 4, scale: 30 });
  const name = card.orderReference.replace(/[^A-Za-z0-9_-]+/g, "-");
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="qr-${name}.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
