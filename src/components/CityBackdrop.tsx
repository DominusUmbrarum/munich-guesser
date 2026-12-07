// Stilisierte, langsam driftende Stadtkarte als Hintergrund. Rein prozedural gezeichnet (kein Kartenmaterial).

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const W = 2400;
const H = 1800;

function build() {
  const r = rng(1158);
  const streets: string[] = [];
  const main: string[] = [];
  const blocks: { x: number; y: number; w: number; h: number; park: boolean }[] = [];
  // leicht unregelmäßiges Straßenraster
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; x < W; x += 90 + r() * 110) xs.push(x);
  for (let y = 0; y < H; y += 80 + r() * 100) ys.push(y);
  xs.forEach((x, i) => {
    const wobble = (r() - 0.5) * 60;
    (i % 4 === 0 ? main : streets).push(`M${x} 0 Q${x + wobble} ${H / 2} ${x - wobble} ${H}`);
  });
  ys.forEach((y, i) => {
    const wobble = (r() - 0.5) * 60;
    (i % 4 === 2 ? main : streets).push(`M0 ${y} Q${W / 2} ${y + wobble} ${W} ${y - wobble}`);
  });
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (r() < 0.55) {
        blocks.push({ x: xs[i] + 12, y: ys[j] + 12, w: xs[i + 1] - xs[i] - 24, h: ys[j + 1] - ys[j] - 24, park: r() < 0.14 });
      }
    }
  }
  // Ringstraßen um die "Altstadt"
  const rings = [170, 420, 760].map((rad) => ({ cx: W * 0.5, cy: H * 0.5, rad }));
  // die Isar: geschwungen von Süd nach Nord
  const river = `M${W * 0.62} ${H} C${W * 0.5} ${H * 0.7}, ${W * 0.7} ${H * 0.45}, ${W * 0.56} ${H * 0.25} S${W * 0.66} 60, ${W * 0.6} 0`;
  return { streets, main, blocks, rings, river };
}

const MAP = build();

export function CityBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night">
      <svg className="mg-drift absolute left-[-300px] top-[-200px]" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {MAP.blocks.map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={10} fill={b.park ? "#12506B" : "#0C2757"} />
        ))}
        <path d={MAP.river} stroke="#1E6BFF" strokeWidth={46} fill="none" strokeLinecap="round" opacity={0.55} />
        <path d={MAP.river} stroke="#7CC4FF" strokeWidth={10} fill="none" strokeLinecap="round" opacity={0.35} />
        {MAP.streets.map((d, i) => (
          <path key={i} d={d} stroke="#1B3F86" strokeWidth={5} fill="none" />
        ))}
        {MAP.main.map((d, i) => (
          <path key={i} d={d} stroke="#2A58B5" strokeWidth={10} fill="none" />
        ))}
        {MAP.rings.map((c, i) => (
          <circle key={i} cx={c.cx} cy={c.cy} r={c.rad} stroke="#2A58B5" strokeWidth={i === 0 ? 8 : 12} fill="none" />
        ))}
        <circle cx={W * 0.5} cy={H * 0.5} r={16} fill="#FFC531" />
      </svg>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(7,26,61,0.25)_0%,rgba(7,26,61,0.92)_78%)]" />
    </div>
  );
}
