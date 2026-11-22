export function CorridorMap({ progress = 0.55 }: { progress?: number }) {
  const pts = { pc: [80, 60], va: [230, 170], cc: [560, 140] } as const;
  const tx = pts.cc[0] + (pts.va[0] - pts.cc[0]) * progress;
  const ty = pts.cc[1] + (pts.va[1] - pts.cc[1]) * progress;
  return (
    <svg viewBox="0 0 640 240" className="w-full">
      <path d={`M${pts.pc} Q150 150 ${pts.va} T${pts.cc}`} fill="none" stroke="var(--border)" strokeWidth="10" strokeLinecap="round" />
      <path d={`M${pts.va} T${pts.cc}`} fill="none" stroke="var(--primary)" strokeWidth="3" strokeDasharray="6 8" />
      {([["Puerto Cabello", pts.pc], ["Valencia", pts.va], ["Caracas", pts.cc]] as const).map(([n, [x, y]]) => (
        <g key={n}><circle cx={x} cy={y} r="9" fill="var(--foreground)" /><text x={x} y={y + 30} textAnchor="middle" fill="var(--muted-foreground)" fontSize="13">{n}</text></g>
      ))}
      <circle cx={tx} cy={ty} r="14" fill="var(--primary)" opacity="0.3" /><circle cx={tx} cy={ty} r="7" fill="var(--primary)" />
    </svg>
  );
}
