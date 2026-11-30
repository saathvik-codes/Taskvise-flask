"use client";
const PALETTE = ["#ea580c", "#0f766e", "#2563eb", "#a16207", "#7c3aed", "#be123c", "#64748b"];
export type Slice = { label: string; value: number };

// Donut with a centre total and a legend that carries the numbers, so colour is never the only cue
export function Donut({ data, centre }: { data: Slice[]; centre?: string }) {
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="text-sm text-muted">Nothing to chart yet.</p>;
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 140 140" className="size-36 shrink-0 -rotate-90" role="img" aria-label={items.map((d) => `${d.label} ${d.value}`).join(", ")}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="#efece4" strokeWidth="18" />
        {items.map((d, i) => {
          const len = (d.value / total) * c;
          const el = <circle key={d.label} cx="70" cy="70" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="18" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />;
          offset += len;
          return el;
        })}
        <text x="70" y="70" transform="rotate(90 70 70)" textAnchor="middle" dominantBaseline="central" className="fill-ink text-[22px] font-bold">{centre ?? total}</text>
      </svg>
      <ul className="grid gap-1.5 text-sm">
        {items.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <i className="size-2.5 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="capitalize">{d.label}</span>
            <b className="ml-auto pl-4">{d.value} <span className="font-normal text-muted">({Math.round((d.value / total) * 100)}%)</span></b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Grouped vertical bars: one group per label, one bar per series
export function Bars({ labels, series, unit = "" }: { labels: string[]; series: { name: string; values: number[] }[]; unit?: string }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  if (!labels.length || series.every((s) => s.values.every((v) => !v))) return <p className="text-sm text-muted">Nothing to chart yet.</p>;
  return (
    <div>
      <div className="flex h-44 items-end gap-3 border-b border-line" role="img" aria-label={series.map((s) => `${s.name}: ${s.values.join(", ")}`).join("; ")}>
        {labels.map((l, i) => (
          <div key={l} className="flex h-full flex-1 items-end justify-center gap-1">
            {series.map((s, k) => (
              <div key={s.name} className="flex h-full w-full max-w-7 flex-col justify-end" title={`${l} · ${s.name}: ${s.values[i]}${unit}`}>
                <span className="mb-0.5 text-center text-[11px] font-semibold text-slate">{s.values[i]}</span>
                <span className="rounded-t" style={{ height: `${Math.max(2, (s.values[i] / max) * 82)}%`, background: PALETTE[k % PALETTE.length] }} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3">{labels.map((l) => <span key={l} className="flex-1 truncate text-center text-xs text-muted" title={l}>{l}</span>)}</div>
      {series.length > 1 && <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">{series.map((s, k) => <span key={s.name}><i className="mr-1 inline-block size-2 rounded-sm" style={{ background: PALETTE[k % PALETTE.length] }} />{s.name}</span>)}</div>}
    </div>
  );
}

// Horizontal ranked bars with values, for leaderboards and comparisons
export function HBars({ data, unit = "", max }: { data: Slice[]; unit?: string; max?: number }) {
  if (!data.length) return <p className="text-sm text-muted">Nothing to chart yet.</p>;
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="grid gap-2.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(5rem,9rem)_1fr_3rem] items-center gap-3 text-sm">
          <span className="truncate" title={d.label}>{d.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-[#efece4]"><span className="block h-full rounded-full bg-orange" style={{ width: `${Math.min(100, (d.value / top) * 100)}%` }} /></span>
          <b className="text-right">{d.value}{unit}</b>
        </li>
      ))}
    </ul>
  );
}
