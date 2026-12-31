export const TEMPLATES = {
  blush: "Blush",
  garden: "Garden",
  classic: "Classic",
  midnight: "Midnight",
} as const;

export const FONTS = {
  lora: "Elegant",
  nunito: "Friendly",
  dancing: "Handwritten",
  playfair: "Romantic",
} as const;

export type TemplateId = keyof typeof TEMPLATES;
export type FontId = keyof typeof FONTS;

export const DEFAULT_TEMPLATE: TemplateId = "blush";
export const DEFAULT_FONT: FontId = "lora";
