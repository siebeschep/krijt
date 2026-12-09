import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Pin, PinOff, Plus, Search, Trash2, UserPlus } from 'lucide-react'
import { lkNaam, lkNamen, useMij, usePrikbord } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Profiel, Rol } from '../lib/types'
import { cn, naam, opsomming, relTijd, ROL_LABEL, ROL_MEERVOUD } from '../lib/utils'
import { RoosterBeheer } from './RoosterBeheer'
import { LeerkrachtKiezer } from '../components/Rooster'
import { Avatar, Invoer, Kaart, Keuze, Knop, Laden, PaginaKop, Segment, Tekstvak, VakBlok, Veld, Venster, useMeld } from '../components/ui'

async function gebruikersApi(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('gebruikers', { body })
  if (error) {
    let msg = error.message
    try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg } catch { /* */ }
    throw new Error(msg)
  }
  return data
}
const ROLLEN: Rol[] = ['leerling', 'leerkracht', 'ouder', 'admin']
const wachtwoordVoorstel = () => {
  const w = ['krijt', 'bord', 'pen', 'les', 'map', 'boek', 'quiz', 'atlas', 'gom', 'passer']
  return `${w[Math.floor(Math.random() * w.length)]}-${w[Math.floor(Math.random() * w.length)]}-${Math.floor(100 + Math.random() * 900)}`
}

export function Beheer() {
  const [tab, setTab] = useState<'mensen' | 'leerkrachten' | 'rooster' | 'klassen' | 'prikbord'>(() => (location.hash === '#rooster' ? 'rooster' : 'mensen'))
  return (
    <>
      <PaginaKop titel="Beheer" sub="Accounts, lessenrooster, klassen, vakken en het prikbord van de school." />
      <div className="mb-4"><Segment<'mensen' | 'leerkrachten' | 'rooster' | 'klassen' | 'prikbord'> className="flex-wrap" label="Onderdeel van beheer" waarde={tab} kies={setTab} opties={[{ w: 'mensen', label: 'Accounts' }, { w: 'leerkrachten', label: 'Leerkrachten' }, { w: 'rooster', label: 'Lessenrooster' }, { w: 'klassen', label: 'Klassen en vakken' }, { w: 'prikbord', label: 'Prikbord' }]} /></div>
      {tab === 'mensen' && <Gebruikers />}
      {tab === 'leerkrachten' && <Leerkrachten />}
      {tab === 'rooster' && <RoosterBeheer />}
      {tab === 'klassen' && <Klassen />}
      {tab === 'prikbord' && <PrikbordBeheer />}
    </>
  )
}

/* ───────── Gebruikers ───────── */
function Gebruikers() {
  const { basis, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [zoek, setZoek] = useState('')
  const [rol, setRol] = useState<'alle' | Rol>('alle')
  const [bewerk, setBewerk] = useState<Profiel | 'nieuw' | null>(null)
  const [wis, setWis] = useState<Profiel | null>(null)
  const emails = useQuery({ queryKey: ['emails'], queryFn: async () => (await gebruikersApi({ actie: 'emails' })).emails as Record<string, string>, staleTime: 60_000 })
  const kinderen = useQuery({ queryKey: ['ouder_kind_alle'], queryFn: async () => check(await supabase.from('ouder_kind').select('*')) as { ouder_id: string; kind_id: string }[] })

  const lijst = useMemo(() => {
    const t = zoek.trim().toLowerCase()
    return basis.profielen.filter((p) => (rol === 'alle' || p.rol === rol) &&
      (!t || `${naam(p)} ${emails.data?.[p.id] ?? ''} ${basis.klas.get(p.klas_id ?? '')?.naam ?? ''}`.toLowerCase().includes(t)))
  }, [basis, zoek, rol, emails.data])

  const verwijder = async () => {
    if (!wis) return
    try {
      await gebruikersApi({ actie: 'wis', id: wis.id })
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld(`${naam(wis)} verwijderd`)
    } catch (e) { meld((e as Error).message, true) }
    setWis(null)
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op naam, e-mail of klas" aria-label="Gebruikers zoeken" className="!h-10 pl-9" />
        </div>
        <div><Segment<'alle' | Rol> className="flex-wrap" label="Filter op rol" waarde={rol} kies={setRol} opties={[{ w: 'alle', label: 'Iedereen' }, ...ROLLEN.map((r) => ({ w: r, label: ROL_LABEL[r] }))]} /></div>
        <Knop onClick={() => setBewerk('nieuw')}><UserPlus className="size-4" />Nieuw</Knop>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="hidden border-b border-line text-left text-muted md:table-header-group">
            <tr><th className="px-4 py-2.5 font-medium">Naam</th><th className="px-3 font-medium">Rol</th><th className="px-3 font-medium">Klas / kinderen</th><th className="px-3 font-medium">E-mail</th><th /></tr>
          </thead>
          <tbody>
            {lijst.map((p) => {
              const kids = (kinderen.data ?? []).filter((k) => k.ouder_id === p.id).map((k) => basis.profiel.get(k.kind_id)?.voornaam).filter(Boolean)
              return (
                <tr key={p.id} className="flex flex-wrap items-center gap-x-3 border-b border-line px-4 py-2.5 last:border-0 md:table-row md:px-0">
                  <td className="flex min-w-0 flex-1 items-center gap-2.5 md:px-4 md:py-2"><Avatar p={p} klein /><span className="font-medium break-words">{naam(p)}</span></td>
                  <td className="text-muted md:px-3">{ROL_LABEL[p.rol]}</td>
                  <td className="text-muted md:px-3">{p.rol === 'ouder' ? kids.join(', ') : basis.klas.get(p.klas_id ?? '')?.naam ?? ''}</td>
                  <td className="w-full truncate text-xs text-muted md:w-auto md:px-3 md:text-sm">{emails.data?.[p.id] ?? ''}</td>
                  <td className="ml-auto whitespace-nowrap md:px-3 md:text-right">
                    <Knop variant="kaal" klein onClick={() => setBewerk(p)}>Bewerken</Knop>
                    {p.id !== ik.id ? <Knop variant="kaal" klein onClick={() => setWis(p)} aria-label={`${naam(p)} verwijderen`}><Trash2 className="size-4 text-muted" /></Knop> : <span className="inline-block w-10" />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!lijst.length && <p className="p-6 text-center text-muted">Niemand gevonden.</p>}
      </div>
      <p className="mt-2 text-xs text-muted">{lijst.length} van {basis.profielen.length} gebruikers</p>

      <GebruikerFormulier open={!!bewerk} profiel={bewerk === 'nieuw' ? null : bewerk} sluit={() => setBewerk(null)}
        email={bewerk && bewerk !== 'nieuw' ? emails.data?.[bewerk.id] : undefined}
        kinderen={bewerk && bewerk !== 'nieuw' ? (kinderen.data ?? []).filter((k) => k.ouder_id === bewerk.id).map((k) => k.kind_id) : []} />
      <Venster open={!!wis} sluit={() => setWis(null)} titel="Gebruiker verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Definitief verwijderen</Knop></>}>
        <p>{naam(wis)} verliest meteen toegang. Punten, berichten en taakstatus van deze persoon worden ook verwijderd.</p>
      </Venster>
    </>
  )
}

function GebruikerFormulier({ open, profiel, sluit, email, kinderen }: { open: boolean; profiel: Profiel | null; sluit: () => void; email?: string; kinderen: string[] }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ voornaam: '', achternaam: '', email: '', rol: 'leerling' as Rol, klas_id: '', wachtwoord: '', kinderen: [] as string[] })
  const [bezig, setBezig] = useState(false)
  const [kindZoek, setKindZoek] = useState('')

  useEffect(() => {
    if (!open) return
    setKindZoek('')
    setF(profiel
      ? { voornaam: profiel.voornaam, achternaam: profiel.achternaam, email: email ?? '', rol: profiel.rol, klas_id: profiel.klas_id ?? '', wachtwoord: '', kinderen }
      : { voornaam: '', achternaam: '', email: '', rol: 'leerling', klas_id: basis.klassen[0]?.id ?? '', wachtwoord: wachtwoordVoorstel(), kinderen: [] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profiel])

  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && !f.kinderen.includes(p.id) && (!kindZoek || naam(p).toLowerCase().includes(kindZoek.toLowerCase()))).slice(0, 6)

  const bewaar = async () => {
    setBezig(true)
    try {
      if (profiel) {
        await gebruikersApi({ actie: 'wijzig', id: profiel.id, voornaam: f.voornaam, achternaam: f.achternaam, rol: f.rol, klas_id: f.klas_id, wachtwoord: f.wachtwoord || undefined, kinderen: f.rol === 'ouder' ? f.kinderen : undefined, email: f.email.trim() !== (email ?? '') ? f.email.trim() : undefined })
        meld(`${f.voornaam} ${f.achternaam} opgeslagen`)
      } else {
        await gebruikersApi({ actie: 'maak', ...f })
        meld(`Account voor ${f.voornaam} gemaakt. Geef het wachtwoord veilig door.`)
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['basis'] }), qc.invalidateQueries({ queryKey: ['emails'] }), qc.invalidateQueries({ queryKey: ['ouder_kind_alle'] })])
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel={profiel ? `${naam(profiel)} bewerken` : 'Nieuwe gebruiker'}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={bewaar} bezig={bezig}>{profiel ? 'Opslaan' : 'Account maken'}</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Voornaam"><Invoer value={f.voornaam} onChange={(e) => setF({ ...f, voornaam: e.target.value })} required /></Veld>
          <Veld label="Achternaam"><Invoer value={f.achternaam} onChange={(e) => setF({ ...f, achternaam: e.target.value })} required /></Veld>
        </div>
        <Veld label="E-mailadres" verplicht hint={profiel ? 'Dit is ook de gebruikersnaam om aan te melden.' : undefined}>
          <Invoer type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        </Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Rol">
            <Keuze value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value as Rol })}>
              {ROLLEN.map((r) => <option key={r} value={r}>{ROL_LABEL[r]}</option>)}
            </Keuze>
          </Veld>
          {f.rol === 'leerling' && (
            <Veld label="Klas">
              <Keuze value={f.klas_id} onChange={(e) => setF({ ...f, klas_id: e.target.value })}>
                {basis.klassen.map((k) => <option key={k.id} value={k.id}>{k.naam}</option>)}
              </Keuze>
            </Veld>
          )}
        </div>
        {f.rol === 'ouder' && (
          <Veld label="Kinderen">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {f.kinderen.map((id) => (
                <button type="button" key={id} onClick={() => setF({ ...f, kinderen: f.kinderen.filter((x) => x !== id) })} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 text-sm">
                  {naam(basis.profiel.get(id))} ×
                </button>
              ))}
            </div>
            <Invoer value={kindZoek} onChange={(e) => setKindZoek(e.target.value)} placeholder="Zoek een leerling…" />
            {kindZoek && (
              <ul className="mt-1 overflow-hidden rounded-xl border border-line">
                {leerlingen.map((p) => (
                  <li key={p.id}><button type="button" onClick={() => { setF({ ...f, kinderen: [...f.kinderen, p.id] }); setKindZoek('') }} className="w-full px-3 py-2 text-left text-sm hover:bg-surface-2">{naam(p)} <span className="text-muted">· {basis.klas.get(p.klas_id ?? '')?.naam}</span></button></li>
                ))}
              </ul>
            )}
          </Veld>
        )}
        <Veld label={profiel ? 'Nieuw wachtwoord (optioneel)' : 'Wachtwoord'} hint="Minstens 8 tekens. Geef het door aan de gebruiker.">
          <div className="flex gap-2">
            <Invoer value={f.wachtwoord} onChange={(e) => setF({ ...f, wachtwoord: e.target.value })} placeholder={profiel ? 'Laat leeg om te behouden' : ''} />
            <Knop type="button" variant="rand" onClick={() => setF({ ...f, wachtwoord: wachtwoordVoorstel() })} aria-label="Wachtwoord voorstellen"><KeyRound className="size-4" /></Knop>
          </div>
        </Veld>
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ───────── Leerkrachten (met of zonder account) ───────── */
function Leerkrachten() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const emails = useQuery({ queryKey: ['leerkracht-emails'], queryFn: async () => Object.fromEntries((check(await supabase.rpc('leerkracht_emails')) as { id: string; email: string | null }[]).map((r) => [r.id, r.email ?? ''])) as Record<string, string> })
  const [bewerk, setBewerk] = useState<{ id?: string; voornaam: string; achternaam: string; email: string } | null>(null)
  const [wis, setWis] = useState<{ id: string; naam: string } | null>(null)
  const [fout, setFout] = useState('')
  const [zoek, setZoek] = useState('')
  const ververs = () => Promise.all([qc.invalidateQueries({ queryKey: ['basis'] }), qc.invalidateQueries({ queryKey: ['leerkracht-emails'] })])
  const vakkenVan = (id: string) => {
    const l = new Set<string>()
    for (const [lg, ids] of basis.lesgroepLk) if (ids.includes(id)) l.add(`${basis.vakVan(lg)?.naam} ${basis.klas.get(basis.lesgroep.get(lg)?.klas_id ?? '')?.naam ?? ''}`.trim())
    for (const [rid, ids] of basis.slotLk) if (ids.includes(id)) { const s = basis.rooster.find((r) => r.id === rid); if (s) l.add(`${basis.vakVan(s.lesgroep_id)?.naam} (enkele uren)`) }
    return [...l]
  }
  const t = zoek.trim().toLowerCase()
  const lijst = basis.leerkrachten.filter((k) => !t || `${lkNaam(k)} ${emails.data?.[k.id] ?? ''}`.toLowerCase().includes(t))

  const bewaar = async () => {
    if (!bewerk) return
    if (!bewerk.voornaam.trim()) return setFout('Vul minstens een voornaam in.')
    const email = bewerk.email.trim().toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setFout('Dat is geen geldig e-mailadres.')
    setFout('')
    try {
      const rij = { voornaam: bewerk.voornaam.trim(), achternaam: bewerk.achternaam.trim(), email: email || null }
      if (bewerk.id) check(await supabase.from('leerkrachten').update(rij).eq('id', bewerk.id))
      else check(await supabase.from('leerkrachten').insert(rij))
      await ververs()
      meld(`${rij.voornaam} ${rij.achternaam} opgeslagen`)
      setBewerk(null)
    } catch (e) { setFout(/duplicate|unique/i.test((e as Error).message) ? 'Dit e-mailadres hoort al bij een andere leerkracht.' : (e as Error).message) }
  }
  const verwijder = async () => {
    if (!wis) return
    try { check(await supabase.from('leerkrachten').delete().eq('id', wis.id)); await ververs(); meld(`${wis.naam} verwijderd`) } catch (e) { meld((e as Error).message, true) }
    setWis(null)
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een leerkracht" aria-label="Leerkrachten zoeken" className="!h-10 pl-9" />
        </div>
        <Knop onClick={() => { setFout(''); setBewerk({ voornaam: '', achternaam: '', email: '' }) }}><Plus className="size-4" />Leerkracht</Knop>
      </div>
      <p className="mb-3 text-sm text-muted">Leerkrachten hebben geen account nodig om aan vakken of lesuren gekoppeld te worden. Vul je een e-mailadres in, dan wordt een latere account met hetzelfde adres vanzelf gekoppeld.</p>
      <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
        {lijst.map((k) => {
          const vakken = vakkenVan(k.id)
          return (
            <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{lkNaam(k)}</span>
                <span className="block text-xs text-muted break-words">{vakken.length ? vakken.join(' · ') : 'Nog aan geen vak gekoppeld'}</span>
              </span>
              <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', k.profiel_id ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>{k.profiel_id ? 'Account gekoppeld' : 'Geen account'}</span>
              <span className="w-full truncate text-xs text-muted sm:w-48">{emails.data?.[k.id] || '–'}</span>
              <span className="whitespace-nowrap">
                <Knop variant="kaal" klein onClick={() => { setFout(''); setBewerk({ id: k.id, voornaam: k.voornaam, achternaam: k.achternaam, email: emails.data?.[k.id] ?? '' }) }}>Bewerken</Knop>
                <Knop variant="kaal" klein aria-label={`${lkNaam(k)} verwijderen`} onClick={() => setWis({ id: k.id, naam: lkNaam(k) })}><Trash2 className="size-4 text-muted" /></Knop>
              </span>
            </li>
          )
        })}
        {!lijst.length && <li className="p-6 text-center text-muted">{basis.leerkrachten.length ? 'Niemand gevonden.' : 'Nog geen leerkrachten.'}</li>}
      </ul>

      <Venster open={!!bewerk} sluit={() => setBewerk(null)} titel={bewerk?.id ? 'Leerkracht bewerken' : 'Nieuwe leerkracht'}
        voet={<><Knop variant="rand" onClick={() => setBewerk(null)}>Annuleren</Knop><Knop onClick={bewaar}>Opslaan</Knop></>}>
        {bewerk && (
          <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Veld label="Voornaam" verplicht fout={fout && !bewerk.voornaam.trim() ? fout : undefined}><Invoer value={bewerk.voornaam} onChange={(e) => setBewerk({ ...bewerk, voornaam: e.target.value })} /></Veld>
              <Veld label="Achternaam"><Invoer value={bewerk.achternaam} onChange={(e) => setBewerk({ ...bewerk, achternaam: e.target.value })} /></Veld>
            </div>
            <Veld label="E-mailadres (optioneel)" fout={fout && bewerk.voornaam.trim() ? fout : undefined} hint="Enkel de directie ziet dit. Wordt gebruikt om een latere account automatisch te koppelen.">
              <Invoer type="email" value={bewerk.email} onChange={(e) => setBewerk({ ...bewerk, email: e.target.value })} />
            </Veld>
            <button type="submit" hidden />
          </form>
        )}
      </Venster>
      <Venster open={!!wis} sluit={() => setWis(null)} titel="Leerkracht verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
        <p>{wis?.naam} wordt van alle vakken en lesuren gehaald. Een gekoppelde account blijft bestaan.</p>
      </Venster>
    </>
  )
}

/* ───────── Klassen, vakken, lesgroepen ───────── */
function Klassen() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [klasId, setKlasId] = useState(basis.klassen[0]?.id ?? '')
  const [venster, setVenster] = useState<'klas' | 'vak' | 'lesgroep' | null>(null)
  const [f, setF] = useState({ naam: '', richting: '', kort: '', kleur: '#2563eb', vak_id: '', lks: [] as string[] })
  const groepen = basis.lesgroepen.filter((l) => l.klas_id === klasId).sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
  const ververs = () => qc.invalidateQueries({ queryKey: ['basis'] })

  const doe = async (fn: () => PromiseLike<{ error: { message: string } | null; data: unknown }>, ok: string) => {
    try { check(await fn()); await ververs(); meld(ok); setVenster(null) } catch (e) { meld((e as Error).message, true) }
  }
  const zetLeerkrachten = async (lg: string, nieuw: string[]) => {
    const oud = basis.lesgroepLk.get(lg) ?? []
    const weg = oud.filter((x) => !nieuw.includes(x))
    const bij = nieuw.filter((x) => !oud.includes(x))
    try {
      if (weg.length) check(await supabase.from('lesgroep_leerkrachten').delete().eq('lesgroep_id', lg).in('leerkracht_id', weg))
      if (bij.length) check(await supabase.from('lesgroep_leerkrachten').insert(bij.map((k) => ({ lesgroep_id: lg, leerkracht_id: k }))))
      await ververs()
      meld(bij.length ? `${lkNaam(basis.leerkracht.get(bij[0]))} toegevoegd aan ${basis.vakVan(lg)?.naam}` : `${lkNaam(basis.leerkracht.get(weg[0]))} weggehaald bij ${basis.vakVan(lg)?.naam}`)
    } catch (e) { meld((e as Error).message, true) }
  }
  const voegVakToe = async () => {
    try {
      const lg = (check(await supabase.from('lesgroepen').insert({ klas_id: klasId, vak_id: f.vak_id }).select('id').single()) as { id: string }).id
      if (f.lks.length) check(await supabase.from('lesgroep_leerkrachten').insert(f.lks.map((k) => ({ lesgroep_id: lg, leerkracht_id: k }))))
      await ververs(); meld('Vak gekoppeld'); setVenster(null)
    } catch (e) { meld((e as Error).message, true) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <Kaart titel="Klassen" actie={<Knop klein variant="zacht" onClick={() => { setF({ ...f, naam: '', richting: '' }); setVenster('klas') }}><Plus className="size-4" />Klas</Knop>}>
        <ul className="-mx-2">
          {basis.klassen.map((k) => (
            <li key={k.id}>
              <button onClick={() => setKlasId(k.id)} className={cn('flex w-full items-center justify-between rounded-xl px-2 py-2 text-left', klasId === k.id ? 'bg-bord-soft text-bord' : 'hover:bg-surface-2')}>
                <span><span className="block font-medium">{k.naam}</span><span className="block text-xs text-muted">{k.richting}</span></span>
                <span className="text-xs text-muted num">{basis.profielen.filter((p) => p.klas_id === k.id).length} lln</span>
              </button>
            </li>
          ))}
        </ul>
      </Kaart>
      <Kaart titel={`Vakken in ${basis.klas.get(klasId)?.naam ?? ''}`}
        actie={<div className="flex gap-2"><Knop klein variant="rand" onClick={() => { setF({ ...f, naam: '', kort: '' }); setVenster('vak') }}>Nieuw vak</Knop><Knop klein variant="zacht" onClick={() => { setF({ ...f, vak_id: basis.vakken.find((v) => !groepen.some((g) => g.vak_id === v.id))?.id ?? '', lks: [] }); setVenster('lesgroep') }}><Plus className="size-4" />Vak toevoegen</Knop></div>}>
        <ul>
          {groepen.map((l) => {
            const vak = basis.vak.get(l.vak_id)
            const uren = basis.rooster.filter((r) => r.lesgroep_id === l.id).length
            return (
              <li key={l.id} className="grid gap-2 border-b border-line py-3 last:border-0 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-start">
                <span className="flex min-w-0 items-center gap-3">
                  <VakBlok vak={vak} />
                  <span className="min-w-0"><span className="block font-medium break-words">{vak?.naam}</span><span className="text-xs text-muted">{uren} {uren === 1 ? "lesuur" : "lesuren"} per week</span></span>
                </span>
                <LeerkrachtKiezer gekozen={basis.lesgroepLk.get(l.id) ?? []} zet={(n) => zetLeerkrachten(l.id, n)} label={`Leerkracht toevoegen aan ${vak?.naam}`} />
              </li>
            )
          })}
        </ul>
        {!groepen.length && <p className="py-4 text-center text-sm text-muted">Nog geen vakken in deze klas.</p>}
        <p className="mt-3 text-xs text-muted">Deze leerkrachten gelden voor alle uren van het vak. Voor één lesuur andere leerkrachten kiezen doe je bij Lessenrooster.</p>
      </Kaart>

      <Venster open={venster === 'klas'} sluit={() => setVenster(null)} titel="Nieuwe klas"
        voet={<Knop onClick={() => doe(() => supabase.from('klassen').insert({ naam: f.naam.trim(), richting: f.richting.trim() || null }), 'Klas toegevoegd')}>Toevoegen</Knop>}>
        <div className="space-y-4">
          <Veld label="Naam"><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value.toUpperCase() })} placeholder="Bv. 4LAT" /></Veld>
          <Veld label="Richting"><Invoer value={f.richting} onChange={(e) => setF({ ...f, richting: e.target.value })} placeholder="Bv. Latijn" /></Veld>
        </div>
      </Venster>
      <Venster open={venster === 'vak'} sluit={() => setVenster(null)} titel="Nieuw vak"
        voet={<Knop onClick={() => doe(() => supabase.from('vakken').insert({ naam: f.naam.trim(), kort: f.kort.trim().toUpperCase() || f.naam.slice(0, 3).toUpperCase(), kleur: f.kleur }), 'Vak toegevoegd')}>Toevoegen</Knop>}>
        <div className="grid grid-cols-[1fr_90px_70px] gap-3">
          <Veld label="Naam"><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} placeholder="Bv. Latijn" /></Veld>
          <Veld label="Afkorting"><Invoer value={f.kort} maxLength={4} onChange={(e) => setF({ ...f, kort: e.target.value })} placeholder="LAT" /></Veld>
          <Veld label="Kleur"><Invoer type="color" value={f.kleur} onChange={(e) => setF({ ...f, kleur: e.target.value })} className="p-1" /></Veld>
        </div>
      </Venster>
      <Venster open={venster === 'lesgroep'} sluit={() => setVenster(null)} titel={`Vak toevoegen aan ${basis.klas.get(klasId)?.naam ?? ''}`}
        voet={<Knop onClick={voegVakToe} disabled={!f.vak_id}>Toevoegen</Knop>}>
        <div className="space-y-4">
          <Veld label="Vak"><Keuze value={f.vak_id} onChange={(e) => setF({ ...f, vak_id: e.target.value })}>{basis.vakken.filter((v) => !groepen.some((g) => g.vak_id === v.id)).map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}</Keuze></Veld>
          <div><p className="mb-1.5 text-sm font-medium">Leerkrachten (mag later)</p><LeerkrachtKiezer gekozen={f.lks} zet={(lks) => setF({ ...f, lks })} label="Leerkracht kiezen" /></div>
        </div>
      </Venster>
    </div>
  )
}

/* ───────── Prikbord ───────── */
function PrikbordBeheer() {
  const prik = usePrikbord()
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ titel: '', inhoud: '', doelgroep: ['leerling', 'leerkracht', 'ouder', 'admin'] as Rol[], vastgepind: false })
  const [wisPost, setWisPost] = useState<{ id: string; titel: string } | null>(null)
  const [fout, setFout] = useState('')
  const ververs = () => qc.invalidateQueries({ queryKey: ['prikbord'] })

  const plaats = async () => {
    if (!f.titel.trim() || !f.inhoud.trim()) return setFout(!f.titel.trim() ? 'Vul een titel in.' : 'Vul een tekst in.')
    setFout('')
    try {
      check(await supabase.from('prikbord').insert({ ...f, titel: f.titel.trim(), inhoud: f.inhoud.trim(), doelgroep: [...new Set([...f.doelgroep, 'admin'])] }))
      setF({ ...f, titel: '', inhoud: '', vastgepind: false })
      await ververs()
      meld(`Op het prikbord gezet voor ${opsomming(f.doelgroep.filter((r) => r !== 'admin').map((r) => ROL_MEERVOUD[r]))}`)
    } catch (e) { meld((e as Error).message, true) }
  }
  const actie = async (fn: () => PromiseLike<{ error: { message: string } | null; data: unknown }>) => {
    try { check(await fn()); await ververs() } catch (e) { meld((e as Error).message, true) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Kaart titel="Nieuw bericht op het prikbord">
        <div className="space-y-4">
          <Veld label="Titel" verplicht fout={fout === 'Vul een titel in.' ? fout : undefined}><Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} /></Veld>
          <Veld label="Tekst" verplicht fout={fout === 'Vul een tekst in.' ? fout : undefined}><Tekstvak value={f.inhoud} onChange={(e) => setF({ ...f, inhoud: e.target.value })} /></Veld>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Wie mag dit zien?</legend>
            <div className="flex flex-wrap gap-1.5">
              {(['leerling', 'ouder', 'leerkracht'] as Rol[]).map((r) => {
                const aan = f.doelgroep.includes(r)
                return (
                  <button key={r} type="button" aria-pressed={aan} onClick={() => setF({ ...f, doelgroep: aan ? f.doelgroep.filter((x) => x !== r) : [...f.doelgroep, r] })}
                    className={cn('h-9 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line text-muted')}>
                    {ROL_MEERVOUD[r][0].toUpperCase() + ROL_MEERVOUD[r].slice(1)}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <p className="text-xs text-muted">{f.doelgroep.filter((r) => r !== 'admin').length ? `Zichtbaar voor ${opsomming(f.doelgroep.filter((r) => r !== 'admin').map((r) => ROL_MEERVOUD[r]))} en de directie.` : 'Enkel de directie ziet dit.'}</p>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.vastgepind} onChange={(e) => setF({ ...f, vastgepind: e.target.checked })} className="size-4 accent-[var(--bord)]" />Bovenaan vastpinnen</label>
          <Knop onClick={plaats}>Plaatsen</Knop>
        </div>
      </Kaart>
      <Venster open={!!wisPost} sluit={() => setWisPost(null)} titel="Bericht van het prikbord halen?"
        voet={<><Knop variant="rand" onClick={() => setWisPost(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={async () => { const p = wisPost; setWisPost(null); if (p) { await actie(() => supabase.from('prikbord').delete().eq('id', p.id)); meld(`“${p.titel}” verwijderd`) } }}>Verwijderen</Knop></>}>
        <p>“{wisPost?.titel}” verdwijnt meteen voor iedereen.</p>
      </Venster>
      <Kaart titel="Op het prikbord">
        {prik.isLoading ? <Laden /> : (
          <ul>
            {(prik.data ?? []).map((p) => (
              <li key={p.id} className="flex gap-3 border-b border-line py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium">{p.vastgepind && <Pin className="size-3.5 text-bord" />}{p.titel}</p>
                  <p className="text-sm text-muted">{p.inhoud}</p>
                  <p className="mt-1 text-xs text-muted">Geplaatst {relTijd(p.created_at)} · zichtbaar voor {opsomming(p.doelgroep.filter((r) => r !== 'admin').map((r) => ROL_MEERVOUD[r]))} en de directie</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Knop variant="kaal" klein aria-label={p.vastgepind ? 'Losmaken' : 'Vastpinnen'} onClick={() => actie(() => supabase.from('prikbord').update({ vastgepind: !p.vastgepind }).eq('id', p.id))}>
                    {p.vastgepind ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                  </Knop>
                  <Knop variant="kaal" klein aria-label={`“${p.titel}” verwijderen`} onClick={() => setWisPost(p)}><Trash2 className="size-4" /></Knop>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Kaart>
    </div>
  )
}
