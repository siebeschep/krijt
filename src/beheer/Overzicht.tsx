import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarPlus, CalendarRange, CheckCircle2, ClipboardList, FileText, Megaphone, PartyPopper, ShieldCheck, Sun, UserPlus, UserX } from 'lucide-react'
import { useMij, useWijzigingen } from '../lib/data'
import { gebruikersApi, type AccountLijst } from '../lib/gebruikers'
import { useRechten, type Onderdeel } from '../lib/rechten'
import { check, supabase } from '../lib/supabase'
import type { Rapportperiode } from '../lib/types'
import { aantal, cn, fmt, naam, plusDagen, vandaag } from '../lib/utils'
import { Laden } from '../components/ui'

type Taak = { n: number; tekst: string; pad: string; dringend?: boolean }

function Blok({ titel, actie, children, className }: { titel: string; actie?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-line bg-surface', className)} aria-label={titel}>
      <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 md:px-5">
        <h2 className="text-[13px] font-semibold tracking-[.08em] text-muted uppercase">{titel}</h2>
        {actie}
      </header>
      <div className="p-4 md:p-5">{children}</div>
    </section>
  )
}

export function Overzicht() {
  const { basis } = useMij()
  const rechten = useRechten().data ?? {}
  const mag = (o: Onderdeel) => !!rechten[o]
  const kan = (o: Onderdeel | 'rollen') => rechten[o] === 'aanpassen'
  const v = vandaag()

  const teWettigen = useQuery({
    queryKey: ['afwezigheden', 'te-wettigen-aantal'], enabled: mag('afwezigheden'),
    queryFn: async () => (await supabase.from('afwezigheden').select('id', { count: 'exact', head: true }).eq('status', 'gemeld')).count ?? 0,
  })
  const afwezig = useQuery({
    queryKey: ['afwezigheden', 'vandaag', v], enabled: mag('afwezigheden'),
    queryFn: async () => check(await supabase.from('afwezigheden').select('leerling_id,soort,lesuur').eq('datum', v)) as { leerling_id: string; soort: string; lesuur: number | null }[],
  })
  const wijzigingen = useWijzigingen(v, v)
  const accounts = useQuery({ queryKey: ['emails'], enabled: mag('accounts'), staleTime: 60_000, queryFn: async () => (await gebruikersApi({ actie: 'emails' })) as AccountLijst })
  const rapporten = useQuery({
    queryKey: ['overzicht', 'rapporten'], enabled: mag('rapporten'),
    queryFn: async () => {
      const [p, o] = await Promise.all([supabase.from('rapportperiodes').select('*'), supabase.from('rapport_open').select('periode_id,klas_id')])
      return { periodes: check(p) as Rapportperiode[], open: check(o) as { periode_id: string; klas_id: string }[] }
    },
  })

  /* ── Te doen ── */
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling')
  const taken: Taak[] = []
  if (mag('afwezigheden') && teWettigen.data) taken.push({ n: teWettigen.data, tekst: teWettigen.data === 1 ? 'afwezigheid wacht om gewettigd te worden' : 'afwezigheden wachten om gewettigd te worden', pad: '/afwezigheden', dringend: true })
  if (mag('accounts') && accounts.data?.accounts) {
    const zonder = accounts.data.accounts.filter((a) => !basis.profiel.has(a.id)).length
    if (zonder) taken.push({ n: zonder, tekst: zonder === 1 ? 'account heeft nog geen rol' : 'accounts hebben nog geen rol', pad: '/accounts', dringend: true })
    const nooit = accounts.data.accounts.filter((a) => basis.profiel.has(a.id) && a.startwachtwoord).length
    if (nooit) taken.push({ n: nooit, tekst: nooit === 1 ? 'account werd nog niet in gebruik genomen' : 'accounts werden nog niet in gebruik genomen', pad: '/accounts' })
  }
  if (mag('accounts')) {
    const zonderKlas = leerlingen.filter((p) => !p.klas_id).length
    if (zonderKlas) taken.push({ n: zonderKlas, tekst: zonderKlas === 1 ? 'leerling zit nog in geen klas' : 'leerlingen zitten nog in geen klas', pad: '/accounts' })
  }
  if (mag('klassen')) {
    const zonderTit = basis.klassen.filter((k) => !basis.titularissen.get(k.id)?.length).length
    if (zonderTit) taken.push({ n: zonderTit, tekst: zonderTit === 1 ? 'klas heeft nog geen klastitularis' : 'klassen hebben nog geen klastitularis', pad: '/klassen' })
    const zonderLk = basis.lesgroepen.filter((l) => !basis.lesgroepLk.get(l.id)?.length).length
    if (zonderLk) taken.push({ n: zonderLk, tekst: zonderLk === 1 ? 'vak heeft nog geen leerkracht' : 'vakken hebben nog geen leerkracht', pad: '/klassen' })
  }
  if (mag('rooster')) {
    const zonderUren = basis.lesgroepen.filter((l) => !basis.rooster.some((r) => r.lesgroep_id === l.id)).length
    if (zonderUren) taken.push({ n: zonderUren, tekst: zonderUren === 1 ? 'vak staat nog niet in het weekrooster' : 'vakken staan nog niet in het weekrooster', pad: '/rooster' })
  }
  if (mag('examens')) {
    for (const p of basis.examenperiodes.filter((x) => !x.gepubliceerd && x.van >= v && x.van <= plusDagen(v, 30))) {
      taken.push({ n: 0, tekst: `Examenrooster ${p.naam} is nog niet bekendgemaakt (start ${fmt(p.van, 'd MMM')})`, pad: '/examens' })
    }
  }
  if (mag('rapporten') && rapporten.data) {
    const klassenMetLl = basis.klassen.filter((k) => leerlingen.some((l) => l.klas_id === k.id))
    for (const p of rapporten.data.periodes.filter((x) => x.tot >= plusDagen(v, -30) && x.tot <= plusDagen(v, 7))) {
      const dicht = klassenMetLl.filter((k) => !rapporten.data!.open.some((o) => o.periode_id === p.id && o.klas_id === k.id)).length
      if (dicht) taken.push({ n: dicht, tekst: `${dicht === 1 ? 'klas ziet' : 'klassen zien'} het rapport ${p.naam} nog niet`, pad: '/rapporten' })
    }
  }
  if (mag('vakanties') && !basis.vakanties.length) taken.push({ n: 0, tekst: 'Er staan nog geen vakanties of vrije dagen in', pad: '/vakanties' })
  const takenLaden = (mag('afwezigheden') && teWettigen.isLoading) || (mag('accounts') && accounts.isLoading)

  /* ── Vandaag ── */
  const wd = new Date().getDay()
  const vrij = basis.vakantieLabel(v)
  const examen = basis.examenOp(v)
  const activiteiten = basis.activiteiten.filter((a) => a.van <= v && v <= a.tot)
  const afwLl = [...new Set((afwezig.data ?? []).filter((a) => a.soort === 'afwezig').map((a) => a.leerling_id))]
  const teLaat = new Set((afwezig.data ?? []).filter((a) => a.soort === 'te_laat').map((a) => a.leerling_id)).size
  const wijz = wijzigingen.data ?? []
  const dagStatus = wd === 0 || wd === 6 ? 'Weekend: geen les' : vrij ? `Geen les: ${vrij}` : examen ? `Examens: ${examen.naam}` : 'Gewone lesdag'

  /* ── Cijfers ── */
  const tel = (r: string) => basis.profielen.filter((p) => p.rol === r).length
  const actief7 = accounts.data?.accounts?.filter((a) => a.laatst && Date.now() - new Date(a.laatst).getTime() < 7 * 864e5).length
  const cijfers: [string, number | string][] = [
    ['Leerlingen', tel('leerling')], ['Leerkrachten', basis.leerkrachten.length], ['Ouders', tel('ouder')],
    ['Klassen', basis.klassen.length], ['Vakken', basis.lesgroepen.length],
    ...(actief7 !== undefined ? [['Actief deze week', `${Math.round((actief7 / Math.max(1, basis.profielen.length)) * 100)}%`] as [string, string]] : []),
  ]

  /* ── Snelle acties ── */
  const acties: { label: string; pad: string; icoon: typeof UserPlus; o: Onderdeel | 'rollen' }[] = [
    { label: 'Nieuw account', pad: '/accounts?nieuw=1', icoon: UserPlus, o: 'accounts' },
    { label: 'Afwezigheid invoeren', pad: '/afwezigheden?nieuw=1', icoon: UserX, o: 'afwezigheden' },
    { label: 'Roosterwijziging', pad: '/rooster?tab=dag', icoon: CalendarRange, o: 'rooster' },
    { label: 'Vrije dag toevoegen', pad: '/vakanties?nieuw=1', icoon: Sun, o: 'vakanties' },
    { label: 'Activiteit plannen', pad: '/activiteiten?nieuw=1', icoon: PartyPopper, o: 'activiteiten' },
    { label: 'Op het prikbord', pad: '/prikbord', icoon: Megaphone, o: 'prikbord' },
    { label: 'Examenrooster', pad: '/examens', icoon: ClipboardList, o: 'examens' },
    { label: 'Rapporten openzetten', pad: '/rapporten', icoon: FileText, o: 'rapporten' },
    { label: 'Rol maken', pad: '/rollen?nieuw=1', icoon: ShieldCheck, o: 'rollen' },
  ]
  const mijnActies = acties.filter((a) => kan(a.o)).slice(0, 6)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
      <Blok titel="Te doen" className="lg:col-start-1">
        {takenLaden ? <Laden regels={3} /> : !taken.length ? (
          <p className="flex items-center gap-2.5 text-muted"><CheckCircle2 className="size-5 text-bord" aria-hidden />Alles in orde. Er wacht niets op je.</p>
        ) : (
          <ul className="-my-1 divide-y divide-line">
            {taken.map((t, i) => (
              <li key={i}>
                <Link to={t.pad} className="group flex min-h-12 items-center gap-3 py-2 hover:text-bord">
                  {t.n > 0 ? (
                    <span className={cn('inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-sm font-semibold num', t.dringend ? 'bg-rood-soft text-rood' : 'bg-surface-2 text-ink')}>{t.n}</span>
                  ) : <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-2"><CalendarPlus className="size-4 text-muted" aria-hidden /></span>}
                  <span className="min-w-0 flex-1">{t.tekst}</span>
                  <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Blok>

      {mijnActies.length > 0 && (
        <Blok titel="Snelle acties" className="lg:col-start-2 lg:row-start-1">
          <div className="grid grid-cols-2 gap-2">
            {mijnActies.map((a) => (
              <Link key={a.pad} to={a.pad} className="flex min-h-[72px] flex-col justify-between gap-2 rounded-xl border border-line bg-bg/60 p-3 text-sm font-medium transition-colors hover:border-bord hover:text-bord">
                <a.icoon className="size-5 text-bord" aria-hidden />
                {a.label}
              </Link>
            ))}
          </div>
        </Blok>
      )}

      <Blok titel="Vandaag op school" className="lg:col-start-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-xl font-semibold first-letter:uppercase">{fmt(v, 'EEEE d MMMM')}</p>
          <p className={cn('text-sm font-medium', vrij || wd === 0 || wd === 6 ? 'text-muted' : 'text-bord')}>{dagStatus}</p>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {mag('afwezigheden') && (
            <div className="min-w-0 rounded-xl bg-surface-2/70 p-2.5 sm:p-3">
              <dt className="text-sm text-muted">Afwezig</dt>
              <dd className="mt-0.5 text-2xl font-semibold num">{afwezig.isLoading ? '…' : afwLl.length}</dd>
              <dd className="text-xs text-muted">{teLaat ? `${aantal(teLaat, 'leerling', 'leerlingen')} te laat` : 'niemand te laat'}</dd>
            </div>
          )}
          <div className="min-w-0 rounded-xl bg-surface-2/70 p-2.5 sm:p-3">
            <dt className="text-sm text-muted"><span className="sm:hidden">Wijzigingen</span><span className="hidden sm:inline">Roosterwijzigingen</span></dt>
            <dd className="mt-0.5 text-2xl font-semibold num">{wijzigingen.isLoading ? '…' : wijz.length}</dd>
            <dd className="text-xs text-muted">{wijz.length ? `${wijz.filter((w) => w.soort === 'vervalt').length} vervallen, ${wijz.filter((w) => w.soort !== 'vervalt').length} anders` : 'volgens rooster'}</dd>
          </div>
          <div className="min-w-0 rounded-xl bg-surface-2/70 p-2.5 sm:p-3">
            <dt className="text-sm text-muted">Activiteiten</dt>
            <dd className="mt-0.5 text-2xl font-semibold num">{activiteiten.length}</dd>
            <dd className="truncate text-xs text-muted">{activiteiten.map((a) => a.naam).join(', ') || 'geen'}</dd>
          </div>
        </dl>
        {mag('afwezigheden') && afwLl.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-sm font-medium">Afwezige leerlingen</p>
            <ul className="flex flex-wrap gap-1.5">
              {afwLl.slice(0, 12).map((id) => {
                const p = basis.profiel.get(id)
                return <li key={id} className="rounded-lg bg-surface-2 px-2 py-1 text-sm">{naam(p)} <span className="text-muted">· {basis.klas.get(p?.klas_id ?? '')?.naam}</span></li>
              })}
              {afwLl.length > 12 && <li className="px-2 py-1 text-sm text-muted">en {afwLl.length - 12} meer</li>}
            </ul>
          </div>
        )}
      </Blok>

      <Blok titel="Cijfers" className={cn('lg:col-start-2 lg:self-start', mijnActies.length ? 'lg:row-start-2' : 'lg:row-start-1')}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
          {cijfers.map(([l, n]) => (
            <div key={l}>
              <dt className="text-sm text-muted">{l}</dt>
              <dd className="text-[26px] leading-tight font-semibold tracking-tight num">{n}</dd>
            </div>
          ))}
        </dl>
      </Blok>
    </div>
  )
}
