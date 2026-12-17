// Server-rendered trend chart: this period (solid) vs previous period (dashed), one metric per chart (never two y-axes).
// Hover: each day has a full-height hit area with a native tooltip and a crosshair, so no client JS is needed.
const W = 600, H = 180, PAD = 6;

export default function TrendChart({ title, labels, now, prev, fmt }) {
  const max = Math.max(1, ...now, ...prev);
  const x = (i) => (labels.length < 2 ? W / 2 : (i / (labels.length - 1)) * W);
  const y = (v) => H - PAD - (v / max) * (H - PAD * 2);
  const line = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const step = labels.length > 1 ? W / (labels.length - 1) : W;
  return (
    <figure className="chart">
      <figcaption><b>{title}</b><span className="legend"><i className="s1" />This period <i className="s2" />Previous period</span></figcaption>
      <div className="plot">
        <span className="ymax">{fmt(max)}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${title}: this period vs previous period, daily`}>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} className="grid" x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} />)}
          <path className="s2" d={line(prev)} />
          <path className="s1" d={line(now)} />
          {labels.map((d, i) => (
            <g key={d} className="hit">
              <rect x={x(i) - step / 2} y="0" width={step} height={H}><title>{`${d}: ${fmt(now[i])} (previous period: ${prev[i] == null ? '—' : fmt(prev[i])})`}</title></rect>
              <line x1={x(i)} x2={x(i)} y1="0" y2={H} />
            </g>
          ))}
        </svg>
        <span className="xlab"><span>{labels[0]}</span><span>{labels.at(-1)}</span></span>
      </div>
    </figure>
  );
}
