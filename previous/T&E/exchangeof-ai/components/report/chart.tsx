/* A report chart on the web: the geometry from lib/report/charts.ts drawn as <svg>, colours
   by token. The PDF draws the same geometry with @react-pdf's <Svg>. Server component. */
import type { ChartGeometry, ChartTone } from '@/lib/report/charts'

const TONE: Record<ChartTone, string> = {
  accent: 'var(--primary)',
  mut: 'var(--muted-foreground)',
  line: 'var(--border)',
  critical: 'var(--destructive)',
  fg: 'var(--foreground)',
}

export function ReportChart({ g, emptyLabel }: { g: ChartGeometry; emptyLabel: string }) {
  if (g.empty) {
    return (
      <p data-chart-empty className="m-0 border border-dashed border-border px-3 py-4 text-[13px] text-muted-foreground">
        {g.title} — {emptyLabel}
      </p>
    )
  }
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${g.width} ${g.height}`} width="100%" role="img" aria-label={g.title} className="block font-mono text-[12px]">
        <title>{g.title}</title>
        {g.yTicks.map((t) => (
          <g key={`y${t.y}`}>
            <line x1={64} x2={g.width - 12} y1={t.y} y2={t.y} stroke="var(--border)" />
            <text x={58} y={t.y} textAnchor="end" dominantBaseline="middle" fill="var(--muted-foreground)">
              {t.label}
            </text>
          </g>
        ))}
        {g.xTicks.map((t) => (
          <text key={`x${t.x}`} x={t.x} y={g.height - 8} textAnchor="middle" fill="var(--muted-foreground)">
            {t.label}
          </text>
        ))}
        {g.rects.map((r, i) => (
          <rect key={`r${i}`} x={r.x} y={r.y} width={r.w} height={Math.max(0, r.h)} fill={TONE[r.tone]} fillOpacity={0.85} />
        ))}
        {g.paths.map((p) => (
          <path key={p.name} d={p.d} fill="none" stroke={TONE[p.tone]} strokeWidth={1.5} strokeDasharray={p.dashed ? '4 3' : undefined} vectorEffect="non-scaling-stroke">
            <title>{p.name}</title>
          </path>
        ))}
        {g.markers.map((m) => (
          <g key={m.label}>
            <line x1={m.x} x2={m.x} y1={8} y2={g.height - 26} stroke={TONE[m.tone]} strokeDasharray="2 2" />
            <text x={m.x + 4} y={16} fill={TONE[m.tone]}>
              {m.label}
            </text>
          </g>
        ))}
      </svg>
      {g.paths.length > 0 && (
        <figcaption className="mt-1 flex flex-wrap gap-4 font-mono text-[12px] text-muted-foreground">
          {g.paths.map((p) => (
            <span key={p.name} className="inline-flex items-center gap-1">
              <svg width="18" height="6" aria-hidden="true">
                <line x1="0" x2="18" y1="3" y2="3" stroke={TONE[p.tone]} strokeWidth={1.5} strokeDasharray={p.dashed ? '4 3' : undefined} />
              </svg>
              {p.name}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  )
}
