import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Coffee, Trash2 } from 'lucide-react'
import { lkNaam, lkNamen, useMij } from '../lib/data'
import type { Les } from '../lib/rooster'
import { STATUS_LABEL } from '../lib/rooster'
import { check, supabase } from '../lib/supabase'
import type { WijzigingSoort } from '../lib/types'
import { cn, fmt, LESUREN, naam, opsomming } from '../lib/utils'
import { Invoer, Keuze, Knop, Segment, Veld, Venster, useMeld } from './ui'

export function LesStatus({ les, klein }: { les: Les; klein?: boolean }) {
  if (les.status === 'normaal') return null
  const kleur = les.status === 'vervalt' ? 'bg-rood-soft text-rood' : les.status === 'extra' ? 'bg-bord-soft text-bord' : 'bg-[color-mix(in_srgb,var(--krijt)_35%,transparent)] text-oranje'
  return <span className={cn('inline-flex shrink-0 items-center rounded-md px-1.5 font-semibold whitespace-nowrap', klein ? 'h-5 text-[10px]' : 'h-6 text-xs', kleur)}>{STATUS_LABEL[les.status]}</span>
}

/** Uitleg onder een gewijzigde les: lokaal, vervanger, opmerking. */
export function wijzigingTekst(les: Les, profielNaam: (id: string) => string) {
  const w = les.wijziging
  if (!w) return ''
  const delen: string[] = []
  if (w.lokaal && les.slot && w.lokaal !== les.slot.lokaal) delen.push(`lokaal ${w.lokaal}`)
  if (w.vervanger_id) delen.push(`vervanging: ${profielNaam(w.vervanger_id)}`)
  if (w.opmerking) delen.push(w.opmerking)
  return delen.join(' · ')
}

type Modus = 'normaal' | WijzigingSoort

/**
 * Venster waarin de directie één les op één dag aanpast:
 * laten wegvallen, ander lokaal of vervanger, of een extra les inplannen.
 */
export function WijzigingVenster({ open, sluit, datum, klasId, les, lesuur, nieuwItem }: {
  open: boolean; sluit: () => void; datum: string; klasId: string
  les?: Les | null; lesuur?: number; nieuwItem?: (lesgroepId: string) => void
}) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const isExtra = !les || les.status === 'extra'
  const [modus, setModus] = useState<Modus>('normaal')
  const [lesgroep, setLesgroep] = useState('')
  const [lokaal, setLokaal] = useState('')
  const [vervanger, setVervanger] = useState('')
  const [opmerking, setOpmerking] = useState('')
  const [bericht, setBericht] = useState(true)
  const [bezig, setBezig] = useState(false)

  const groepen = useMemo(() => basis.lesgroepen.filter((l) => l.klas_id === klasId)
    .sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')), [basis, klasId])
  const leerkrachten = basis.leerkrachten
  const uur = les?.lesuur ?? lesuur ?? 1

  useEffect(() => {
    if (!open) return
    const w = les?.wijziging
    setModus(isExtra ? 'extra' : w ? w.soort : 'normaal')
    setLesgroep(les?.lesgroep_id ?? groepen[0]?.id ?? '')
    setLokaal(w?.lokaal ?? '')
    setVervanger(w?.vervanger_id ?? '')
    setOpmerking(w?.opmerking ?? '')
    setBericht(true)
  }, [open, les, isExtra, groepen])

  const vak = basis.vakVan(lesgroep)
  const klas = basis.klas.get(klasId)
  const leerlingIds = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klasId).map((p) => p.id)
  const ouders = useQuery({
    queryKey: ['ouders-van-klas', klasId], enabled: open,
    queryFn: async () => [...new Set(((await supabase.from('ouder_kind').select('ouder_id,kind_id').in('kind_id', leerlingIds)).data ?? []).map((r) => r.ouder_id as string))],
  })
  const vasteLk = les?.slot ? basis.lkVanSlot(les.slot) : basis.lkVanLesgroep(lesgroep)
  const vervangerLk = vervanger ? basis.leerkracht.get(vervanger) : undefined
  const lkMetAccount = [...vasteLk, ...(vervangerLk ? [vervangerLk] : [])].filter((k) => k.profiel_id)
  const ontvangersTekst = [
    `${leerlingIds.length} ${leerlingIds.length === 1 ? 'leerling' : 'leerlingen'}`,
    `${ouders.data?.length ?? 0} ${ouders.data?.length === 1 ? 'ouder' : 'ouders'}`,
    ...lkMetAccount.map((k) => lkNaam(k) + (k.id === vervanger ? ' (vervanger)' : '')),
  ].filter(Boolean)
  const statusTekst = modus === 'normaal' ? (les?.wijziging ? 'gaat weer gewoon door' : 'gaat gewoon door (geen wijziging)') : modus === 'vervalt' ? 'valt weg' : modus === 'extra' ? 'extra les' : [lokaal.trim() && `lokaal ${lokaal.trim()}`, vervanger && `vervanger ${lkNaam(basis.leerkracht.get(vervanger))}`].filter(Boolean).join(', ') || 'gewijzigd'
  const wanneer = `${fmt(datum, 'EEEE d MMMM')}, ${uur}e lesuur (${LESUREN[uur]?.[0] ?? ''})`

  // Conflict: vervanger of extra les botst met een andere les van die leerkracht
  const conflict = useMemo(() => {
    const te = vervanger ? [vervanger] : isExtra ? basis.lkVanLesgroep(lesgroep).map((k) => k.id) : []
    if (!te.length) return ''
    const wd = new Date(datum + 'T00:00').getDay() || 7
    for (const s of basis.rooster) {
      if (s.weekdag !== wd || s.lesuur !== uur || s.lesgroep_id === lesgroep) continue
      const bezet = basis.lkVanSlot(s).find((k) => te.includes(k.id))
      if (bezet) return `${lkNaam(bezet)} geeft dan al ${basis.vakVan(s.lesgroep_id)?.naam ?? 'les'} in ${basis.klas.get(basis.lesgroep.get(s.lesgroep_id)?.klas_id ?? '')?.naam ?? ''}.`
    }
    return ''
  }, [vervanger, isExtra, lesgroep, basis, datum, uur])

  const stuurBericht = async (tekst: string) => {
    const aan = [...new Set([...leerlingIds, ...(ouders.data ?? []), ...lkMetAccount.map((k) => k.profiel_id!)])]
    if (!aan.length) return
    await supabase.rpc('stuur_bericht', { p_ontvangers: aan, p_onderwerp: `Lessenrooster ${klas?.naam}: ${vak?.naam} ${fmt(datum, 'EEE d/M')}`, p_inhoud: tekst })
  }

  const bewaar = async () => {
    if (!lesgroep) return meld('Kies een vak.', true)
    setBezig(true)
    try {
      let tekst = ''
      if (modus === 'normaal') {
        if (les?.wijziging) check(await supabase.from('roosterwijzigingen').delete().eq('id', les.wijziging.id))
        tekst = `${vak?.naam} op ${wanneer} gaat gewoon door zoals gepland.`
      } else {
        const rij = {
          datum, lesgroep_id: lesgroep, lesuur: uur, soort: modus,
          lokaal: modus === 'vervalt' ? null : lokaal.trim() || null,
          vervanger_id: modus === 'vervalt' ? null : vervanger || null,
          opmerking: opmerking.trim() || null,
        }
        if (les?.wijziging && les.wijziging.lesgroep_id !== lesgroep) check(await supabase.from('roosterwijzigingen').delete().eq('id', les.wijziging.id))
        check(await supabase.from('roosterwijzigingen').upsert(rij, { onConflict: 'datum,lesgroep_id,lesuur' }))
        tekst = modus === 'vervalt'
          ? `${vak?.naam} op ${wanneer} valt weg.`
          : modus === 'extra'
            ? `Extra les ${vak?.naam} op ${wanneer}${rij.lokaal ? ` in lokaal ${rij.lokaal}` : ''}.`
            : `${vak?.naam} op ${wanneer} gaat door${rij.lokaal ? ` in lokaal ${rij.lokaal}` : ''}${rij.vervanger_id ? ` met ${lkNaam(basis.leerkracht.get(rij.vervanger_id))} als vervanger` : ''}.`
        if (rij.opmerking) tekst += `\n\n${rij.opmerking}`
      }
      if (bericht && (modus !== 'normaal' || les?.wijziging)) await stuurBericht(tekst + '\n\nDe directie')
      await qc.invalidateQueries({ queryKey: ['wijzigingen'] })
      meld(bericht && (modus !== 'normaal' || les?.wijziging) ? `Opgeslagen. Bericht verstuurd naar ${opsomming(ontvangersTekst)}.` : 'Opgeslagen. Er is geen bericht verstuurd.')
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const wisExtra = async () => {
    if (!les?.wijziging) return
    setBezig(true)
    try {
      check(await supabase.from('roosterwijzigingen').delete().eq('id', les.wijziging.id))
      if (bericht) await stuurBericht(`De extra les ${vak?.naam} op ${wanneer} gaat niet door.\n\nDe directie`)
      await qc.invalidateQueries({ queryKey: ['wijzigingen'] })
      meld('Extra les geschrapt')
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel={isExtra && !les ? 'Extra les inplannen' : 'Les aanpassen'}
      voet={
        <>
          {les?.status === 'extra' && <Knop variant="gevaar" onClick={wisExtra} bezig={bezig} className="mr-auto"><Trash2 className="size-4" />Schrappen</Knop>}
          {nieuwItem && les && les.status !== 'extra' && (
            <Knop variant="rand" className="mr-auto" onClick={() => nieuwItem(les.lesgroep_id)}><CalendarPlus className="size-4" /><span className="hidden sm:inline">Taak of toets</span></Knop>
          )}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={bewaar} bezig={bezig}>Opslaan</Knop>
        </>
      }>
      <div className="space-y-4">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="font-semibold">{isExtra && !les ? klas?.naam : `${vak?.naam} · ${klas?.naam}`}</p>
          <p className="text-sm text-muted first-letter:uppercase">{wanneer}</p>
          {les?.slot && <p className="text-sm text-muted">Normaal: lokaal {les.slot.lokaal ?? '–'} · {lkNamen(basis.lkVanSlot(les.slot))}</p>}
        </div>

        {!isExtra && (
          <Segment<Modus> className="w-full [&>button]:flex-1" waarde={modus} kies={setModus}
            opties={[{ w: 'normaal', label: 'Gaat door' }, { w: 'vervalt', label: 'Valt weg' }, { w: 'wijziging', label: 'Wijziging' }]} />
        )}
        {isExtra && (
          <Veld label="Vak">
            <Keuze value={lesgroep} onChange={(e) => setLesgroep(e.target.value)}>
              {groepen.map((g) => <option key={g.id} value={g.id}>{basis.vak.get(g.vak_id)?.naam}</option>)}
            </Keuze>
          </Veld>
        )}
        {(modus === 'wijziging' || modus === 'extra') && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Veld label="Lokaal"><Invoer value={lokaal} onChange={(e) => setLokaal(e.target.value)} placeholder={les?.slot?.lokaal ?? 'Bv. A12'} /></Veld>
            <Veld label={modus === 'extra' ? 'Andere leerkracht' : 'Vervanger'}>
              <Keuze value={vervanger} onChange={(e) => setVervanger(e.target.value)}>
                <option value="">{modus === 'extra' ? 'Leerkracht(en) van het vak' : 'Geen vervanger'}</option>
                {leerkrachten.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.profiel_id ? '' : ' (geen account)'}</option>)}
              </Keuze>
            </Veld>
          </div>
        )}
        {modus !== 'normaal' && (
          <Veld label="Uitleg voor leerlingen (optioneel)">
            <Invoer value={opmerking} maxLength={300} onChange={(e) => setOpmerking(e.target.value)} placeholder={modus === 'vervalt' ? 'Bv. Leerkracht afwezig, studie in de refter' : ''} />
          </Veld>
        )}
        {conflict && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood">Let op: {conflict}</p>}
        <div className="rounded-xl border border-line p-3 text-sm" aria-live="polite">
          <p className="font-semibold">Samenvatting</p>
          <p className="mt-0.5"><span className="first-letter:uppercase inline-block">{fmt(datum, 'EEEE d MMMM')}</span> · {klas?.naam} · {uur}e lesuur · {vak?.naam ?? '–'}: <b className="font-semibold">{statusTekst}</b></p>
          <label className="mt-2.5 flex min-h-11 items-start gap-2.5">
            <input type="checkbox" checked={bericht} onChange={(e) => setBericht(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--bord)]" />
            <span>Bericht sturen naar {opsomming(ontvangersTekst)}<span className="block text-xs text-muted">Staat standaard aan. Vink uit als je niemand wil verwittigen.</span></span>
          </label>
        </div>
      </div>
    </Venster>
  )
}

/** Kies één of meer leerkrachten (met of zonder account). */
export function LeerkrachtKiezer({ gekozen, zet, label }: { gekozen: string[]; zet: (ids: string[]) => void; label: string }) {
  const { basis } = useMij()
  const over = basis.leerkrachten.filter((k) => !gekozen.includes(k.id))
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" aria-live="polite">
        {gekozen.map((id) => {
          const k = basis.leerkracht.get(id)
          return (
            <span key={id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-2.5 text-sm">
              {lkNaam(k)}{k && !k.profiel_id && <span className="text-xs text-muted">· geen account</span>}
              <button type="button" onClick={() => zet(gekozen.filter((x) => x !== id))} className="flex size-8 items-center justify-center rounded-md text-muted hover:text-ink" aria-label={`${lkNaam(k)} weghalen`}>×</button>
            </span>
          )
        })}
        {!gekozen.length && <span className="py-1.5 text-sm text-muted">Nog geen leerkracht gekozen.</span>}
      </div>
      {over.length > 0 && (
        <select value="" onChange={(e) => e.target.value && zet([...gekozen, e.target.value])} aria-label={label}
          className="mt-2 h-11 w-full rounded-xl border border-veld bg-surface px-3 text-ink">
          <option value="">+ Leerkracht toevoegen…</option>
          {over.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.profiel_id ? '' : ' (geen account)'}</option>)}
        </select>
      )}
    </div>
  )
}

/** Een pauze tussen twee lesuren: naam en tijd, over de volle breedte. */
export function PauzeBalk({ naam, begin, einde, className }: { naam: string; begin: string; einde: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2 bg-surface-2/70 px-3 py-1.5 text-xs text-muted', className)}>
      <Coffee className="size-3.5 shrink-0" aria-hidden />
      <span className="font-semibold text-ink/80">{naam}</span>
      <span className="num">{begin}–{einde}</span>
    </div>
  )
}
