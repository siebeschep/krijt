import { useEffect, useRef, useState } from 'react'
import { aantal, fmt, pctKleur, pctStatus } from '../lib/utils'

export interface Punt { id: string; datum: string; titel: string; pct: number; score: string; soort: 'DW' | 'PW' | 'FO' }

/** Breedte van een element volgen (voor een grafiek die meeschaalt zonder te vervormen). */
function useBreedte<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [b, setB] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setB(el.clientWidth)
    const ro = new ResizeObserver(() => setB(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, b] as const
}

/**
 * Verloop van de resultaten in één vak: elke evaluatie is een punt (● dagelijks werk, ◆ proefwerk),
 * met de grens van 50% en het totaal van de periode als referentielijnen. Hover of tik voor details.
 */
export function Verloop({ punten, totaal, label }: { punten: Punt[]; totaal: number | null; label: string }) {
  const [ref, breedte] = useBreedte<HTMLDivElement>()
  const [actief, setActief] = useState<number | null>(null)
  const h = 168, boven = 12, onder = 26, links = 34, rechts = 12
  const w = Math.max(breedte, 240)
  const y = (p: number) => boven + (1 - Math.max(0, Math.min(100, p)) / 100) * (h - boven - onder)
  const stap = punten.length > 1 ? (w - links - rechts - 16) / (punten.length - 1) : 0
  const x = (i: number) => (punten.length > 1 ? links + 8 + i * stap : links + (w - links - rechts) / 2)
  const soorten = new Set(punten.map((p) => p.soort))
  const beide = soorten.size > 1
  const a = actief != null ? punten[actief] : null

  if (!punten.length) return null
  return (
    <figure className="mb-1">
      <figcaption className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="font-medium text-ink">{label}</span>
        {totaal != null && <span className="inline-flex items-center gap-1.5"><svg width="14" height="10" aria-hidden><line x1="0" x2="14" y1="5" y2="5" stroke="var(--ink)" strokeOpacity=".45" strokeWidth="1.5" /></svg>Totaal {Math.round(totaal)}%</span>}
        {beide && <>
          {soorten.has('DW') && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="4" fill="var(--muted)" /></svg>Dagelijks werk</span>}
          {soorten.has('PW') && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><rect x="1.5" y="1.5" width="7" height="7" transform="rotate(45 5 5)" fill="var(--muted)" /></svg>Proefwerk</span>}
          {soorten.has('FO') && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="3.5" fill="none" stroke="var(--muted)" strokeWidth="2" /></svg>Formatief (telt niet mee)</span>}
        </>}
      </figcaption>
      <div ref={ref} className="relative" onMouseLeave={() => setActief(null)}>
        {breedte > 0 && (
          <svg width={w} height={h} role="img" aria-label={`${label}: ${aantal(punten.length, 'evaluatie', 'evaluaties')}`} className="block overflow-visible">
            {[0, 50, 100].map((g) => (
              <g key={g}>
                <line x1={links} x2={w - rechts} y1={y(g)} y2={y(g)} stroke="var(--line)" strokeWidth="1" strokeDasharray={g === 50 ? '4 4' : undefined} />
                <text x={links - 6} y={y(g) + 3.5} textAnchor="end" className="fill-muted text-[10px] num">{g}%</text>
              </g>
            ))}
            {totaal != null && <line x1={links} x2={w - rechts} y1={y(totaal)} y2={y(totaal)} stroke="var(--ink)" strokeOpacity=".35" strokeWidth="1" />}
            {punten.length > 1 && <polyline points={punten.map((p, i) => `${x(i)},${y(p.pct)}`).join(' ')} fill="none" stroke="var(--muted)" strokeOpacity=".6" strokeWidth="2" strokeLinejoin="round" />}
            {punten.map((p, i) => {
              const cx = x(i), cy = y(p.pct), k = pctKleur(p.pct), groot = actief === i
              return (
                <g key={p.id}>
                  {p.soort === 'FO'
                    ? <circle cx={cx} cy={cy} r={groot ? 6 : 4.5} fill="var(--surface)" stroke={k} strokeWidth="2.5" />
                    : p.soort === 'PW'
                    ? <rect x={cx - (groot ? 6.5 : 5)} y={cy - (groot ? 6.5 : 5)} width={groot ? 13 : 10} height={groot ? 13 : 10} transform={`rotate(45 ${cx} ${cy})`} fill={k} stroke="var(--surface)" strokeWidth="2" />
                    : <circle cx={cx} cy={cy} r={groot ? 6.5 : 5} fill={k} stroke="var(--surface)" strokeWidth="2" />}
                  {/* groter raakvlak dan het punt zelf */}
                  <rect x={cx - Math.max(stap / 2, 14)} y={boven} width={Math.max(stap, 28)} height={h - boven - onder} fill="transparent"
                    onMouseEnter={() => setActief(i)} onClick={() => setActief(actief === i ? null : i)} />
                </g>
              )
            })}
            {punten.length > 0 && <text x={x(0)} y={h - 8} textAnchor={punten.length > 1 ? 'start' : 'middle'} className="fill-muted text-[10px]">{fmt(punten[0].datum, 'd MMM')}</text>}
            {punten.length > 1 && <text x={x(punten.length - 1)} y={h - 8} textAnchor="end" className="fill-muted text-[10px]">{fmt(punten[punten.length - 1].datum, 'd MMM')}</text>}
          </svg>
        )}
        {a && actief != null && (
          <div role="status" className="pointer-events-none absolute z-10 w-max max-w-56 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: Math.min(Math.max(x(actief) - 80, 0), w - 200), top: Math.max(y(a.pct) - 62, 0) }}>
            <p className="truncate font-semibold">{a.titel}</p>
            <p className="text-muted">{fmt(a.datum, 'd MMM yyyy')} · {a.soort === 'PW' ? 'Proefwerk' : a.soort === 'FO' ? 'Formatief, telt niet mee' : 'Dagelijks werk'}</p>
            <p className="font-medium num">{a.score} · {Math.round(a.pct)}% · {pctStatus(a.pct).toLowerCase()}</p>
          </div>
        )}
      </div>
    </figure>
  )
}
