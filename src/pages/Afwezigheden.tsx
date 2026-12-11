import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Plus, Trash2, UserX } from 'lucide-react'
import { useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Afwezigheid, Profiel } from '../lib/types'
import { cn, fmt, huidigLesuur, ISO_WEEKDAG, LESUREN, naam, plusDagen, ROL_LABEL, startNieuw, UREN, vandaag } from '../lib/utils'
import { REDEN, STATUS_AFW, telAfwezig, useAfwezigheden, useLive } from '../lib/resultaten'
import { Invoer, Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, Segment, Tekstvak, Veld, Venster, useMeld } from '../components/ui'
import { BeheerKaart, useInBeheerApp } from '../components/NaarBeheer'
import { KlasOpties } from '../components/Rooster'

const uurTekst = (a: Afwezigheid) => (a.lesuur == null ? 'Hele dag' : `${a.lesuur}e uur`)
const soortTekst = (a: Afwezigheid) => (a.soort === 'te_laat' ? 'Te laat' : a.reden ? REDEN[a.reden] : 'Afwezig')
const statusKleur = (s: Afwezigheid['status']) => (s === 'gewettigd' ? 'bg-bord-soft text-bord' : s === 'ongewettigd' ? 'bg-rood-soft text-rood' : 'bg-surface-2 text-muted')

/** Schooljaar waar een datum in valt (1 september – 31 augustus). */
function schooljaar(d = vandaag()) {
  const j = Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 9 ? 1 : 0)
  return { van: `${j}-09-01`, tot: `${j + 1}-08-31` }
}

async function openAttest(pad: string) {
  const { data, error } = await supabase.storage.from('attesten').createSignedUrl(pad, 300)
  if (error || !data) throw new Error(error?.message ?? 'Attest niet gevonden')
  window.open(data.signedUrl, '_blank', 'noopener')
}

export function Afwezigheden() {
  const { rol } = useMij()
  const inBeheer = useInBeheerApp()
  useLive(['afwezigheden'], ['afwezigheden'])
  if (rol === 'admin' && !inBeheer) return <BeheerKaart titel="Afwezigheden" pad="afwezigheden" tekst="Meldingen wettigen en afwezigheden invoeren doe je in Krijt Beheer." />
  if (rol === 'admin') return <AfwezighedenDirectie />
  if (rol === 'leerkracht') return <AfwezighedenLeerkracht />
  return <AfwezighedenLeerling />
}

/* ═════════ Leerling en ouder ═════════ */
function AfwezighedenLeerling() {
  const { doel, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const jaar = schooljaar()
  const afw = useAfwezigheden(jaar.van, jaar.tot, doel ? [doel.id] : [])
  const [melden, setMelden] = useState(false)
  if (!doel) return <Leeg titel="Geen leerling gekozen" />
  const lijst = [...(afw.data ?? [])].sort((a, b) => b.datum.localeCompare(a.datum) || (a.lesuur ?? 0) - (b.lesuur ?? 0))
  const tel = telAfwezig(lijst, doel.id, jaar.van, jaar.tot)
  const wis = async (a: Afwezigheid) => {
    try { check(await supabase.from('afwezigheden').delete().eq('id', a.id)); await qc.invalidateQueries({ queryKey: ['afwezigheden'] }); meld('Melding ingetrokken') } catch (e) { meld((e as Error).message, true) }
  }
  return (
    <>
      <PaginaKop titel={rol === 'ouder' ? `Afwezigheden van ${doel.voornaam}` : 'Afwezigheden'} sub="Dit schooljaar, in halve dagen."
        acties={rol === 'ouder' && <Knop onClick={() => setMelden(true)}><Plus className="size-4" />Afwezigheid melden</Knop>} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {([['Doktersattest', tel.doktersattest], ['Gewettigd', tel.gewettigd], ['Ongewettigd', tel.ongewettigd], ['Nog te wettigen', tel.teWettigen], ['Te laat', tel.teLaat]] as [string, number][]).map(([t, n]) => (
          <div key={t} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-muted">{t}</p>
            <p className={cn('mt-1 text-[28px] leading-none font-semibold num', t === 'Ongewettigd' && n > 0 && 'text-rood')}>{n}</p>
          </div>
        ))}
      </div>
      <Kaart titel="Overzicht" padding={false}>
        {afw.isLoading ? <div className="p-4"><Laden regels={4} /></div> : !lijst.length ? <Leeg icoon={<UserX className="size-5" />} titel="Geen afwezigheden" tekst="Nog nergens afwezig of te laat dit schooljaar." /> : (
          <ul className="divide-y divide-line">
            {lijst.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium first-letter:uppercase">{fmt(a.datum, 'EEEE d MMMM')} <span className="font-normal text-muted">· {uurTekst(a)}</span></p>
                  <p className="text-sm text-muted">{soortTekst(a)}{a.bron === 'ouder' ? ' · gemeld door ouder' : a.bron === 'leerkracht' ? ' · genoteerd door leerkracht' : ''}{a.opmerking ? ` · ${a.opmerking}` : ''}</p>
                </div>
                {a.bijlage && <Knop variant="rand" klein onClick={() => openAttest(a.bijlage!).catch((e) => meld(e.message, true))}><Paperclip className="size-4" />Attest</Knop>}
                <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', statusKleur(a.status))}>{STATUS_AFW[a.status]}</span>
                {rol === 'ouder' && a.bron === 'ouder' && a.status === 'gemeld' && a.gemeld_door === ik.id && <Knop variant="rand" klein onClick={() => wis(a)} aria-label={`Melding van ${fmt(a.datum, 'd MMMM')} intrekken`}><Trash2 className="size-4" /></Knop>}
              </li>
            ))}
          </ul>
        )}
      </Kaart>
      {melden && <MeldVenster kind={doel} sluit={() => setMelden(false)} />}
    </>
  )
}

function MeldVenster({ kind, sluit }: { kind: Profiel; sluit: () => void }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [van, setVan] = useState(vandaag())
  const [tot, setTot] = useState(vandaag())
  const [reden, setReden] = useState<'ziek' | 'doktersattest' | 'familiaal' | 'andere'>('ziek')
  const [opmerking, setOpmerking] = useState('')
  const [bestand, setBestand] = useState<File | null>(null)
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const dagen = useMemo(() => {
    const uit: string[] = []
    for (let d = van; d <= tot && uit.length < 40; d = plusDagen(d, 1)) if (ISO_WEEKDAG(d) <= 5 && !basis.vakantieOp(d)) uit.push(d)
    return uit
  }, [van, tot, basis])

  const verstuur = async () => {
    if (tot < van) return setFout('De einddatum ligt vóór de begindatum.')
    if (!dagen.length) return setFout('Er vallen geen schooldagen in deze periode.')
    if (bestand && bestand.size > 10 * 1024 * 1024) return setFout('Het attest mag hoogstens 10 MB zijn.')
    setFout('')
    setBezig(true)
    try {
      let bijlage: string | null = null
      if (bestand) {
        const pad = `${kind.id}/${crypto.randomUUID()}-${bestand.name.replace(/[^\w.-]+/g, '_')}`
        const { error } = await supabase.storage.from('attesten').upload(pad, bestand, { contentType: bestand.type || undefined })
        if (error) throw new Error(`Attest uploaden lukte niet: ${error.message}`)
        bijlage = pad
      }
      check(await supabase.from('afwezigheden').upsert(dagen.map((d) => ({ leerling_id: kind.id, datum: d, lesuur: null, soort: 'afwezig', reden, status: 'gemeld', bron: 'ouder', opmerking: opmerking.trim() || null, bijlage })),
        { onConflict: 'leerling_id,datum,lesuur,soort', ignoreDuplicates: true }))
      await qc.invalidateQueries({ queryKey: ['afwezigheden'] })
      meld(`Afwezigheid van ${kind.voornaam} doorgegeven (${dagen.length} ${dagen.length === 1 ? 'dag' : 'dagen'})`)
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel={`${kind.voornaam} afwezig melden`}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={verstuur}>Doorgeven</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); verstuur() }} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Van"><Invoer type="date" value={van} onChange={(e) => { setVan(e.target.value); if (tot < e.target.value) setTot(e.target.value) }} /></Veld>
          <Veld label="Tot en met"><Invoer type="date" value={tot} min={van} onChange={(e) => setTot(e.target.value)} /></Veld>
        </div>
        <Veld label="Reden">
          <Keuze value={reden} onChange={(e) => setReden(e.target.value as typeof reden)}>
            {Object.entries(REDEN).map(([w, t]) => <option key={w} value={w}>{t}</option>)}
          </Keuze>
        </Veld>
        <Veld label={`Attest${reden === 'doktersattest' ? '' : ' (optioneel)'}`} hint="Foto of PDF van het doktersattest of een verklaring. Enkel de directie en jij zien dit.">
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setBestand(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:text-sm file:font-medium" />
        </Veld>
        <Veld label="Opmerking (optioneel)"><Tekstvak value={opmerking} onChange={(e) => setOpmerking(e.target.value)} maxLength={500} className="min-h-20" /></Veld>
        <p className="text-sm text-muted" role="status">{dagen.length ? `${dagen.length} ${dagen.length === 1 ? 'schooldag' : 'schooldagen'}: ${dagen.length <= 3 ? dagen.map((d) => fmt(d, 'EEEE d MMM')).join(', ') : `${fmt(dagen[0], 'd MMM')} – ${fmt(dagen[dagen.length - 1], 'd MMM')}`}` : 'Geen schooldagen gekozen.'}</p>
        {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ═════════ Leerkracht: afwezigen in mijn klassen ═════════ */
function AfwezighedenLeerkracht() {
  const { basis } = useMij()
  const [dag, setDag] = useState(vandaag())
  const [nieuw, setNieuw] = useState(false)
  const afw = useAfwezigheden(dag, dag)
  const lijst = (afw.data ?? []).sort((a, b) => naam(basis.profiel.get(a.leerling_id)).localeCompare(naam(basis.profiel.get(b.leerling_id))) || (a.lesuur ?? 0) - (b.lesuur ?? 0))
  return (
    <>
      <PaginaKop titel="Afwezigheden" sub="Leerlingen uit jouw klassen. Je kan hier een afwezigheid toevoegen, of de aanwezigheid opnemen in de les zelf."
        acties={<>
          <Invoer type="date" value={dag} onChange={(e) => setDag(e.target.value || vandaag())} className="!h-10 !w-auto" aria-label="Dag" />
          <Knop onClick={() => setNieuw(true)}><Plus className="size-4" />Afwezigheid toevoegen</Knop>
        </>} />
      {nieuw && <NieuweAfwezigheid datum={dag} sluit={() => setNieuw(false)} />}
      <Kaart padding={false}>
        {afw.isLoading ? <div className="p-4"><Laden regels={4} /></div> : !lijst.length ? <Leeg icoon={<UserX className="size-5" />} titel="Niemand afwezig" tekst={`Geen afwezigheden op ${fmt(dag, 'EEEE d MMMM')}.`} /> : (
          <ul className="divide-y divide-line">
            {lijst.map((a) => {
              const p = basis.profiel.get(a.leerling_id)
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 md:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{naam(p)} <span className="font-normal text-muted">· {basis.klas.get(p?.klas_id ?? '')?.naam}</span></p>
                    <p className="text-sm text-muted">{uurTekst(a)} · {soortTekst(a)}</p>
                  </div>
                  <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', statusKleur(a.status))}>{STATUS_AFW[a.status]}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Kaart>
    </>
  )
}

/* ═════════ Directie ═════════ */
function useTeWettigen(aan = true) {
  return useQuery({
    queryKey: ['afwezigheden', 'te-wettigen'],
    enabled: aan,
    queryFn: async () => check(await supabase.from('afwezigheden').select('*').eq('status', 'gemeld').order('datum', { ascending: false }).limit(500)) as Afwezigheid[],
  })
}
export const useTeWettigenAantal = (aan: boolean) => useTeWettigen(aan).data?.length ?? 0

function AfwezighedenDirectie() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [tab, setTab] = useState<'wettigen' | 'dag' | 'leerling'>('wettigen')
  const [dag, setDag] = useState(vandaag())
  const [leerlingId, setLeerlingId] = useState('')
  const [nieuw, setNieuw] = useState(startNieuw)
  const jaar = schooljaar()
  const teWettigen = useTeWettigen()
  const perDag = useAfwezigheden(dag, dag)
  const perLeerling = useAfwezigheden(jaar.van, jaar.tot, leerlingId ? [leerlingId] : [])
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling').sort((a, b) => naam(a).localeCompare(naam(b)))

  const pas = async (a: Afwezigheid, veld: Partial<Afwezigheid>) => {
    try { check(await supabase.from('afwezigheden').update(veld).eq('id', a.id)); await qc.invalidateQueries({ queryKey: ['afwezigheden'] }) } catch (e) { meld((e as Error).message, true) }
  }
  const wis = async (a: Afwezigheid) => {
    try { check(await supabase.from('afwezigheden').delete().eq('id', a.id)); await qc.invalidateQueries({ queryKey: ['afwezigheden'] }); meld('Verwijderd') } catch (e) { meld((e as Error).message, true) }
  }
  const lijst = tab === 'wettigen' ? teWettigen : tab === 'dag' ? perDag : perLeerling
  const rijen = [...(lijst.data ?? [])].sort((a, b) => (tab === 'leerling' ? b.datum.localeCompare(a.datum) : 0) || naam(basis.profiel.get(a.leerling_id)).localeCompare(naam(basis.profiel.get(b.leerling_id))) || b.datum.localeCompare(a.datum) || (a.lesuur ?? 0) - (b.lesuur ?? 0))

  return (
    <>
      <PaginaKop titel="Afwezigheden" sub="Meldingen van ouders en leerkrachten wettigen, en zelf afwezigheden invoeren."
        acties={<Knop onClick={() => setNieuw(true)}><Plus className="size-4" />Afwezigheid toevoegen</Knop>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segment<typeof tab> label="Weergave" waarde={tab} kies={setTab} opties={[{ w: 'wettigen', label: `Te wettigen${teWettigen.data?.length ? ` (${teWettigen.data.length})` : ''}` }, { w: 'dag', label: 'Per dag' }, { w: 'leerling', label: 'Per leerling' }]} />
        {tab === 'dag' && <Invoer type="date" value={dag} onChange={(e) => setDag(e.target.value || vandaag())} className="!h-10 !w-auto" aria-label="Dag" />}
        {tab === 'leerling' && (
          <Keuze value={leerlingId} onChange={(e) => setLeerlingId(e.target.value)} className="!h-10 !w-auto" aria-label="Leerling">
            <option value="">Kies een leerling…</option>
            {leerlingen.map((l) => <option key={l.id} value={l.id}>{naam(l)} · {basis.klas.get(l.klas_id ?? '')?.naam}</option>)}
          </Keuze>
        )}
      </div>
      {tab === 'leerling' && leerlingId && perLeerling.data && (() => {
        const t = telAfwezig(perLeerling.data, leerlingId, jaar.van, jaar.tot)
        return <p className="mb-3 text-sm text-muted">Dit schooljaar, halve dagen: doktersattest <b className="text-ink">{t.doktersattest}</b> · gewettigd <b className="text-ink">{t.gewettigd}</b> · ongewettigd <b className="text-ink">{t.ongewettigd}</b> · nog te wettigen <b className="text-ink">{t.teWettigen}</b> · te laat <b className="text-ink">{t.teLaat}</b></p>
      })()}
      <Kaart padding={false}>
        {tab === 'leerling' && !leerlingId ? <Leeg titel="Kies een leerling" /> : lijst.isLoading ? <div className="p-4"><Laden regels={5} /></div> : !rijen.length ? (
          <Leeg icoon={<UserX className="size-5" />} titel={tab === 'wettigen' ? 'Alles verwerkt' : 'Geen afwezigheden'} tekst={tab === 'wettigen' ? 'Er wachten geen meldingen.' : undefined} />
        ) : (
          <ul className="divide-y divide-line">
            {rijen.map((a) => {
              const p = basis.profiel.get(a.leerling_id)
              const door = basis.profiel.get(a.gemeld_door ?? '')
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 md:px-5">
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="font-medium">{naam(p)} <span className="font-normal text-muted">· {basis.klas.get(p?.klas_id ?? '')?.naam}</span></p>
                    <p className="text-sm text-muted"><span className="first-letter:uppercase">{fmt(a.datum, 'EEE d MMM')}</span> · {uurTekst(a)} · {a.soort === 'te_laat' ? 'te laat' : 'afwezig'}{door ? ` · gemeld door ${naam(door)} (${ROL_LABEL[door.rol].toLowerCase()})` : ''}{a.opmerking ? ` · “${a.opmerking}”` : ''}</p>
                  </div>
                  {a.bijlage && <Knop variant="rand" klein onClick={() => openAttest(a.bijlage!).catch((e) => meld(e.message, true))}><Paperclip className="size-4" />Attest</Knop>}
                  {a.soort === 'afwezig' && (
                    <Keuze value={a.reden ?? ''} onChange={(e) => pas(a, { reden: (e.target.value || null) as Afwezigheid['reden'] })} className="!h-9 !w-auto text-sm" aria-label={`Reden ${naam(p)}`}>
                      <option value="">Geen reden</option>
                      {Object.entries(REDEN).map(([w, t]) => <option key={w} value={w}>{t}</option>)}
                    </Keuze>
                  )}
                  <Keuze value={a.status} onChange={(e) => pas(a, { status: e.target.value as Afwezigheid['status'] })} className={cn('!h-9 !w-auto text-sm font-medium', a.status === 'ongewettigd' && 'text-rood', a.status === 'gewettigd' && 'text-bord')} aria-label={`Status ${naam(p)}`}>
                    {Object.entries(STATUS_AFW).map(([w, t]) => <option key={w} value={w}>{t}</option>)}
                  </Keuze>
                  <Knop variant="rand" klein onClick={() => wis(a)} aria-label={`Afwezigheid van ${naam(p)} verwijderen`}><Trash2 className="size-4" /></Knop>
                </li>
              )
            })}
          </ul>
        )}
      </Kaart>
      {nieuw && <NieuweAfwezigheid sluit={() => setNieuw(false)} />}
    </>
  )
}

/** Afwezigheid toevoegen. Directie: hele dag of een lesuur, met reden en status. Leerkracht: per lesuur, voor leerlingen uit zijn klassen (de directie wettigt nadien). */
function NieuweAfwezigheid({ sluit, datum }: { sluit: () => void; datum?: string }) {
  const { basis, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const lk = rol === 'leerkracht'
  const klassen = lk ? basis.klassen.filter((k) => basis.lesgroepen.some((l) => l.klas_id === k.id && basis.geeftLes(l.id, ik.id))) : basis.klassen
  const [klasId, setKlasId] = useState(klassen[0]?.id ?? '')
  const [ids, setIds] = useState<Set<string>>(new Set())
  const nu = huidigLesuur()
  const [f, setF] = useState({ datum: datum ?? vandaag(), lesuur: lk ? String(nu ?? 1) : '', soort: 'afwezig', reden: 'ziek', status: 'gewettigd', opmerking: '' })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klasId).sort((a, b) => naam(a).localeCompare(naam(b)))
  const bewaar = async () => {
    if (!ids.size) return setFout('Vink minstens één leerling aan.')
    const wd = new Date(f.datum + 'T00:00').getDay()
    if (wd === 0 || wd === 6) return setFout('Dat is een weekend. Kies een schooldag.')
    if (basis.vakantieOp(f.datum)) return setFout(`Dan is er geen les (${basis.vakantieOp(f.datum)}).`)
    setFout('')
    setBezig(true)
    try {
      check(await supabase.from('afwezigheden').upsert([...ids].map((id) => lk ? ({
        leerling_id: id, datum: f.datum, lesuur: Number(f.lesuur), soort: f.soort, reden: null, status: 'gemeld', bron: 'leerkracht', opmerking: f.opmerking.trim() || null,
      }) : ({
        leerling_id: id, datum: f.datum, lesuur: f.lesuur ? Number(f.lesuur) : null, soort: f.soort, reden: f.soort === 'afwezig' ? f.reden : null, status: f.status, bron: 'directie', opmerking: f.opmerking.trim() || null,
      })), { onConflict: 'leerling_id,datum,lesuur,soort', ignoreDuplicates: lk }))
      await qc.invalidateQueries({ queryKey: ['afwezigheden'] })
      meld(`${ids.size} ${ids.size === 1 ? 'afwezigheid' : 'afwezigheden'} bewaard`)
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel="Afwezigheid toevoegen" breed
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Veld label="Datum"><Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
          <Veld label="Wanneer">
            <Keuze value={f.lesuur} onChange={(e) => setF({ ...f, lesuur: e.target.value })}>
              {!lk && <option value="">Hele dag</option>}
              {UREN().map((u) => <option key={u} value={u}>{u}e lesuur ({LESUREN[u][0]})</option>)}
            </Keuze>
          </Veld>
          <Veld label="Soort">
            <Keuze value={f.soort} onChange={(e) => setF({ ...f, soort: e.target.value })}><option value="afwezig">Afwezig</option><option value="te_laat">Te laat</option></Keuze>
          </Veld>
          {f.soort === 'afwezig' && !lk && (
            <Veld label="Reden">
              <Keuze value={f.reden} onChange={(e) => setF({ ...f, reden: e.target.value })}>{Object.entries(REDEN).map(([w, t]) => <option key={w} value={w}>{t}</option>)}</Keuze>
            </Veld>
          )}
          {!lk && <Veld label="Status">
            <Keuze value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{Object.entries(STATUS_AFW).map(([w, t]) => <option key={w} value={w}>{t}</option>)}</Keuze>
          </Veld>}
        </div>
        {lk && <p className="-mt-1 text-sm text-muted">De directie wettigt de afwezigheid nadien; ouders krijgen een melding.</p>}
        <Veld label="Opmerking (optioneel)"><Invoer value={f.opmerking} onChange={(e) => setF({ ...f, opmerking: e.target.value })} maxLength={500} /></Veld>
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Keuze value={klasId} onChange={(e) => { setKlasId(e.target.value); setIds(new Set()) }} className="!h-10 !w-auto" aria-label="Klas"><KlasOpties klassen={klassen} /></Keuze>
            <Knop variant="rand" klein onClick={() => setIds(ids.size === leerlingen.length ? new Set() : new Set(leerlingen.map((l) => l.id)))}>{ids.size === leerlingen.length && leerlingen.length ? 'Niemand' : 'Hele klas'}</Knop>
            <span className="text-sm text-muted">{ids.size} aangevinkt</span>
          </div>
          <ul className="grid max-h-64 gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2">
            {leerlingen.map((l) => (
              <li key={l.id}>
                <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-surface-2">
                  <input type="checkbox" className="size-4 accent-[var(--bord)]" checked={ids.has(l.id)} onChange={() => setIds((s) => { const n = new Set(s); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n })} />
                  <span className="text-sm">{naam(l)}</span>
                </label>
              </li>
            ))}
            {!leerlingen.length && <li className="p-2 text-sm text-muted">Geen leerlingen in deze klas.</li>}
          </ul>
        </div>
        {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
      </div>
    </Venster>
  )
}
