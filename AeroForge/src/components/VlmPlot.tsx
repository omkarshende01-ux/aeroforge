export function VlmPlot({ title, points, xLabel, yLabel, connect = true }: { title: string; points: [number, number][]; xLabel: string; yLabel: string; connect?: boolean }) {
  const valid = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (!valid.length) return <div>{title}: no data</div>;
  const xs = valid.map((p) => p[0]); const ys = valid.map((p) => p[1]);
  const xmin = Math.min(...xs); const xmax = Math.max(...xs); const ymin = Math.min(...ys); const ymax = Math.max(...ys);
  const coordinate = ([x, y]: [number, number]) => `${30 + 250 * (x - xmin) / (xmax - xmin || 1)},${110 - 90 * (y - ymin) / (ymax - ymin || 1)}`;
  return <figure className="vlm-plot"><figcaption>{title}</figcaption><svg viewBox="0 0 300 140" role="img" aria-label={title}><path d="M30 15 V110 H285" fill="none" stroke="#788c9b" />{connect && <polyline points={valid.map(coordinate).join(' ')} fill="none" stroke="#64d6e6" strokeWidth="2" />}{valid.map((p, i) => <circle key={i} cx={coordinate(p).split(',')[0]} cy={coordinate(p).split(',')[1]} r="2" fill="#ffe08a" />)}<text x="30" y="130">{xLabel}: {xmin.toPrecision(3)} … {xmax.toPrecision(3)}</text><text x="30" y="10">{yLabel}: {ymin.toPrecision(3)} … {ymax.toPrecision(3)}</text></svg></figure>;
}
