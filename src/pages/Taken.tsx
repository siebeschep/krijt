import { useMemo, useState } from 'react'
import { CheckCircle2, ListChecks } from 'lucide-react'
import { useItems, useMij, useStatus } from '../lib/data'
import type { AgendaItem, ItemType } from '../lib/types'
import { dagenTot, plusDagen, vandaag } from '../lib/utils'
import { ItemDetail, ItemRij } from '../components/Items'
import { Kaart, Laden, Leeg, PaginaKop, PctBalk, Segment } from '../components/ui'

type Filter = 'alles' | ItemType
export function Taken() {
  const { lesgroepIds, doel, rol } = useMij()
  const items = useItems(plusDagen(vandaag(), -30), plusDagen(vandaag(), 90), lesgroepIds)
  const status = useStatus(doel?.id)
  const [filter, setFilter] = useState<Filter>('alles')
  const [toonKlaar, setToonKlaar] = useState(false)
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const klaar = status.data ?? new Set<string>()

  const groepen = useMemo(() => {
    const lijst = (items.data ?? []).filter((i) => i.type !== 'info' && (filter === 'alles' || i.type === filter))
    const g: Record<string, AgendaItem[]> = { Achterstallig: [], Vandaag: [], Morgen: [], 'Deze week': [], Later: [], Afgewerkt: [] }
    for (const i of lijst) {
      const n = dagenTot(i.datum)
      if (klaar.has(i.id)) { if (n >= -7) g.Afgewerkt.push(i); continue }
      if (n < 0) { if (i.type === 'taak') g.Achterstallig.push(i); continue }
      if (n === 0) g.Vandaag.push(i)
      else if (n === 1) g.Morgen.push(i)
      else if (n <= 7) g['Deze week'].push(i)
      else g.Later.push(i)
    }
    return g
  }, [items.data, filter, klaar])

  const week = (items.data ?? []).filter((i) => i.type !== 'info' && dagenTot(i.datum) >= 0 && dagenTot(i.datum) <= 7)
  const weekKlaar = week.filter((i) => klaar.has(i.id)).length
  const toetsen = week.filter((i) => i.type === 'toets').length

  return (
    <>
      <PaginaKop titel={rol === 'ouder' ? `Taken van ${doel?.voornaam ?? ''}` : 'Taken'}
        sub={rol === 'ouder' ? 'Alleen je kind kan taken afvinken.' : 'Vink af wat klaar is. Je planner rekent mee.'} />

      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-3.5 sm:col-span-2 sm:p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <p className="text-sm text-muted">Komende 7 dagen</p>
            {week.length > 0 && <p className="text-sm font-medium num">{weekKlaar} van {week.length} af</p>}
          </div>
          {week.length ? <div className="mt-3"><PctBalk pct={(weekKlaar / week.length) * 100} kleur="var(--bord)" /></div> : <p className="mt-2 text-sm font-medium">Geen taken of toetsen</p>}
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <p className="text-sm text-muted">Toetsen<span className="hidden sm:inline"> deze week</span></p>
          <p className="mt-1 text-[28px] leading-none font-semibold num sm:text-[32px]" style={{ color: toetsen ? 'var(--rood)' : undefined }}>{toetsen}</p>
        </div>
      </div>

      <div className="mb-4">
        <Segment<Filter> scroll label="Toon" waarde={filter} kies={setFilter}
          opties={[{ w: 'alles', label: 'Alles' }, { w: 'toets', label: 'Toetsen' }, { w: 'taak', label: 'Taken' }, { w: 'meebrengen', label: 'Meebrengen' }]} />
      </div>

      {items.isLoading ? <Laden regels={5} /> : (
        <div className="space-y-4">
          {Object.entries(groepen).filter(([k, v]) => v.length && k !== 'Afgewerkt').map(([k, v]) => (
            <Kaart key={k} titel={<span className={k === 'Achterstallig' ? 'text-rood' : ''}>{k} <span className="font-normal text-muted num">{v.length}</span></span>}>
              {v.map((i) => <ItemRij key={i.id} item={i} klaar={false} toonDatum={k === 'Deze week' || k === 'Later' || k === 'Achterstallig'} open={setOpen} />)}
            </Kaart>
          ))}
          {Object.entries(groepen).every(([k, v]) => k === 'Afgewerkt' || !v.length) && (
            <Kaart><Leeg icoon={<CheckCircle2 className="size-5" />} titel="Niets meer te doen" tekst="Alle taken en toetsen in deze lijst zijn afgewerkt." /></Kaart>
          )}
          {groepen.Afgewerkt.length > 0 && (
            <div>
              <button onClick={() => setToonKlaar((x) => !x)} className="inline-flex min-h-10 items-center gap-2 px-1 text-sm font-medium text-muted hover:text-ink">
                <ListChecks className="size-4" />{toonKlaar ? 'Verberg' : 'Toon'} afgewerkt ({groepen.Afgewerkt.length})
              </button>
              {toonKlaar && (
                <Kaart className="mt-2">
                  {groepen.Afgewerkt.map((i) => <ItemRij key={i.id} item={i} klaar toonDatum open={setOpen} />)}
                </Kaart>
              )}
            </div>
          )}
        </div>
      )}
      <ItemDetail item={open} klaar={open ? klaar.has(open.id) : false} sluit={() => setOpen(null)} />
    </>
  )
}
