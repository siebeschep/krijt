// Rollen en rechten van één school. Gebruikt in Krijt Beheer (de eigen school) en in het platform (elke school).
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Crown, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { ONDERDELEN, type Niveau, type Onderdeel, type Rechten } from '../lib/rechtenlijst'
import { check } from '../lib/fouten'
import type { Profiel } from '../lib/types'
import { cn, naam, startNieuw } from '../lib/utils'
import { Avatar, Invoer, Kaart, Knop, Laden, Leeg, Segment, Veld, Venster, Vinkje, useMeld } from './ui'

/** Iemand die een rol kan krijgen (leerkracht of personeel) of directie is */
export type Persoon = Pick<Profiel, 'id' | 'voornaam' | 'achternaam'> & { kleur?: string }
interface Bron { client: SupabaseClient; schoolId?: string }

type Rol = { id: string; naam: string; omschrijving: string | null; rechten: Rechten }
type Lid = { rol_id: string; profiel_id: string }
type Vorm = { id?: string; naam: string; omschrijving: string; rechten: Rechten; leden: string[] }

const SJABLONEN: { naam: string; omschrijving: string; rechten: Rechten }[] = [
  { naam: 'Secretariaat', omschrijving: 'Accounts en afwezigheden', rechten: { accounts: 'aanpassen', afwezigheden: 'aanpassen', leerkrachten: 'bekijken', klassen: 'bekijken' } },
  { naam: 'Planning', omschrijving: 'Rooster, vakanties, activiteiten en examens', rechten: { rooster: 'aanpassen', vakanties: 'aanpassen', activiteiten: 'aanpassen', examens: 'aanpassen', klassen: 'bekijken', leerkrachten: 'bekijken' } },
  { naam: 'Leerlingenbegeleiding', omschrijving: 'Afwezigheden en rapporten', rechten: { afwezigheden: 'aanpassen', rapporten: 'bekijken', lesonderwerpen: 'bekijken' } },
  { naam: 'Alles bekijken', omschrijving: 'Overal meekijken, niets aanpassen', rechten: Object.fromEntries(ONDERDELEN.map((o) => [o.id, 'bekijken'])) as Rechten },
]
const leeg = (): Vorm => ({ naam: '', omschrijving: '', rechten: {}, leden: [] })

function RechtLabels({ r }: { r: Rechten }) {
  const lijst = ONDERDELEN.filter((o) => r[o.id])
  if (!lijst.length) return <p className="text-sm text-muted">Nog geen rechten.</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {lijst.map((o) => (
        <li key={o.id} className={cn('rounded-md px-2 py-0.5 text-xs font-medium', r[o.id] === 'aanpassen' ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>
          {o.label}<span className="sr-only">: {r[o.id]}</span>{r[o.id] === 'bekijken' && <span aria-hidden> · bekijken</span>}
        </li>
      ))}
    </ul>
  )
}

export function RollenBeheer({ client, schoolId, personeel, directie, directieUitleg = 'Iemand directie maken doe je bij Accounts.' }: Bron & { personeel: Persoon[]; directie: Persoon[]; directieUitleg?: string }) {
  const sleutel = schoolId ?? 'eigen'
  const rollen = useQuery({ queryKey: ['beheerrollen', sleutel], queryFn: async () => {
    let q = client.from('beheerrollen').select('id,naam,omschrijving,rechten').order('naam')
    if (schoolId) q = q.eq('school_id', schoolId)
    return check(await q) as Rol[]
  } })
  const leden = useQuery({ queryKey: ['beheerrol_leden', sleutel], queryFn: async () => {
    let q = client.from('beheerrol_leden').select('rol_id,profiel_id')
    if (schoolId) q = q.eq('school_id', schoolId)
    return check(await q) as Lid[]
  } })
  const [vorm, setVorm] = useState<Vorm | null>(() => (startNieuw() ? leeg() : null))
  const persoon = new Map([...personeel, ...directie].map((p) => [p.id, p]))
  const ledenVan = (id: string) => (leden.data ?? []).filter((l) => l.rol_id === id).map((l) => persoon.get(l.profiel_id)).filter(Boolean)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">Geef personeel toegang tot een deel van Krijt Beheer. Per onderdeel kies je of ze het mogen <b className="text-ink">bekijken</b> of ook <b className="text-ink">aanpassen</b>. De directie mag altijd alles.</p>
        <Knop onClick={() => setVorm(leeg())}><Plus className="size-4" />Nieuwe rol</Knop>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Kaart titel={<span className="inline-flex items-center gap-2"><Crown className="size-4 text-bord" aria-hidden />Directie</span>}>
          <p className="mb-3 text-sm text-muted">Mag alles bekijken en aanpassen, ook rollen en rechten. {directieUitleg}</p>
          <ul className="flex flex-wrap gap-2">
            {directie.map((p) => <li key={p.id} className="inline-flex items-center gap-2 rounded-xl bg-surface-2 py-1 pr-3 pl-1 text-sm"><Avatar p={p as Profiel} klein />{naam(p)}</li>)}
            {!directie.length && <li className="text-sm text-muted">Nog geen directie.</li>}
          </ul>
        </Kaart>

        {rollen.isLoading || leden.isLoading ? <Kaart><Laden regels={4} /></Kaart> : (rollen.data ?? []).map((r) => {
          const l = ledenVan(r.id)
          return (
            <Kaart key={r.id} titel={<span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-bord" aria-hidden />{r.naam}</span>}
              actie={<Knop variant="rand" klein onClick={() => setVorm({ id: r.id, naam: r.naam, omschrijving: r.omschrijving ?? '', rechten: r.rechten ?? {}, leden: l.map((p) => p!.id) })} aria-label={`${r.naam} bewerken`}><Pencil className="size-4" />Bewerken</Knop>}>
              {r.omschrijving && <p className="mb-3 text-sm text-muted">{r.omschrijving}</p>}
              <RechtLabels r={r.rechten ?? {}} />
              <p className="mt-4 mb-1.5 text-sm font-medium">{l.length ? `${l.length} ${l.length === 1 ? 'persoon' : 'personen'}` : 'Nog niemand'}</p>
              {l.length > 0 && <ul className="flex flex-wrap gap-2">{l.map((p) => <li key={p!.id} className="inline-flex items-center gap-2 rounded-xl bg-surface-2 py-1 pr-3 pl-1 text-sm"><Avatar p={p as Profiel} klein />{naam(p)}</li>)}</ul>}
            </Kaart>
          )
        })}
        {!rollen.isLoading && !rollen.data?.length && (
          <Kaart><Leeg icoon={<ShieldCheck className="size-5" />} titel="Nog geen rollen" tekst="Maak een rol, bijvoorbeeld voor het secretariaat of wie het rooster opmaakt." /></Kaart>
        )}
      </div>

      {vorm && <RolVenster begin={vorm} sluit={() => setVorm(null)} client={client} schoolId={schoolId} personeel={personeel} />}
    </>
  )
}

function RolVenster({ begin, sluit, client, schoolId, personeel: alle }: Bron & { begin: Vorm; sluit: () => void; personeel: Persoon[] }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState<Vorm>(begin)
  const [zoek, setZoek] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [wis, setWis] = useState(false)
  const personeel = useMemo(() => [...alle].sort((a, b) => naam(a).localeCompare(naam(b))), [alle])
  const gefilterd = personeel.filter((p) => !zoek.trim() || naam(p).toLowerCase().includes(zoek.trim().toLowerCase()))
  const zet = (o: Onderdeel, n: Niveau | 'geen') => {
    const r = { ...f.rechten }
    if (n === 'geen') delete r[o]; else r[o] = n
    setF({ ...f, rechten: r })
  }
  const ververs = () => Promise.all([qc.invalidateQueries({ queryKey: ['beheerrollen'] }), qc.invalidateQueries({ queryKey: ['beheerrol_leden'] }), qc.invalidateQueries({ queryKey: ['platform'] })])
  const extra = schoolId ? { school_id: schoolId } : {}

  const bewaar = async () => {
    if (!f.naam.trim()) return setFout('Geef de rol een naam.')
    if (!Object.keys(f.rechten).length) return setFout('Kies minstens één onderdeel.')
    setFout(''); setBezig(true)
    try {
      const rij = { naam: f.naam.trim(), omschrijving: f.omschrijving.trim() || null, rechten: f.rechten }
      const id = f.id
        ? (check(await client.from('beheerrollen').update(rij).eq('id', f.id)), f.id)
        : (check(await client.from('beheerrollen').insert({ ...rij, ...extra }).select('id').single()) as { id: string }).id
      const nu = (check(await client.from('beheerrol_leden').select('profiel_id').eq('rol_id', id)) as { profiel_id: string }[]).map((x) => x.profiel_id)
      const weg = nu.filter((x) => !f.leden.includes(x))
      const bij = f.leden.filter((x) => !nu.includes(x))
      if (weg.length) check(await client.from('beheerrol_leden').delete().eq('rol_id', id).in('profiel_id', weg))
      if (bij.length) check(await client.from('beheerrol_leden').insert(bij.map((p) => ({ rol_id: id, profiel_id: p, ...extra }))))
      await ververs()
      meld(`Rol ${rij.naam} opgeslagen`)
      sluit()
    } catch (e) {
      const m = (e as Error).message
      setFout(/duplicate|unique/i.test(m) ? 'Er is al een rol met die naam.' : m)
    } finally { setBezig(false) }
  }
  const verwijder = async () => {
    setBezig(true)
    try { check(await client.from('beheerrollen').delete().eq('id', f.id!)); await ververs(); meld(`Rol ${f.naam} verwijderd`); sluit() }
    catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <>
      <Venster open={!wis} sluit={sluit} titel={f.id ? `${begin.naam} bewerken` : 'Nieuwe rol'} breed
        voet={<>
          {f.id && <Knop variant="kaal" className="mr-auto px-3 text-rood" onClick={() => setWis(true)}><Trash2 className="size-4" />Verwijderen</Knop>}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={bewaar} bezig={bezig}>Opslaan</Knop>
        </>}>
        <div className="space-y-5">
          {!f.id && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Vertrek van een voorbeeld</p>
              <div className="flex flex-wrap gap-1.5">
                {SJABLONEN.map((s) => (
                  <button key={s.naam} type="button" onClick={() => setF({ ...f, naam: s.naam, omschrijving: s.omschrijving, rechten: { ...s.rechten } })}
                    className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium', f.naam === s.naam ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface hover:border-bord')}>{s.naam}</button>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Veld label="Naam" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} maxLength={60} placeholder="bv. Secretariaat" /></Veld>
            <Veld label="Omschrijving"><Invoer value={f.omschrijving} onChange={(e) => setF({ ...f, omschrijving: e.target.value })} maxLength={200} placeholder="Kort: waarvoor dient deze rol?" /></Veld>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Rechten</legend>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {ONDERDELEN.map((o) => (
                <li key={o.id} className="grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_288px] sm:items-center sm:gap-4">
                  <span className="min-w-0">
                    <span className="block font-medium">{o.label}</span>
                    <span className="block text-xs text-muted">{o.uitleg}</span>
                  </span>
                  <div className="min-w-0">
                    <Segment<Niveau | 'geen'> raster className="sm:!grid" label={`Recht voor ${o.label}`} waarde={f.rechten[o.id] ?? 'geen'} kies={(n) => zet(o.id, n)}
                      opties={[{ w: 'geen', label: 'Geen' }, { w: 'bekijken', label: 'Bekijken' }, { w: 'aanpassen', label: 'Aanpassen' }]} />
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Wie heeft deze rol? <span className="font-normal text-muted">({f.leden.length})</span></legend>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een leerkracht of personeelslid" aria-label="Personeel zoeken" className="pl-9" />
            </div>
            <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {gefilterd.map((p) => {
                const aan = f.leden.includes(p.id)
                return (
                  <li key={p.id} className="flex min-h-12 items-center gap-3 px-3">
                    <Avatar p={p as Profiel} klein />
                    <span className="min-w-0 flex-1 truncate">{naam(p)}</span>
                    <Vinkje aan={aan} label={`${naam(p)} ${aan ? 'weghalen uit' : 'toevoegen aan'} deze rol`} onClick={() => setF({ ...f, leden: aan ? f.leden.filter((x) => x !== p.id) : [...f.leden, p.id] })} />
                  </li>
                )
              })}
              {!gefilterd.length && <li className="px-3 py-3 text-sm text-muted">Niemand gevonden. Enkel leerkrachten en personeel met een account kunnen een rol krijgen.</li>}
            </ul>
          </fieldset>
          {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
        </div>
      </Venster>
      <Venster open={wis} sluit={() => setWis(false)} titel="Rol verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder} bezig={bezig}>Verwijderen</Knop></>}>
        <p>Wie de rol {f.naam} heeft, verliest meteen die rechten. Accounts blijven bestaan.</p>
      </Venster>
    </>
  )
}
