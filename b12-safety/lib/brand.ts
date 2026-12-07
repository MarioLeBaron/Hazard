/**
 * B12 brand constants (logo, colors, legal name) used by the app header and every PDF.
 *
 * Source: no formal B12 brand manual was found. Values come from the official
 * company letterhead ("Templates/Letter Head.docx"): its logo image, the logo's
 * exact colors, and the legal name + address printed in its footer.
 * See docs/b12-safety/BRAND.md. Change values here only; PDFs and UI read from this file.
 */
export const BRAND = {
  legalName: "B12 Drywall, Inc.",
  shortName: "B12 Drywall",
  address: {
    line1: "11467 Sunrise Gold Circle, Suite 8",
    city: "Rancho Cordova",
    state: "CA",
    zip: "95742",
  },
  /** Logo served from /public. Same file is embedded in PDFs. */
  logoPublicPath: "/brand/b12-logo.png",
  logoFile: "public/brand/b12-logo.png",
  colors: {
    /** Logo red, sampled from the letterhead logo (252, 0, 9). */
    red: "#FC0009",
    /** Logo black, sampled from the letterhead logo (35, 31, 32). */
    black: "#231F20",
    white: "#FFFFFF",
    /** Light gray rules/table lines on PDFs. */
    rule: "#BFBFBF",
  },
  /**
   * Letterhead uses Franklin Gothic Heavy (headers) + Arial (body).
   * PDFs use the built-in Helvetica family (Arial-equivalent metrics, no font file to license/ship).
   */
  fonts: { heading: "Helvetica-Bold", body: "Helvetica" },
} as const;

export function addressOneLine(): string {
  const a = BRAND.address;
  return `${a.line1}, ${a.city}, ${a.state} ${a.zip}`;
}

/** "#RRGGBB" → [r,g,b] in 0..1 (pdf-lib rgb()). */
export function hexToRgb01(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`bad hex color: ${hex}`);
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}
