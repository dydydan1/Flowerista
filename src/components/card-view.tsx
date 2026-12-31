import { OCCASION_LABELS, type Occasion } from "@/lib/cards";
import {
  DEFAULT_FONT,
  DEFAULT_TEMPLATE,
  FONTS,
  TEMPLATES,
  type TemplateId,
} from "@/lib/card-design";
import { FONT_CLASSES } from "@/lib/card-fonts";

const PETALS = [0, 72, 144, 216, 288];

function Blossom({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={`absolute ${className}`}>
      <g fill="currentColor">
        {PETALS.map((angle) => (
          <ellipse key={angle} cx="50" cy="26" rx="15" ry="22" transform={`rotate(${angle} 50 50)`} />
        ))}
      </g>
      <circle cx="50" cy="50" r="8" className="fill-(--card-bg)" />
    </svg>
  );
}

function Sprig({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 120 60" aria-hidden className={`absolute ${className}`}>
      <path d="M4 52 C40 50 80 38 116 8" fill="none" stroke="currentColor" strokeWidth="2" />
      <g fill="currentColor">
        <path d="M28 49 C26 34 36 26 48 24 C48 38 40 46 28 49Z" />
        <path d="M56 41 C54 26 64 18 76 16 C76 30 68 38 56 41Z" />
        <path d="M44 46 C54 56 68 54 78 46 C66 40 54 40 44 46Z" />
        <path d="M74 32 C84 42 98 38 106 28 C94 24 82 26 74 32Z" />
      </g>
    </svg>
  );
}

const DESIGNS: Record<
  TemplateId,
  { colors: string; layout: string; accent: string; decoration: React.ReactNode }
> = {
  blush: {
    colors: "[--card-bg:#fbe9ea] text-[#5b2333]",
    layout: "text-center",
    accent: "text-[#a13a52]",
    decoration: (
      <>
        <Blossom className="-top-8 -right-8 size-36 text-[#eeb6bf]" />
        <Blossom className="-bottom-10 -left-10 size-40 text-[#f3c9cf]" />
        <Blossom className="bottom-6 left-24 size-10 text-[#eeb6bf]" />
      </>
    ),
  },
  garden: {
    colors: "[--card-bg:#f1f5e8] text-[#26372a]",
    layout: "text-left",
    accent: "text-[#48693f]",
    decoration: (
      <>
        <Sprig className="top-5 right-4 w-32 text-[#9db98a]" />
        <Sprig className="bottom-5 left-4 w-24 rotate-180 text-[#c0d3b0]" />
      </>
    ),
  },
  classic: {
    colors: "[--card-bg:#fffdf6] text-[#33291b]",
    layout: "text-center",
    accent: "text-[#7d5f28]",
    decoration: (
      <>
        <div className="absolute inset-3 border border-[#b9995b]" />
        <div className="absolute inset-4.5 border border-[#e0cfa6]" />
      </>
    ),
  },
  midnight: {
    colors: "[--card-bg:#1d2342] text-[#f7f0e3]",
    layout: "text-center",
    accent: "text-[#ecc27c]",
    decoration: (
      <>
        <Blossom className="top-6 left-6 size-12 text-[#4b4f7d]" />
        <Blossom className="-top-6 right-10 size-24 text-[#343a66]" />
        <Blossom className="-right-8 -bottom-8 size-36 text-[#4b4f7d]" />
        <Blossom className="bottom-8 left-10 size-8 text-[#ecc27c]/60" />
      </>
    ),
  },
};

const pick = <T extends string>(options: Record<T, unknown>, id: string, fallback: T): T =>
  Object.hasOwn(options, id) ? (id as T) : fallback;

/** Colors and decoration of a whole card at one quarter size, for the design picker. */
export function TemplateSwatch({ id }: { id: TemplateId }) {
  const design = DESIGNS[id];
  return (
    <span
      aria-hidden
      className={`relative block h-20 overflow-hidden rounded bg-(--card-bg) ${design.colors}`}
    >
      <span className="absolute top-0 left-0 block size-[400%] origin-top-left scale-25">
        {design.decoration}
      </span>
    </span>
  );
}

export type CardViewProps = {
  recipient_name: string;
  sender_name: string;
  message: string;
  occasion: string;
  occasion_date: string;
  template_id: string;
  font_id: string;
};

/** The one renderer for the preview, staff review and the recipient's page. */
export function CardView(card: CardViewProps) {
  const design = DESIGNS[pick(TEMPLATES, card.template_id, DEFAULT_TEMPLATE)];
  const font = FONT_CLASSES[pick(FONTS, card.font_id, DEFAULT_FONT)];
  // "Other" says nothing to the recipient, so it is not printed on the card.
  const occasion = card.occasion !== "other" && OCCASION_LABELS[card.occasion as Occasion];
  // The date has no time zone, so it is read and shown in UTC to keep the same day everywhere.
  const date =
    card.occasion_date &&
    new Intl.DateTimeFormat("en-PH", { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(card.occasion_date),
    );

  return (
    <article
      className={`relative isolate flex min-h-112 flex-col justify-center overflow-hidden rounded-xl bg-(--card-bg) px-9 py-20 shadow-md ${design.colors} ${design.layout}`}
    >
      <div className="absolute inset-0 -z-10">{design.decoration}</div>
      {(occasion || date) && (
        <p className={`mb-6 text-sm font-medium ${design.accent}`}>
          {[occasion, date].filter(Boolean).join(", ")}
        </p>
      )}
      <div className={`wrap-anywhere ${font}`}>
        <p className="font-semibold">Dear {card.recipient_name || "…"},</p>
        <p className="mt-4 whitespace-pre-wrap">{card.message || "Your message will appear here."}</p>
        {card.sender_name && <p className="mt-6">From {card.sender_name}</p>}
      </div>
    </article>
  );
}
