import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { check } from '../lib/fouten'
import { cn, fmt, relTijd } from '../lib/utils'
import { Keuze, Laden } from '../components/ui'
import { sb, type Cijfers, type School } from './client'

export const useScholen = () => useQuery({ queryKey: ['platform', 'scholen'], queryFn: async () => check(await sb.rpc('platform_scholen')) as School[] })

function Tegel({ label, waarde, sub }: { label: string; waarde: number | string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-[28px] leading-none font-semibold tracking-tight num">{waarde}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </div>
  )
}

/** Staafjes: per dag hoeveel accounts toen voor het laatst aanmeldden */
function Staven({ data }: { data: Cijfers['aanmeldingen_per_dag'] }) {
  const [actief, setActief] = useState<number | null>(null)
  // Op ware grootte tekenen: zo blijven de letters even groot op gsm en computer
  const ref = useRef<HTMLElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = W < 480 ? 180 : 210, L = 28, R = 8, T = 12, B = 30
  const elke = W < 420 ? 3 : 2
  const max = Math.max(1, ...data.map((d) => d.aantal))
  const stap = Math.max(1, Math.ceil(max / 4))
  const top = Math.ceil(max / stap) * stap
  const y = (n: number) => T + (H - T - B) * (1 - n / top)
  const bw = (W - L - R) / data.length
  const breed = Math.min(22, bw * 0.55)
  const d = actief != null ? data[actief] : null
  return (
    <figure ref={ref} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Staafdiagram: laatste aanmelding per dag, de voorbije 14 dagen" onMouseLeave={() => setActief(null)}>
        {Array.from({ length: top / stap + 1 }, (_, i) => i * stap).map((n) => (
          <g key={n}>
            <line x1={L} x2={W - R} y1={y(n)} y2={y(n)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 6} y={y(n) + 4} textAnchor="end" fontSize="11" fill="var(--muted)" className="num">{n}</text>
          </g>
        ))}
        {data.map((x, i) => {
          const cx = L + bw * i + bw / 2
          const h = y(0) - y(x.aantal)
          const vandaag = i === data.length - 1
          return (
            <g key={x.dag} onMouseEnter={() => setActief(i)} onFocus={() => setActief(i)} onBlur={() => setActief(null)} tabIndex={0} aria-label={`${fmt(x.dag, 'EEEE d MMMM')}: ${x.aantal}`}>
              <rect x={L + bw * i} y={T} width={bw} height={H - T - B} fill="transparent" />
              {h > 0 && <path d={`M${cx - breed / 2},${y(0)} V${y(x.aantal) + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, breed / 2)},-${Math.min(4, h)} H${cx + breed / 2 - Math.min(4, breed / 2)} q${Math.min(4, breed / 2)},0 ${Math.min(4, breed / 2)},${Math.min(4, h)} V${y(0)} Z`}
                fill="var(--bord)" opacity={actief == null || actief === i ? 1 : 0.45} />}
              {((data.length - 1 - i) % elke === 0 && (vandaag || data.length - 1 - i >= elke)) && (
                <text x={cx} y={H - 10} textAnchor="middle" fontSize="11" fill={vandaag ? 'var(--ink)' : 'var(--muted)'} fontWeight={vandaag ? 600 : 400}>{vandaag ? 'vandaag' : fmt(x.dag, 'd/M')}</text>
              )}
            </g>
          )
        })}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} />
      </svg>
      {d && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: `clamp(0px, calc(${((L + bw * actief! + bw / 2) / W) * 100}% - 60px), calc(100% - 120px))` }}>
          <p className="font-medium first-letter:uppercase">{fmt(d.dag, 'EEEE d MMM')}</p>
          <p className="text-muted"><b className="text-ink num">{d.aantal}</b> {d.aantal === 1 ? 'account' : 'accounts'}</p>
        </div>
      )}
      <figcaption className="mt-1 text-xs text-muted">Elk account telt één keer: op de dag dat het voor het laatst aanmeldde.</figcaption>
    </figure>
  )
}

export function Gebruik() {
  const [school, setSchool] = useState('')
  const scholen = useScholen()
  const cijfers = useQuery({ queryKey: ['platform', 'cijfers', school], queryFn: async () => check(await sb.rpc('platform_cijfers', { p_school: school || null })) as Cijfers })
  const c = cijfers.data
  const pct = (n: number) => (c?.accounts ? `${Math.round((n / c.accounts) * 100)}% van alle accounts` : undefined)

  return (
    <div className="space-y-5">
      {(scholen.data?.length ?? 0) > 1 && (
        <Keuze value={school} onChange={(e) => setSchool(e.target.value)} className="!h-10 !w-auto" aria-label="School">
          <option value="">Alle scholen</option>
          {scholen.data!.map((s) => <option key={s.id} value={s.id}>{s.naam}</option>)}
        </Keuze>
      )}
      {!c ? <Laden regels={4} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tegel label="Accounts" waarde={c.accounts} sub={`${c.nooit_aangemeld} nog nooit aangemeld`} />
            <Tegel label="Actief vandaag" waarde={c.actief_vandaag} sub={pct(c.actief_vandaag)} />
            <Tegel label="Actief deze week" waarde={c.actief_7d} sub={pct(c.actief_7d)} />
            <Tegel label="Actief deze maand" waarde={c.actief_30d} sub={pct(c.actief_30d)} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <section className="rounded-2xl border border-line bg-surface p-4 md:p-5" aria-labelledby="per-dag">
              <h2 id="per-dag" className="mb-3 font-semibold">Laatste aanmelding per dag</h2>
              <Staven data={c.aanmeldingen_per_dag} />
            </section>
            <section className="rounded-2xl border border-line bg-surface p-4 md:p-5" aria-labelledby="week">
              <h2 id="week" className="mb-3 font-semibold">De voorbije 7 dagen</h2>
              <dl className="divide-y divide-line">
                {([['Taken en toetsen gemaakt', c.items_7d], ['Berichten verstuurd', c.berichten_7d], ['Punten ingevuld', c.scores_7d], ['Afwezigheden ingevoerd', c.afwezigheden_7d], ['Met pushmeldingen', c.push]] as const).map(([l, n]) => (
                  <div key={l} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-muted">{l}</dt><dd className="font-semibold num">{n}</dd></div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}

      <section aria-labelledby="per-school">
        <h2 id="per-school" className="mb-3 font-semibold">Per school</h2>
        {scholen.isLoading ? <Laden regels={3} /> : (
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            <li aria-hidden className="hidden grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))_16px] gap-4 border-b border-line bg-surface-2/60 px-4 py-2 text-[11px] font-semibold tracking-wide text-muted uppercase md:grid">
              <span>School</span><span>Leerlingen</span><span>Leerkrachten</span><span>Ouders</span><span>Actief (7 d.)</span><span>Laatst</span><span />
            </li>
            {(scholen.data ?? []).map((s) => (
              <li key={s.id} className="border-b border-line last:border-0">
                <Link to={`/scholen/${s.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2/60 md:grid md:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))_16px] md:gap-4">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-medium"><span className="truncate">{s.naam}</span>{!s.actief && <span className="shrink-0 rounded-md bg-rood-soft px-1.5 text-[11px] font-semibold text-rood">Gepauzeerd</span>}</span>
                    <span className="block text-xs text-muted md:hidden">{s.leerlingen} leerlingen · {s.leerkrachten} leerkrachten · {s.actief_7d} actief deze week</span>
                  </span>
                  <span className="hidden num md:block">{s.leerlingen}</span>
                  <span className="hidden num md:block">{s.leerkrachten}</span>
                  <span className="hidden num md:block">{s.ouders}</span>
                  <span className={cn('hidden num md:block')}>{s.actief_7d}</span>
                  <span className="hidden truncate text-sm text-muted md:block">{s.laatst ? relTijd(s.laatst) : 'nog niemand'}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
