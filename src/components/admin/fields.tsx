'use client';

import { useEffect, useId, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Theme } from '@/content/site';

/* small previews, so the editor never loads full-size photos */
export const thumb = (src: string, w = 320) =>
  src.startsWith('/media/') ? `${src}?w=${w}` : src.startsWith('https://images.unsplash.com/') ? `${src}?w=${Math.round(w * 0.75)}&q=60&auto=format&fit=max` : src;

export function Field({ label, hint, value, onChange, wide, area, placeholder, inputMode }: {
  label: string; hint?: ReactNode; value: string; onChange: (v: string) => void; wide?: boolean; area?: boolean; placeholder?: string;
  inputMode?: 'url' | 'email' | 'text';
}) {
  const id = useId();
  return (
    <div className={`lab${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {area
        ? <textarea id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} value={value} placeholder={placeholder} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />}
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}

export function Picture({ src, label, onFile, busy, off }: { src: string; label: string; onFile: (file: File) => void; busy: boolean; off?: boolean }) {
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file);
  };
  return (
    <div className="picture">
      {src ? <img src={thumb(src)} alt="" /> : <span className="ph tone-taupe" />}
      <label className={`btn ghost small${busy || off ? ' is-off' : ''}`}>
        {busy ? 'uploading…' : label}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy || off} hidden />
      </label>
    </div>
  );
}

/* ---------- colors ---------- */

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

export const colorFields: { key: keyof Theme; label: string; hint: string }[] = [
  { key: 'background', label: 'background', hint: 'the page and windows' },
  { key: 'text', label: 'text', hint: 'words, the wordmark, photo borders' },
  { key: 'highlight', label: 'highlight', hint: 'folders, selected items, the instagram icon' },
  { key: 'accent', label: 'buttons', hint: 'buttons, links, hover labels' },
];

/* how readable each color is against the background (buttons: the background color is their text) */
export function readability(theme: Theme, key: keyof Theme): { ratio: number; ok: boolean; need: number } | null {
  if (key === 'background') return null;
  const need = key === 'text' ? 4.5 : key === 'accent' ? 4.5 : 3;
  const ratio = contrast(theme[key], theme.background);
  return { ratio, ok: ratio >= need, need };
}

export function ColorField({ label, hint, value, onChange, check }: {
  label: string; hint: string; value: string; onChange: (v: string) => void; check: ReturnType<typeof readability>;
}) {
  const [text, setText] = useState(value);
  const id = useId();
  useEffect(() => setText(value), [value]);
  return (
    <div className="color-field">
      <input type="color" aria-label={`${label} color`} value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="lab">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            const full = v.startsWith('#') ? v : `#${v}`;
            if (/^#[0-9a-f]{6}$/i.test(full)) onChange(full.toLowerCase());
          }}
          onBlur={() => setText(value)}
        />
        <small className="hint">{hint}</small>
        {check && (
          <small className={`contrast ${check.ok ? 'ok' : 'warn'}`}>
            {check.ok ? `easy to read on the background (${check.ratio.toFixed(1)}:1)` : `hard to read on the background (${check.ratio.toFixed(1)}:1, aim for ${check.need}:1)`}
          </small>
        )}
      </div>
    </div>
  );
}

/* a tiny copy of the home page in the chosen colors, so a change can be judged before it goes live */
export function ColorPreview({ theme, name }: { theme: Theme; name: string }) {
  return (
    <div className="color-preview" style={{ background: theme.background, color: theme.text }} aria-hidden="true">
      <div className="cp-bar" style={{ background: `color-mix(in srgb, ${theme.background} 94%, ${theme.text})` }}>
        <i style={{ background: theme.accent }} /><i style={{ background: theme.highlight }} /><i style={{ background: theme.text, opacity: 0.35 }} />
      </div>
      <b>{name}</b>
      <div className="cp-row">
        <span className="cp-folder" style={{ background: theme.highlight }} />
        <span className="cp-label">folder</span>
        <span className="cp-btn" style={{ background: theme.accent, color: theme.background }}>book a shoot</span>
      </div>
    </div>
  );
}
