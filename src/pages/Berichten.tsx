import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, ArrowLeft, Inbox, PenSquare, Reply, Search, Send, Users, X } from 'lucide-react'
import { useInbox, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Bericht, Profiel } from '../lib/types'
import { cn, fmt, naam, relTijd, ROL_LABEL } from '../lib/utils'
import { Avatar, IconKnop, Invoer, Knop, Laden, Leeg, PaginaKop, Segment, Tekstvak, Veld, Venster, useMeld } from '../components/ui'

type Map_ = 'in' | 'uit' | 'archief'
interface Draad { id: string; laatste: Bericht; ongelezen: number; gearchiveerd: boolean; aantal: number }

function useVerzonden() {
  const { ik } = useMij()
  return useQuery({
    queryKey: ['verzonden', ik.id],
    queryFn: async () => check(await supabase.from('berichten').select('*, ontvangers(ontvanger_id)').eq('afzender_id', ik.id).order('created_at', { ascending: false })) as (Bericht & { ontvangers: { ontvanger_id: string }[] })[],
  })
}

export function Berichten() {
  const { draad } = useParams()
  const [params, setParams] = useSearchParams()
  const [map, setMap] = useState<Map_>('in')
  const [zoek, setZoek] = useState('')
  const [schrijf, setSchrijf] = useState<{ aan: string[]; onderwerp?: string } | null>(null)
  const { basis } = useMij()
  const inbox = useInbox()
  const verzonden = useVerzonden()

  useEffect(() => {
    const aan = params.get('aan')
    if (params.get('nieuw') || aan) { setSchrijf({ aan: aan ? [aan] : [] }); setParams({}, { replace: true }) }
  }, [params, setParams])

  const draden = useMemo<Draad[]>(() => {
    const m = new Map<string, Draad>()
    const voeg = (b: Bericht, ongelezen: boolean, archief: boolean) => {
      const d = m.get(b.draad_id) ?? { id: b.draad_id, laatste: b, ongelezen: 0, gearchiveerd: true, aantal: 0 }
      if (b.created_at > d.laatste.created_at) d.laatste = b
      d.aantal++
      if (ongelezen) d.ongelezen++
      if (!archief) d.gearchiveerd = false
      m.set(b.draad_id, d)
    }
    if (map === 'uit') for (const b of verzonden.data ?? []) voeg(b, false, false)
    else for (const r of inbox.data ?? []) voeg(r.bericht, !r.gelezen_op, r.gearchiveerd)
    let lijst = [...m.values()].filter((d) => map === 'uit' || (map === 'archief' ? d.gearchiveerd : !d.gearchiveerd))
    const t = zoek.trim().toLowerCase()
    if (t) lijst = lijst.filter((d) => `${d.laatste.onderwerp} ${d.laatste.inhoud} ${naam(basis.profiel.get(d.laatste.afzender_id))}`.toLowerCase().includes(t))
    return lijst.sort((a, b) => b.laatste.created_at.localeCompare(a.laatste.created_at))
  }, [inbox.data, verzonden.data, map, zoek, basis])

  const laden = map === 'uit' ? verzonden.isLoading : inbox.isLoading

  return (
    <>
      <div className={cn(draad && 'hidden md:block')}>
        <PaginaKop titel="Berichten" acties={<Knop onClick={() => setSchrijf({ aan: [] })}><PenSquare className="size-4" />Nieuw bericht</Knop>} />
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className={cn('min-w-0', draad && 'hidden md:block')}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segment<Map_> label="Map" waarde={map} kies={setMap} opties={[{ w: 'in', label: 'Postvak in' }, { w: 'uit', label: 'Verzonden' }, { w: 'archief', label: 'Archief' }]} />
          </div>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek in berichten" className="!h-10 pl-9" aria-label="Zoek in berichten" />
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {laden ? <div className="p-3"><Laden regels={4} /></div> : !draden.length ? (
              <Leeg icoon={<Inbox className="size-5" />} titel={zoek ? 'Niets gevonden' : map === 'archief' ? 'Archief is leeg' : 'Geen berichten'} />
            ) : draden.map((d) => {
              const van = basis.profiel.get(d.laatste.afzender_id)
              const actief = d.id === draad
              return (
                <Link key={d.id} to={`/berichten/${d.id}`} className={cn('flex gap-3 border-b border-line px-3.5 py-3 last:border-0', actief ? 'bg-bord-soft' : 'hover:bg-surface-2/60')}>
                  <Avatar p={van} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className={cn('min-w-0 flex-1 truncate text-sm', d.ongelezen ? 'font-semibold' : 'font-medium')}>{map === 'uit' ? 'Aan: ' + ontvangersTekst((verzonden.data ?? []).find((b) => b.id === d.laatste.id)?.ontvangers.map((o) => o.ontvanger_id) ?? [], basis.profiel) : naam(van)}</p>
                      <span className="shrink-0 text-xs text-muted">{relTijd(d.laatste.created_at)}</span>
                    </div>
                    <p className={cn('truncate text-sm', d.ongelezen ? 'font-semibold' : '')}>{d.laatste.onderwerp}{d.aantal > 1 && <span className="ml-1 text-xs font-normal text-muted">({d.aantal})</span>}</p>
                    <p className="truncate text-xs text-muted">{d.laatste.inhoud.replace(/\s+/g, ' ')}</p>
                  </div>
                  {d.ongelezen > 0 && <span className="mt-0.5 h-fit shrink-0 rounded-md bg-rood-soft px-1.5 py-0.5 text-[11px] font-semibold text-rood">Nieuw</span>}
                </Link>
              )
            })}
          </div>
        </div>
        <div className={cn('min-w-0', !draad && 'hidden md:block')}>
          {draad ? <DraadWeergave id={draad} onAntwoord={setSchrijf} /> : (
            <div className="flex h-full min-h-80 items-center justify-center rounded-2xl border border-dashed border-line">
              <Leeg icoon={<Inbox className="size-5" />} titel="Kies een bericht" tekst="Of druk op Ctrl K en typ een naam om meteen te schrijven." />
            </div>
          )}
        </div>
      </div>
      <Schrijven open={!!schrijf} start={schrijf} sluit={() => setSchrijf(null)} />
    </>
  )
}

function ontvangersTekst(ids: string[], profiel: Map<string, Profiel>) {
  if (!ids.length) return '–'
  const n = ids.map((i) => profiel.get(i)?.voornaam ?? '?')
  return n.length <= 2 ? n.join(', ') : `${n.slice(0, 2).join(', ')} +${n.length - 2}`
}

function DraadWeergave({ id, onAntwoord }: { id: string; onAntwoord: (s: { aan: string[]; onderwerp?: string; antwoordOp?: string }) => void }) {
  const { ik, basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const nav = useNavigate()
  const inbox = useInbox()
  const [antwoord, setAntwoord] = useState('')
  const [bezig, setBezig] = useState(false)
  const onder = useRef<HTMLDivElement>(null)
  const draad = useQuery({
    queryKey: ['draad', id],
    queryFn: async () => check(await supabase.from('berichten').select('*, ontvangers(ontvanger_id)').eq('draad_id', id).order('created_at')) as (Bericht & { ontvangers: { ontvanger_id: string }[] })[],
  })
  const mijnRijen = (inbox.data ?? []).filter((r) => r.bericht.draad_id === id)
  const gearchiveerd = mijnRijen.length > 0 && mijnRijen.every((r) => r.gearchiveerd)

  // Markeer als gelezen
  const gemarkeerd = useRef(new Set<string>())
  useEffect(() => {
    const ongelezen = mijnRijen.filter((r) => !r.gelezen_op && !gemarkeerd.current.has(r.bericht_id)).map((r) => r.bericht_id)
    if (!ongelezen.length) return
    ongelezen.forEach((b) => gemarkeerd.current.add(b))
    supabase.from('ontvangers').update({ gelezen_op: new Date().toISOString() }).eq('ontvanger_id', ik.id).in('bericht_id', ongelezen)
      .then(() => qc.invalidateQueries({ queryKey: ['inbox'] }))
  }, [mijnRijen, ik.id, qc])
  useEffect(() => { onder.current?.scrollIntoView({ block: 'end' }) }, [draad.data?.length])

  const lijst = draad.data ?? []
  const laatsteOntvangen = [...lijst].reverse().find((b) => b.afzender_id !== ik.id)
  const laatste = lijst[lijst.length - 1]
  const antwoordAan = laatsteOntvangen ? [laatsteOntvangen.afzender_id] : laatste ? laatste.ontvangers.map((o) => o.ontvanger_id) : []
  const onderwerp = lijst[0]?.onderwerp ?? ''

  const verstuur = async () => {
    if (!laatste) return
    if (!antwoord.trim()) return meld('Schrijf eerst een antwoord.', true)
    setBezig(true)
    try {
      check(await supabase.rpc('stuur_bericht', { p_ontvangers: antwoordAan, p_onderwerp: onderwerp.startsWith('Re:') ? onderwerp : `Re: ${onderwerp}`, p_inhoud: antwoord.trim(), p_antwoord_op: laatste.id }))
      setAntwoord('')
      await Promise.all([qc.invalidateQueries({ queryKey: ['draad', id] }), qc.invalidateQueries({ queryKey: ['verzonden'] })])
      meld('Antwoord verstuurd')
    } catch (e) { meld(`Niet verstuurd: ${(e as Error).message}. Je tekst blijft bewaard.`, true) } finally { setBezig(false) }
  }
  const archiveer = async () => {
    const res = await supabase.from('ontvangers').update({ gearchiveerd: !gearchiveerd }).eq('ontvanger_id', ik.id).in('bericht_id', mijnRijen.map((r) => r.bericht_id))
    if (res.error) return meld(res.error.message, true)
    await qc.invalidateQueries({ queryKey: ['inbox'] })
    meld(gearchiveerd ? 'Terug in postvak in' : 'Gearchiveerd')
    if (!gearchiveerd) nav('/berichten')
  }

  if (draad.isLoading) return <Laden regels={3} />
  if (!lijst.length) return <Leeg titel="Bericht niet gevonden" />
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5 md:px-5">
        <IconKnop label="Terug" onClick={() => nav('/berichten')} className="md:hidden"><ArrowLeft className="size-5" /></IconKnop>
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold md:text-lg">{onderwerp}</h2>
        {mijnRijen.length > 0 && <IconKnop label={gearchiveerd ? 'Uit archief halen' : 'Archiveren'} onClick={archiveer}>{gearchiveerd ? <ArchiveRestore className="size-5" /> : <Archive className="size-5" />}</IconKnop>}
      </div>
      <div className="space-y-5 px-4 py-4 md:px-5">
        {lijst.map((b) => {
          const van = basis.profiel.get(b.afzender_id)
          const mijn = b.afzender_id === ik.id
          return (
            <article key={b.id} className="opkomen">
              <header className="mb-2 flex items-center gap-2.5">
                <Avatar p={van} klein />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm"><b className="font-semibold">{mijn ? 'Jij' : naam(van)}</b> <span className="text-muted">· {van ? ROL_LABEL[van.rol] : ''}</span></p>
                  <p className="truncate text-xs text-muted">aan {ontvangersTekst(b.ontvangers.map((o) => o.ontvanger_id), basis.profiel)} · {fmt(new Date(b.created_at), "EEE d MMM 'om' HH:mm")}</p>
                </div>
              </header>
              <div className={cn('rounded-2xl px-4 py-3 leading-relaxed whitespace-pre-wrap', mijn ? 'bg-bord-soft' : 'bg-surface-2')}>{b.inhoud}</div>
            </article>
          )
        })}
        <div ref={onder} />
      </div>
      <div className="border-t border-line p-3 md:p-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs text-muted"><Reply className="size-3.5" />Antwoord aan {ontvangersTekst(antwoordAan, basis.profiel)}</p>
        <label htmlFor="antwoord" className="sr-only">Je antwoord</label>
        <Tekstvak id="antwoord" value={antwoord} onChange={(e) => setAntwoord(e.target.value)} placeholder="Schrijf een antwoord…" className="min-h-20"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !bezig) { e.preventDefault(); verstuur() } }} />
        <div className="mt-2 flex items-center justify-between gap-2">
          <button className="text-xs text-muted hover:text-ink" onClick={() => onAntwoord({ aan: antwoordAan, onderwerp: `Re: ${onderwerp}` })}>Uitgebreid antwoorden</button>
          <Knop onClick={verstuur} bezig={bezig} disabled={!antwoord.trim()}><Send className="size-4" />Versturen</Knop>
        </div>
      </div>
    </div>
  )
}

function Schrijven({ open, start, sluit }: { open: boolean; start: { aan: string[]; onderwerp?: string } | null; sluit: () => void }) {
  const { ik, rol, basis, doel, kinderen, beheert } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const nav = useNavigate()
  const [aan, setAan] = useState<string[]>([])
  const [zoek, setZoek] = useState('')
  const [onderwerp, setOnderwerp] = useState('')
  const [inhoud, setInhoud] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fouten, setFouten] = useState<{ aan?: string; onderwerp?: string; inhoud?: string }>({})
  const ouderKind = useQuery({
    queryKey: ['ouder_kind_alle'], enabled: open && beheert,
    queryFn: async () => check(await supabase.from('ouder_kind').select('*')) as { ouder_id: string; kind_id: string }[],
  })

  useEffect(() => { if (open) { setAan(start?.aan ?? []); setOnderwerp(start?.onderwerp ?? ''); setInhoud(''); setZoek(''); setFouten({}) } }, [open, start])

  const kandidaten = useMemo(() => basis.profielen.filter((p) => p.id !== ik.id && !(rol === 'leerling' && p.rol === 'ouder')), [basis.profielen, ik.id, rol])
  const groepen = useMemo(() => {
    const g: { label: string; ids: string[] }[] = []
    if (beheert) {
      const klassen = rol === 'admin' ? basis.klassen : basis.klassen.filter((k) => basis.lesgroepen.some((l) => l.klas_id === k.id && basis.geeftLes(l.id, ik.id)))
      for (const k of klassen) {
        const ll = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === k.id).map((p) => p.id)
        g.push({ label: `Leerlingen ${k.naam}`, ids: ll })
        const ouders = [...new Set((ouderKind.data ?? []).filter((o) => ll.includes(o.kind_id)).map((o) => o.ouder_id))]
        g.push({ label: `Ouders ${k.naam}`, ids: ouders })
      }
      if (rol === 'admin') {
        g.push({ label: 'Alle leerkrachten', ids: basis.profielen.filter((p) => p.rol === 'leerkracht').map((p) => p.id) })
        g.push({ label: 'Alle ouders', ids: basis.profielen.filter((p) => p.rol === 'ouder').map((p) => p.id) })
      }
    } else {
      const lkVanKlas = (klasId?: string | null) => [...new Set(basis.lesgroepen.filter((l) => l.klas_id === klasId).flatMap((l) => [...basis.lkVanLesgroep(l.id), ...basis.rooster.filter((s) => s.lesgroep_id === l.id).flatMap((s) => basis.lkVanSlot(s))]).map((k) => k.profiel_id).filter(Boolean))] as string[]
      const titularis = (klasId?: string | null) => (basis.titularissen.get(klasId ?? '') ?? []).map((id) => basis.leerkracht.get(id)?.profiel_id).filter(Boolean) as string[]
      if (rol === 'ouder') {
        // Per kind: de leerkrachten en de titularis van dat kind
        for (const k of kinderen) {
          g.push({ label: `Leerkrachten van ${k.voornaam}`, ids: lkVanKlas(k.klas_id) })
          g.push({ label: `Titularis van ${k.voornaam}`, ids: titularis(k.klas_id) })
        }
      } else {
        g.push({ label: 'Mijn leerkrachten', ids: lkVanKlas(doel?.klas_id) })
        g.push({ label: 'Mijn titularis', ids: titularis(doel?.klas_id) })
      }
    }
    return g.filter((x) => x.ids.length)
  }, [beheert, rol, basis, ik.id, doel, kinderen, ouderKind.data])

  const t = zoek.trim().toLowerCase()
  const suggesties = t ? kandidaten.filter((p) => !aan.includes(p.id) && `${naam(p)} ${basis.klas.get(p.klas_id ?? '')?.naam ?? ''} ${p.rol}`.toLowerCase().includes(t)).slice(0, 8) : []
  const voeg = (ids: string[]) => { setAan((a) => [...new Set([...a, ...ids])]); setZoek('') }

  const verstuur = async () => {
    const f: typeof fouten = {}
    if (!aan.length) f.aan = 'Kies minstens één ontvanger.'
    if (!onderwerp.trim()) f.onderwerp = 'Vul een onderwerp in.'
    if (!inhoud.trim()) f.inhoud = 'Schrijf een bericht.'
    setFouten(f)
    if (Object.keys(f).length) { meld('Nog niet verstuurd: vul de aangeduide velden in.', true); return }
    setBezig(true)
    try {
      const id = check(await supabase.rpc('stuur_bericht', { p_ontvangers: aan, p_onderwerp: onderwerp.trim(), p_inhoud: inhoud.trim() })) as string
      await qc.invalidateQueries({ queryKey: ['verzonden'] })
      meld(`Bericht verstuurd naar ${aan.length} ${aan.length === 1 ? 'persoon' : 'personen'}`)
      sluit()
      nav(`/berichten/${id}`)
    } catch (e) { meld(`Niet verstuurd: ${(e as Error).message}. Je tekst blijft bewaard.`, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel="Nieuw bericht" breed
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={verstuur} bezig={bezig}><Send className="size-4" />Versturen</Knop></>}>
      <div className="space-y-4">
        <div>
          <span id="aan-label" className="mb-1.5 block text-sm font-medium">Aan<span className="text-rood" aria-hidden> *</span></span>
          <div className={cn('rounded-xl border bg-surface p-1.5 focus-within:border-bord', fouten.aan ? 'border-rood' : 'border-veld')}>
            <div className="flex flex-wrap gap-1.5">
              {aan.slice(0, 12).map((id) => {
                const p = basis.profiel.get(id)
                return (
                  <span key={id} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface-2 pr-1 pl-2 text-sm">
                    {naam(p)}
                    <button type="button" onClick={() => setAan(aan.filter((x) => x !== id))} className="rounded p-0.5 text-muted hover:text-ink" aria-label={`${naam(p)} verwijderen`}><X className="size-3.5" /></button>
                  </span>
                )
              })}
              {aan.length > 12 && <span className="inline-flex h-8 items-center rounded-lg bg-surface-2 px-2 text-sm">+{aan.length - 12} anderen <button type="button" className="ml-1.5 text-muted" onClick={() => setAan([])}><X className="size-3.5" /></button></span>}
              <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={aan.length ? '' : 'Typ een naam of klas…'}
                onKeyDown={(e) => { if (e.key === 'Enter' && suggesties[0]) { e.preventDefault(); voeg([suggesties[0].id]) } if (e.key === 'Backspace' && !zoek && aan.length) setAan(aan.slice(0, -1)) }}
                className="h-8 min-w-32 flex-1 bg-transparent px-1.5 outline-none focus-visible:outline-none" aria-labelledby="aan-label" aria-describedby={fouten.aan ? 'aan-fout' : 'aan-hint'} aria-invalid={!!fouten.aan || undefined} />
            </div>
          </div>
          {fouten.aan ? <p id="aan-fout" className="mt-1 text-sm font-medium text-rood">{fouten.aan}</p> : <p id="aan-hint" className="mt-1 text-xs text-muted">{aan.length ? `${aan.length} ${aan.length === 1 ? 'ontvanger' : 'ontvangers'} gekozen` : 'Typ een naam of kies een groep hieronder.'}</p>}
        </div>
        {suggesties.length > 0 && (
          <ul className="-mt-2 overflow-hidden rounded-xl border border-line">
            {suggesties.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => voeg([p.id])} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                  <Avatar p={p} klein /><span className="flex-1 text-sm font-medium">{naam(p)}</span>
                  <span className="text-xs text-muted">{ROL_LABEL[p.rol]}{p.klas_id ? ` · ${basis.klas.get(p.klas_id)?.naam}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!t && groepen.length > 0 && (
          <div className="-mt-1 flex flex-wrap gap-1.5">
            {groepen.map((g) => (
              <button key={g.label} type="button" onClick={() => voeg(g.ids)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-sm hover:border-bord">
                <Users className="size-3.5 text-muted" />{g.label} <span className="text-muted num">{g.ids.length}</span>
              </button>
            ))}
          </div>
        )}
        <Veld label="Onderwerp" verplicht fout={fouten.onderwerp}><Invoer value={onderwerp} onChange={(e) => setOnderwerp(e.target.value)} maxLength={200} /></Veld>
        <Veld label="Bericht" verplicht fout={fouten.inhoud} hint="Sneltoets: Ctrl + Enter verstuurt (ook Cmd + Enter op een Mac).">
          <Tekstvak value={inhoud} onChange={(e) => setInhoud(e.target.value)} className="min-h-44" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !bezig) { e.preventDefault(); verstuur() } }} />
        </Veld>
      </div>
    </Venster>
  )
}
