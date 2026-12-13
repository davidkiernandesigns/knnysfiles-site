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

/* the four colors as the css variables every other shade is mixed from (globals.css :root) */
export const themeVars = (t: ThemeColors) => ({ '--black': t.background, '--oat': t.text, '--mocha': t.highlight, '--accent': t.accent });
export const themeCss = (t: ThemeColors) =>
  `html:root{${Object.entries(themeVars(t)).map(([k, v]) => `${k}:${v}`).join(';')}}`;

/* the admin follows the brand colors, unless the text would be hard to read on the background:
   then it keeps the original colors, so the colors can always be fixed from the admin itself */
export const adminReadable = (t: ThemeColors) => contrast(t.text, t.background) >= 4.5;
