import QRCode from "qrcode";
import { Petals } from "@/components/blossom";

const QUIET_ZONE = 4;
const EYE = 7;
// The flower hides 7 x 7 squares, under 4% of the code. Level M can repair about 15%.
const FLOWER = 7;

/** Drawn as vector shapes, so it stays sharp at any print size. */
export function QrCode({ value, className }: { value: string; className?: string }) {
  const { size, data } = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
  const flowerStart = (size - FLOWER) / 2;
  const inFlower = (n: number) => n >= flowerStart && n < flowerStart + FLOWER;
  const far = size - EYE;
  const inEye = (x: number, y: number) =>
    (x < EYE && y < EYE) || (x >= far && y < EYE) || (x < EYE && y >= far);
  const squares = Array.from(data, (dark, i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    return dark && !inEye(x, y) && !(inFlower(x) && inFlower(y)) ? `M${x} ${y}h1v1h-1z` : "";
  }).join("");
  const box = size + QUIET_ZONE * 2;
  return (
    <svg
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${box} ${box}`}
      role="img"
      aria-label="QR code"
      className={className}
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={box} height={box} rx="3" fill="#fff" />
      <path d={squares} fill="#4a1023" shapeRendering="crispEdges" />
      {[
        [0, 0],
        [far, 0],
        [0, far],
      ].map(([x, y]) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
          <rect x="0.5" y="0.5" width="6" height="6" rx="1.6" fill="none" stroke="#9f1239" />
          <rect x="2" y="2" width="3" height="3" rx="0.9" fill="#9f1239" />
        </g>
      ))}
      <g transform={`translate(${flowerStart} ${flowerStart}) scale(${FLOWER / 100})`} fill="#e11d48">
        <Petals />
        <circle cx="50" cy="50" r="8" fill="#fff" />
      </g>
    </svg>
  );
}
