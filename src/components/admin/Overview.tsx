'use client';

/* The overview's live parts: the number strip that picks what the chart shows, the chart, and the tabbed breakdowns.
   Built from the dashboard-design-otabek patterns. Deviations, on purpose:
   - one entity hue (traffic) for every chart metric: inquiries are people too, and the brand accent stays for buttons.
   - lowercase labels: the admin follows the site's own voice. */

import Link from 'next/link';
import { useMemo, useState, type KeyboardEvent } from 'react';

export type Day = { day: string; visitors: number; views: number; inquiries: number };
type MetricKey = 'visitors' | 'views' | 'inquiries' | 'rate';
export type Kpi = { key: MetricKey; label: string; value: number; prev: number; tip: string; base: number };
export type Row = { name: string; n: number; extra?: string; href?: string };
export type Tab = { id: string; label: string; unit: string; rows: Row[]; empty: string };

const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (n: number) => (n > 0 && n < 0.1 ? '<0.1%' : `${n.toFixed(1)}%`);
const compact = (n: number) => (n >= 1000 ? `${Math.floor(n / 100) / 10}k`.replace('.0k', 'k') : String(n));
const dayLabel = (day: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
const show = (k: MetricKey, n: number) => (k === 'rate' ? pct(n) : fmt(n));

/* "▲ 13%" coloured by meaning; on a tiny base it says "was 3" in grey instead of a loud percentage */
function Delta({ k, value, prev, base }: { k: MetricKey; value: number; prev: number; base: number }) {
  if (base < 5) return <span className="kpi-delta flat">was {show(k, prev)}</span>;
  const change = k === 'rate' ? value - prev : ((value - prev) / prev) * 100;
  if (Math.abs(change) < (k === 'rate' ? 0.05 : 0.5)) return <span className="kpi-delta flat">±0{k === 'rate' ? ' pts' : '%'}</span>;
  const up = change > 0;
  const size = k === 'rate' ? `${Math.abs(change).toFixed(1)} pts` : Math.abs(change) > 999 ? '10×+' : `${Math.round(Math.abs(change))}%`;
  return (
    <span className={`kpi-delta ${up ? 'up' : 'down'}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span className="visually-hidden">{up ? 'up' : 'down'}</span> {size}
    </span>
  );
}

/* 4–5 round ticks from zero */
function ticks(max: number) {
  if (max <= 4) return [0, 1, 2, 3, 4].slice(0, Math.max(2, max + 1));
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}

export function TrafficPanel({ kpis, series, days }: { kpis: Kpi[]; series: Day[]; days: number }) {
  const [metric, setMetric] = useState<Exclude<MetricKey, 'rate'>>('visitors');
  const [active, setActive] = useState<number | null>(null);
  const values = series.map((d) => d[metric]);
  const scale = useMemo(() => ticks(Math.max(1, ...values)), [values]);
  const top = scale[scale.length - 1];
  const total = values.reduce((a, b) => a + b, 0);
  const busiest = values.indexOf(Math.max(...values));
  const label = kpis.find((k) => k.key === metric)?.label ?? metric;
  const every = Math.max(1, Math.ceil(series.length / 6));
  const last = series.length - 1;
  const shown = active ?? null;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const step = e.key === 'ArrowRight' ? 1 : -1;
      /* first press starts from the right end (today) going left, or the left end going right */
      setActive((i) => Math.min(last, Math.max(0, (i ?? (step > 0 ? -1 : last + 1)) + step)));
    } else if (e.key === 'Escape') setActive(null);
  };

  return (
    <section className="card traffic" aria-label="traffic">
      <div className="kpis" role="group" aria-label="pick what the chart shows">
        {kpis.map((k) => {
          const pickable = k.key !== 'rate';
          const body = (
            <>
              <span className="kpi-label" data-tip={k.tip} tabIndex={pickable ? undefined : 0}>{k.label}</span>
              <b className="kpi-value">{show(k.key, k.value)}</b>
              <span className="kpi-foot"><Delta k={k.key} value={k.value} prev={k.prev} base={k.base} /><span className="kpi-base">vs previous</span></span>
            </>
          );
          return pickable ? (
            <button key={k.key} type="button" className="kpi" aria-pressed={metric === k.key} onClick={() => setMetric(k.key as typeof metric)}>{body}</button>
          ) : (
            <div key={k.key} className="kpi kpi--static">{body}</div>
          );
        })}
      </div>

      <div className="chart-head">
        <h2 className="chart-title">{label} per day</h2>
        <span className="chart-sum">{fmt(total)} total{values[busiest] > 0 ? ` · busiest ${dayLabel(series[busiest].day)}` : ''}</span>
      </div>

      <div
        className="chart"
        tabIndex={0}
        role="group"
        aria-label={`${label} per day, last ${days} days. use the arrow keys to read each day.`}
        onKeyDown={onKey}
        onMouseLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
      >
        <div className="chart-plot">
          {scale.map((t) => (
            <span key={t} className="chart-grid" style={{ bottom: `${(t / top) * 100}%` }}><i>{compact(t)}</i></span>
          ))}
          <div className="chart-bars" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
            {series.map((d, i) => {
              const v = d[metric];
              return (
                <div key={d.day} className={`chart-col${i === shown ? ' is-active' : ''}${i === last ? ' is-partial' : ''}`} onMouseEnter={() => setActive(i)}>
                  <i className={v ? 'chart-bar' : 'chart-bar zero'} style={{ height: v ? `${Math.max(2, (v / top) * 100)}%` : undefined }} />
                </div>
              );
            })}
          </div>
          {shown !== null && (
            <div className="tip chart-tip" style={{ left: `clamp(72px, ${((shown + 0.5) / series.length) * 100}%, calc(100% - 72px))` }} role="status">
              <b>{show(metric, series[shown][metric])} {metric === 'views' ? 'views' : metric}</b>
              <span>{dayLabel(series[shown].day, { weekday: 'short', month: 'short', day: 'numeric' })}{shown === last ? ' · today so far' : ''}</span>
              {metric !== 'inquiries' && series[shown].inquiries > 0 && <span>{series[shown].inquiries} {series[shown].inquiries === 1 ? 'inquiry' : 'inquiries'}</span>}
            </div>
          )}
        </div>
        <div className="chart-axis" aria-hidden="true">
          {series.map((d, i) => (
            <span key={d.day} className={i === last ? 'today' : undefined}>{i === last ? 'today' : (last - i) % every === 0 ? dayLabel(d.day) : ''}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Breakdown({ title, tabs }: { title: string; tabs: Tab[] }) {
  const [tab, setTab] = useState(tabs[0].id);
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const total = current.rows.reduce((a, r) => a + r.n, 0);
  const rows = current.rows.slice(0, 8);
  return (
    <section className="card breakdown" aria-label={title}>
      <div className="bd-head">
        <h2 className="panel-title">{title}</h2>
        <div className="bd-tabs" role="tablist" aria-label={title}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === current.id} title={t.label} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>
      <div role="tabpanel" aria-label={current.label}>
        {rows.length ? (
          <>
            <div className="bd-row bd-row--head"><span>{current.label}</span><span>{current.unit}</span><span className="bd-share">share</span></div>
            <ul className="bd-list">
              {rows.map((r) => {
                const share = total ? (r.n / total) * 100 : 0;
                const inner = (
                  <>
                    <span className="bd-name">{r.name}{r.extra ? <small>{r.extra}</small> : null}</span>
                    <b>{fmt(r.n)}</b>
                    <span className="bd-share">{Math.round(share)}%</span>
                    <i className="bd-bar" aria-hidden="true"><i style={{ width: `${share}%` }} /></i>
                  </>
                );
                return <li key={r.name + (r.extra ?? '')}>{r.href ? <Link className="bd-row" href={r.href}>{inner}</Link> : <div className="bd-row">{inner}</div>}</li>;
              })}
            </ul>
            {current.rows.length > rows.length && <p className="bd-more">+{current.rows.length - rows.length} more</p>}
          </>
        ) : (
          <p className="bd-empty">{current.empty}</p>
        )}
      </div>
    </section>
  );
}
