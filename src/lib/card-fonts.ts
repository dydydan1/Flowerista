import { Dancing_Script, Lora, Nunito, Playfair_Display } from "next/font/google";
import type { FontId } from "@/lib/card-design";

// preload is off so a card downloads only the font it uses.
const lora = Lora({ subsets: ["latin"], preload: false });
const nunito = Nunito({ subsets: ["latin"], preload: false });
const dancing = Dancing_Script({ subsets: ["latin"], preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], preload: false });

/** Script letters are small for their size, so that font is set larger. */
export const FONT_CLASSES: Record<FontId, string> = {
  lora: `${lora.className} text-lg leading-8`,
  nunito: `${nunito.className} text-lg leading-8`,
  dancing: `${dancing.className} text-2xl leading-9`,
  playfair: `${playfair.className} text-lg leading-8`,
};

/** For the printed sticker, which sets its own size. */
export const SCRIPT_FONT = dancing.className;
