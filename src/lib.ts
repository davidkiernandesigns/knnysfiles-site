export const EASE = [0.22, 0.8, 0.24, 1] as const;
export const SMALL = '(max-width: 767px)';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const isSmall = () => typeof window !== 'undefined' && window.matchMedia(SMALL).matches;

/* lets a long folder name like "Wedding/Engagement Archive" wrap after the slash instead of overflowing its box */
export const breakable = (name: string) => name.replace(/\//g, '/​');

/* the crop picked in /admin (focus point and zoom) as css variables, read by .shot-art and .print-front in globals.css */
export const cropVars = (crop?: { x: number; y: number; zoom: number } | null) =>
  (crop ? { '--cx': `${crop.x}%`, '--cy': `${crop.y}%`, '--cz': crop.zoom } : undefined) as import('react').CSSProperties | undefined;

/* ---------- brand colors (set in /admin under colors) ---------- */
type ThemeColors = { background: string; text: string; highlight: string; accent: string };

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
/* WCAG contrast ratio between two #rrggbb colors */
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const hexToRgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/* like css color-mix(in srgb, a p%, b): p is the share of a, 0 to 1 */
const mix = (a: string, b: string, p: number) => { const x = hexToRgb(a); const y = hexToRgb(b); return rgbToHex(x.map((v, i) => v * p + y[i] * (1 - p))); };

/* Shades worked out from the four colors so text always reads (4.5:1 or better), whatever colors are picked.
   With the original palette they come out as before; with a darker text or a mid-tone button color they adjust. */
export function derivedColors(t: ThemeColors) {
  const panel = mix(t.background, t.text, 0.94); // --umber in globals.css: windows and panels
  // text on buttons: whichever of the dark, white or the site's own colors reads best on the button color
  const onAccent = [t.background, '#0e0e0d', '#ffffff', t.text].reduce((best, c) => (contrast(c, t.accent) > contrast(best, t.accent) ? c : best));
  // small grey text: as soft as the design wants (66% of the text color), but never under 4.5:1 on a panel
  let stone = mix(t.text, t.background, 0.66);
  for (let p = 0.66; p <= 1.001 && contrast(stone, panel) < 4.6; p += 0.02) stone = mix(t.text, t.background, Math.min(1, p));
  // the button color used as link text: lightened (or darkened, on a light page) just enough to read on a panel
  const toward = luminance(t.background) < 0.2 ? '#ffffff' : '#000000';
  let accentText = t.accent;
  for (let p = 0.05; p <= 1.001 && contrast(accentText, panel) < 4.6; p += 0.05) accentText = mix(toward, t.accent, Math.min(1, p));
  // selected items: a wash of the highlight color, kept dark (or light) enough for the text on it to read
  let sel = mix(t.highlight, panel, 0.45);
  for (let p = 0.45; p >= 0.1 && contrast(t.text, sel) < 4.6; p -= 0.05) sel = mix(t.highlight, panel, p);
  return { onAccent, stone, accentText, sel };
}

/* the four colors as the css variables every other shade is mixed from (globals.css :root), plus the readable shades above */
export const themeVars = (t: ThemeColors) => {
  const d = derivedColors(t);
  return {
    '--black': t.background, '--oat': t.text, '--mocha': t.highlight, '--accent': t.accent,
    '--stone': d.stone, '--on-accent': d.onAccent, '--accent-text': d.accentText, '--mocha-sel': d.sel,
  };
};
export const themeCss = (t: ThemeColors) =>
  `html:root{${Object.entries(themeVars(t)).map(([k, v]) => `${k}:${v}`).join(';')}}`;

/* the admin follows the brand colors, unless the text would be hard to read on the background:
   then it keeps the original colors, so the colors can always be fixed from the admin itself */
export const adminReadable = (t: ThemeColors) => contrast(t.text, t.background) >= 4.5;
