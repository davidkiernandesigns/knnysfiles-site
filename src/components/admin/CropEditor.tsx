'use client';

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { defaultCrop, type Crop } from '@/content/site';
import { thumb } from './fields';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number) => Math.round(n * 10) / 10;

const look = (c: Crop) => ({ objectPosition: `${c.x}% ${c.y}%`, transform: `scale(${c.zoom})`, transformOrigin: `${c.x}% ${c.y}%` }) as CSSProperties;

/* Frames a folder's cover: drag the photo to move it, zoom with the slider. The same focus point and zoom are used
   for the home page photo (4:3 on desktop, 3:2 on phones) and the print in the work section's folder, all previewed here. */
export function CropEditor({ src, crop, onChange }: { src: string; crop?: Crop; onChange: (c: Crop | undefined) => void }) {
  const c = crop ?? defaultCrop;
  const frame = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; crop: Crop; id: number } | null>(null);

  const set = (next: Crop) => {
    const tidy = { x: round(clamp(next.x, 0, 100)), y: round(clamp(next.y, 0, 100)), zoom: Math.round(clamp(next.zoom, 1, 3) * 100) / 100 };
    onChange(tidy.x === 50 && tidy.y === 50 && tidy.zoom === 1 ? undefined : tidy);
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, crop: c, id: e.pointerId };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    const box = frame.current?.getBoundingClientRect();
    if (!s || !box || e.pointerId !== s.id) return;
    // dragging the photo right shows more of its left side, so the focus point moves the other way
    const k = 100 / s.crop.zoom;
    set({ ...s.crop, x: s.crop.x - ((e.clientX - s.x) / box.width) * k, y: s.crop.y - ((e.clientY - s.y) / box.height) * k });
  };
  const up = () => { start.current = null; };

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, Partial<Crop>> = {
      ArrowLeft: { x: c.x + step }, ArrowRight: { x: c.x - step }, ArrowUp: { y: c.y + step }, ArrowDown: { y: c.y - step },
      '+': { zoom: c.zoom + 0.1 }, '=': { zoom: c.zoom + 0.1 }, '-': { zoom: c.zoom - 0.1 },
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    set({ ...c, ...moves[e.key] });
  };

  return (
    <div className="crop">
      <div className="crop-frames">
        <div
          ref={frame}
          className="crop-frame"
          role="application"
          tabIndex={0}
          aria-label={`thumbnail crop for the home page and the folder. focus ${Math.round(c.x)}% across, ${Math.round(c.y)}% down, zoom ${c.zoom.toFixed(1)}. drag or use the arrow keys to move, plus and minus to zoom.`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          <img src={thumb(src, 640)} alt="" draggable={false} style={look(c)} />
          <span className="crop-tag">desktop</span>
        </div>
        <div className="crop-minis" aria-hidden="true">
          <div className="crop-frame crop-frame--phone">
            <img src={thumb(src, 480)} alt="" draggable={false} style={look(c)} />
            <span className="crop-tag">phone</span>
          </div>
          <div className="crop-folder">
            <span className="crop-folder-print"><img src={thumb(src, 480)} alt="" draggable={false} style={look(c)} /></span>
            <span className="crop-folder-front" />
            <span className="crop-tag">folder</span>
          </div>
        </div>
      </div>
      <div className="crop-controls">
        <label className="crop-zoom">
          zoom
          <input type="range" min={1} max={3} step={0.05} value={c.zoom} onChange={(e) => set({ ...c, zoom: Number(e.target.value) })} />
          <output>{c.zoom.toFixed(1)}×</output>
        </label>
        <button type="button" className="btn ghost small" disabled={!crop} onClick={() => onChange(undefined)}>reset</button>
      </div>
      <small className="hint">drag the photo to choose what shows on the home page and in the work folder.</small>
    </div>
  );
}
