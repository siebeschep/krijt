import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CalendarClock, CalendarPlus, ChevronRight, Clock, DoorOpen, Folder, Plus, UsersRound } from 'lucide-react'
import { lkNaam, onderwerpSleutel, useLesonderwerpen, useMappen, useMaterialen, useMij } from '../lib/data'
import { namenVan, type Les } from '../lib/rooster'
import type { AgendaItem, Materiaal } from '../lib/types'
import { cn, LESUREN, vandaag } from '../lib/utils'
import { fmt } from '../lib/utils'
import { ItemRij } from './Items'
import { MateriaalRij, NieuwMateriaal, useOpenMateriaal, wisMateriaal } from './Materiaal'
import { LesonderwerpInvoer } from './Lesonderwerp'
import { Aanwezigheid } from './Aanwezigheid'
import { LesStatus, wijzigingTekst } from './Rooster'
import { Knop, VakBlok, Venster, useMeld } from './ui'

/** Alles over één les op één dag: wie, waar, wanneer, wijzigingen, taken en materiaal. */
export function LesDetail({ les, datum, items, klaar, sluit, openItem, nieuwItem, wijzig }: {
  les: Les | null; datum: string; items: AgendaItem[]; klaar?: Set<string>
  sluit: () => void; openItem: (i: AgendaItem) => void; nieuwItem?: () => void; wijzig?: () => void
}) {
  const { basis, rol, ik, beheert } = useMij()
  const lgId = les?.lesgroep_id
  const materialen = useMaterialen(lgId)
  const mappen = useMappen(lgId)
  const { open, venster } = useOpenMateriaal()
  const [toevoegen, setToevoegen] = useState(false)
  const [wisM, setWisM] = useState<Materiaal | null>(null)
  const onderwerpen = useLesonderwerpen(datum, datum)
  const qc = useQueryClient()
  const meld = useMeld()
  if (!les) return <>{venster}</>
  const onderwerp = onderwerpen.data?.get(onderwerpSleutel(les.lesgroep_id, datum, les.lesuur))
  const wis = async () => {
    const m = wisM
    setWisM(null)
    if (!m) return
    try { await wisMateriaal([m]); await qc.invalidateQueries({ queryKey: ['vakmateriaal'] }); meld(`“${m.titel}” verwijderd`) } catch (e) { meld((e as Error).message, true) }
  }

  const lg = basis.lesgroep.get(les.lesgroep_id)
  const vak = basis.vak.get(lg?.vak_id ?? '')
  const klas = basis.klas.get(lg?.klas_id ?? '')
  const mag = beheert && (rol === 'admin' || basis.geeftLes(les.lesgroep_id, ik.id) || les.leerkrachten.some((k) => k.profiel_id === ik.id))
  const [begin, einde] = LESUREN[les.lesuur] ?? ['', '']
  const uitleg = wijzigingTekst(les, (id) => lkNaam(basis.leerkracht.get(id)))
  const lesItems = items.filter((i) => i.lesgroep_id === les.lesgroep_id && i.datum === datum && (i.lesuur == null || i.lesuur === les.lesuur))
  const bijLes = (materialen.data ?? []).filter((m) => m.les_datum === datum && (m.les_uur == null || m.les_uur === les.lesuur))
  const hoofdmappen = (mappen.data ?? []).filter((m) => !m.ouder_id)
  const losMateriaal = (materialen.data ?? []).filter((m) => !m.map_id && !m.les_datum).length

  const blok = (titel: string, inhoud: React.ReactNode, actie?: React.ReactNode) => (
    <section className="border-t border-line pt-3">
      <div className="mb-1.5 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{titel}</h3>{actie}</div>
      {inhoud}
    </section>
  )

  return (
    <>
      <Venster open={!!les && !toevoegen && !wisM} sluit={sluit} titel={vak?.naam ?? 'Les'} breed rustig
        voet={mag ? (
          <>
            {wijzig && <Knop variant="rand" className="mr-auto" onClick={wijzig}><CalendarClock className="size-4" /><span className="hidden sm:inline">Roosterwijziging</span><span className="sm:hidden">Wijzig</span></Knop>}
            {nieuwItem && <Knop variant="rand" onClick={nieuwItem}><CalendarPlus className="size-4" />Taak/toets</Knop>}
            <Knop onClick={() => setToevoegen(true)}><Plus className="size-4" />Materiaal</Knop>
          </>
        ) : undefined}>
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl p-3" style={{ background: `color-mix(in srgb, ${vak?.kleur ?? 'var(--bord)'} 12%, var(--surface))` }}>
            <VakBlok vak={vak} groot />
            <div className="min-w-0 flex-1">
              <p className={cn('font-semibold first-letter:uppercase', les.status === 'vervalt' && 'line-through opacity-70')}>{fmt(datum, 'EEEE d MMMM')}</p>
              <p className="text-sm text-muted">{les.lesuur}e lesuur{klas && rol !== 'leerling' && rol !== 'ouder' ? ` · ${klas.naam}` : ''}</p>
              {!mag && onderwerp && <p className="mt-1 font-medium break-words"><span className="sr-only">Lesonderwerp: </span>{onderwerp}</p>}
              {les.status !== 'normaal' && <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><LesStatus les={les} />{uitleg && <span className="text-sm">{uitleg}</span>}</div>}
            </div>
          </div>

          {mag && les.status !== 'vervalt' && <LesonderwerpInvoer key={`${les.lesgroep_id}${datum}${les.lesuur}`} les={les} datum={datum} />}
          {mag && les.status !== 'vervalt' && klas && datum <= vandaag() && <Aanwezigheid klasId={klas.id} datum={datum} lesuur={les.lesuur} />}

          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <div className="flex items-center gap-2.5 rounded-xl bg-surface-2/70 px-3 py-2.5"><Clock className="size-4 shrink-0 text-muted" aria-hidden /><div><dt className="text-xs text-muted">Uur</dt><dd className="font-medium num">{begin}–{einde}</dd></div></div>
            <div className="order-last col-span-2 flex items-center gap-2.5 rounded-xl bg-surface-2/70 px-3 py-2.5 sm:order-none sm:col-span-1"><UsersRound className="size-4 shrink-0 text-muted" aria-hidden /><div className="min-w-0"><dt className="text-xs text-muted">{les.leerkrachten.length > 1 ? 'Leerkrachten' : 'Leerkracht'}</dt><dd className="font-medium break-words">{namenVan(les)}</dd></div></div>
            <div className="flex items-center gap-2.5 rounded-xl bg-surface-2/70 px-3 py-2.5"><DoorOpen className="size-4 shrink-0 text-muted" aria-hidden /><div><dt className="text-xs text-muted">Lokaal</dt><dd className={cn('font-medium', les.wijziging?.lokaal && 'text-oranje')}>{les.lokaal ?? 'Onbekend'}</dd></div></div>
          </dl>

          {blok('Taken en toetsen', lesItems.length
            ? <div>{lesItems.map((i) => <ItemRij key={i.id} item={i} klaar={klaar?.has(i.id)} open={openItem} />)}</div>
            : <p className="text-sm text-muted">Niets voor deze les.</p>)}

          {blok('Info en materiaal bij deze les', bijLes.length
            ? <ul className="-mx-2">{bijLes.map((m) => <MateriaalRij key={m.id} m={m} open={open} wis={mag ? setWisM : undefined} />)}</ul>
            : <p className="text-sm text-muted">{mag ? 'Nog niets. Voeg info, een link of bestanden toe met “Materiaal”.' : 'Je leerkracht heeft niets extra toegevoegd.'}</p>)}

          {rol !== 'ouder' && blok(`Cursusmateriaal ${vak?.naam ?? ''}`, (
            <>
              {hoofdmappen.length > 0 && (
                <ul className="mb-2 grid grid-cols-2 gap-2">
                  {hoofdmappen.slice(0, 6).map((m) => (
                    <li key={m.id}>
                      <Link to={`/vakken/${les.lesgroep_id}?map=${m.id}`} onClick={sluit} className="flex min-h-12 h-full items-center gap-2 rounded-xl border border-line px-3 py-2 hover:border-bord">
                        <Folder className="size-5 shrink-0 fill-[color-mix(in_srgb,var(--krijt)_55%,transparent)] text-oranje" aria-hidden />
                        <span className="line-clamp-2 text-sm font-medium leading-snug break-words">{m.naam}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link to={`/vakken/${les.lesgroep_id}`} onClick={sluit} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-bord">
                {hoofdmappen.length || losMateriaal ? 'Alle materiaal van dit vak' : 'Naar het vak'}<ChevronRight className="size-4" aria-hidden />
              </Link>
            </>
          ))}
        </div>
      </Venster>
      {venster}
      <Venster open={!!wisM} sluit={() => setWisM(null)} titel="Verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisM(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={wis}>Verwijderen</Knop></>}>
        <p>“{wisM?.titel}” wordt verwijderd bij deze les.</p>
      </Venster>
      <NieuwMateriaal open={toevoegen} sluit={() => setToevoegen(false)} lesgroepId={les.lesgroep_id} les={{ datum, uur: les.lesuur }} start="notitie"
        waar={`${vak?.naam} · ${fmt(datum, 'EEEE d MMMM')}, ${les.lesuur}e uur`} />
    </>
  )
}
