import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown } from 'lucide-react'
import { lkNaam, onderwerpSleutel, useLesonderwerpen, useMij, useWijzigingen } from '../lib/data'
import { lessenOpDag, type Les } from '../lib/rooster'
import type { Leerkracht } from '../lib/types'
import { cn, DAGEN_KORT, fmt, ISO_WEEKDAG, plusDagen, vandaag } from '../lib/utils'
import { Kaart, Laden, Segment } from './ui'

type Periode = 'week' | 'vorige' | 'maand'

/** Overzicht voor de directie: welke leerkrachten hebben bij hun lessen nog geen lesonderwerp ingevuld? */
export function OnderwerpOverzicht() {
  const { basis } = useMij()
  const [periode, setPeriode] = useState<Periode>('week')
  const [open, setOpen] = useState<string | null>(null)
  const nu = vandaag()
  const maandag = plusDagen(nu, 1 - ISO_WEEKDAG(nu))
  const [van, tot] = periode === 'week' ? [maandag, plusDagen(maandag, 4)] : periode === 'vorige' ? [plusDagen(maandag, -7), plusDagen(maandag, -3)] : [plusDagen(maandag, -21), plusDagen(maandag, 4)]
  const wijz = useWijzigingen(van, tot)
  const ow = useLesonderwerpen(van, tot)

  const { rijen, totaal, ingevuld } = useMemo(() => {
    const per = new Map<string, { k: Leerkracht; totaal: number; missend: { d: string; l: Les }[] }>()
    let totaal = 0, ingevuld = 0
    if (!wijz.data || !ow.data) return { rijen: [], totaal, ingevuld }
    const alle = basis.lesgroepen.map((l) => l.id)
    for (let d = van; d <= tot && d <= nu; d = plusDagen(d, 1)) {
      if (ISO_WEEKDAG(d) > 5) continue
      for (const l of lessenOpDag(d, alle, basis, wijz.data)) {
        if (l.status === 'vervalt') continue
        const heeft = ow.data.has(onderwerpSleutel(l.lesgroep_id, d, l.lesuur))
        totaal++
        if (heeft) ingevuld++
        for (const k of l.leerkrachten) {
          const r = per.get(k.id) ?? { k, totaal: 0, missend: [] }
          r.totaal++
          if (!heeft) r.missend.push({ d, l })
          per.set(k.id, r)
        }
      }
    }
    const rijen = [...per.values()].sort((a, b) => b.missend.length - a.missend.length || lkNaam(a.k).localeCompare(lkNaam(b.k)))
    return { rijen, totaal, ingevuld }
  }, [wijz.data, ow.data, basis, van, tot, nu])

  const klaar = rijen.filter((r) => !r.missend.length)
  const nietKlaar = rijen.filter((r) => r.missend.length)
  const pct = totaal ? Math.round((ingevuld / totaal) * 100) : 100

  return (
    <Kaart titel="Lesonderwerpen" className="max-w-3xl">
      <Segment<Periode> scroll label="Periode" waarde={periode} kies={(p) => { setPeriode(p); setOpen(null) }}
        opties={[{ w: 'week', label: 'Deze week' }, { w: 'vorige', label: 'Vorige week' }, { w: 'maand', label: 'Laatste 4 weken' }]} />
      <p className="mt-2 text-sm text-muted">Lessen tot en met vandaag. Lessen die wegvallen tellen niet mee.</p>
      {!wijz.data || !ow.data ? <div className="mt-4"><Laden regels={4} /></div> : !totaal ? <p className="mt-4 text-sm text-muted">Nog geen lessen in deze periode.</p> : (
        <>
          <div className="mt-4 rounded-xl bg-surface-2/70 p-3">
            <p className="text-sm"><b className="font-semibold num">{ingevuld}</b> van <span className="num">{totaal}</span> lessen hebben een onderwerp <span className="text-muted num">({pct}%)</span></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full bg-bord" style={{ width: `${pct}%` }} /></div>
          </div>
          {nietKlaar.length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {nietKlaar.map(({ k, totaal: n, missend }) => (
                <li key={k.id}>
                  <button type="button" aria-expanded={open === k.id} onClick={() => setOpen(open === k.id ? null : k.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{lkNaam(k)}{!k.profiel_id && <span className="text-xs font-normal text-muted"> · geen account</span>}</span>
                      <span className="block text-sm text-muted"><b className="font-semibold text-rood num">{missend.length}</b> van <span className="num">{n}</span> {n === 1 ? 'les' : 'lessen'} zonder onderwerp</span>
                    </span>
                    <span className="hidden h-2 w-24 shrink-0 overflow-hidden rounded-full bg-rood-soft sm:block" aria-hidden><span className="block h-full rounded-full bg-bord" style={{ width: `${Math.round(((n - missend.length) / n) * 100)}%` }} /></span>
                    <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open === k.id && 'rotate-180')} aria-hidden />
                  </button>
                  {open === k.id && (
                    <ul className="mb-3 space-y-1 rounded-xl bg-surface-2/60 p-2 text-sm">
                      {missend.map(({ d, l }) => {
                        const lg = basis.lesgroep.get(l.lesgroep_id)
                        return (
                          <li key={`${d}${l.sleutel}`} className="flex gap-2 px-1.5 py-1">
                            <span className="w-24 shrink-0 text-muted num">{DAGEN_KORT[ISO_WEEKDAG(d) % 7]} {fmt(d, 'd MMM')}</span>
                            <span className="w-10 shrink-0 text-muted num">{l.lesuur}e</span>
                            <span className="min-w-0 flex-1 truncate">{basis.vakVan(l.lesgroep_id)?.naam} · {basis.klas.get(lg?.klas_id ?? '')?.naam}</span>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          {klaar.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium"><CheckCircle2 className="size-4 text-bord" aria-hidden />Alles ingevuld</p>
              <p className="text-sm text-muted">{klaar.map((r) => lkNaam(r.k)).join(', ')}</p>
            </div>
          )}
        </>
      )}
    </Kaart>
  )
}
