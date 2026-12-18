// 서버에서 그리는 간단한 선 그래프 (SVG). 값이 없는 날은 선을 끊는다.
type Series = { name: string; values: (number | null)[]; color: string; dashed?: boolean };

export default function LineChart({ labels, series, unit, height = 220, title, fixedMax }: {
  labels: string[]; series: Series[]; unit: string; height?: number; title: string; fixedMax?: number;
}) {
  const W = 720, H = height, L = 44, R = 12, T = 14, B = 28;
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (!all.length) return <p className="small muted">아직 그릴 기록이 없어요.</p>;
  const max = fixedMax ?? (Math.max(...all) * 1.15 || 1);
  const n = labels.length;
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 3, (2 * max) / 3, max].map((v) => Math.round(v));
  const path = (vals: (number | null)[]) => {
    let d = "", pen = false;
    vals.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `; pen = true;
    });
    return d;
  };
  const every = Math.ceil(n / 10);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={title}>
        {ticks.map((tv) => (
          <g key={tv}>
            <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} stroke="#e6ebf1" />
            <text x={L - 6} y={y(tv) + 4} textAnchor="end">{tv}</text>
          </g>
        ))}
        {labels.map((lb, i) => (i % every === 0 || i === n - 1) && <text key={i} x={x(i)} y={H - 8} textAnchor="middle">{lb}</text>)}
        {series.map((s) => (
          <g key={s.name}>
            <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2.2} strokeDasharray={s.dashed ? "5 4" : undefined} />
            {s.values.map((v, i) => v !== null && <circle key={i} cx={x(i)} cy={y(v)} r={3} fill={s.color}><title>{`${labels[i]}: ${v} ${unit}`}</title></circle>)}
          </g>
        ))}
      </svg>
      <figcaption className="small muted" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {series.map((s) => (
          <span key={s.name}><span style={{ display: "inline-block", width: 14, height: 3, background: s.color, verticalAlign: "middle", marginRight: 4 }} />{s.name}</span>
        ))}
        <span>단위: {unit}</span>
      </figcaption>
    </figure>
  );
}
