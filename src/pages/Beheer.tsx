import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, KeyRound, Lock, LockOpen, Pencil, Pin, PinOff, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { lkNaam, lkNamen, useMij, usePrikbord } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { gebruikersApi, type Account, type AccountLijst } from '../lib/gebruikers'
import type { Leerkracht, Profiel, Rol } from '../lib/types'
import { aantal, cn, DAGEN_KORT, volleNaam, jaarLabel, klasVolgorde, LESUREN, perJaar, naam, opsomming, relTijd, ROL_LABEL, ROL_MEERVOUD, startNieuw, UREN } from '../lib/utils'
import { KlasOpties, LeerkrachtKiezer } from '../components/Rooster'
import { VakBewerken } from '../components/VakBewerken'
import { schoonGebruikersnaam } from '../components/Gebruikersnaam'
import { Avatar, Invoer, Kaart, Keuze, Knop, Laden, PaginaKop, Segment, Tekstvak, VakBlok, Veld, Venster, useMeld } from '../components/ui'

const ROLLEN: Rol[] = ['leerling', 'leerkracht', 'ouder', 'admin']
const wachtwoordVoorstel = () => {
  const w = ['krijt', 'bord', 'pen', 'les', 'map', 'boek', 'quiz', 'atlas', 'gom', 'passer']
  return `${w[Math.floor(Math.random() * w.length)]}-${w[Math.floor(Math.random() * w.length)]}-${Math.floor(100 + Math.random() * 900)}`
}

/* ───────── Gebruikers ───────── */
type Doel = { soort: 'nieuw' } | { soort: 'bewerk'; p: Profiel } | { soort: 'rol'; a: Account }

export function Gebruikers() {
  const { basis } = useMij()
  const [zoek, setZoek] = useState('')
  const [rol, setRol] = useState<'alle' | Rol>('alle')
  const [doel, setDoel] = useState<Doel | null>(() => (startNieuw() ? { soort: 'nieuw' } : null))
  const accounts = useQuery({ queryKey: ['emails'], queryFn: async () => (await gebruikersApi({ actie: 'emails' })) as AccountLijst, staleTime: 60_000 })
  const emails = accounts.data?.emails
  const gnamen = accounts.data?.gebruikersnamen
  const kinderen = useQuery({ queryKey: ['ouder_kind_alle'], queryFn: async () => check(await supabase.from('ouder_kind').select('*')) as { ouder_id: string; kind_id: string }[] })
  const zonderRol = basis.profielen.length ? (accounts.data?.accounts ?? []).filter((a) => !basis.profiel.has(a.id)) : []
  const startww = new Set((accounts.data?.accounts ?? []).filter((a) => a.startwachtwoord).map((a) => a.id))
  const geblokkeerd = new Set((accounts.data?.accounts ?? []).filter((a) => a.geblokkeerd).map((a) => a.id))

  const lijst = useMemo(() => {
    const t = zoek.trim().toLowerCase()
    return basis.profielen.filter((p) => (rol === 'alle' || p.rol === rol) &&
      (!t || `${naam(p)} ${emails?.[p.id] ?? ''} ${gnamen?.[p.id] ?? ''} ${basis.klas.get(p.klas_id ?? '')?.naam ?? ''}`.toLowerCase().includes(t)))
  }, [basis, zoek, rol, emails, gnamen])
  const kidsVan = (id: string) => (kinderen.data ?? []).filter((k) => k.ouder_id === id).map((k) => k.kind_id)

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek naam, e-mail, gebruikersnaam of klas" aria-label="Gebruikers zoeken" className="pl-9" />
        </div>
        <Knop onClick={() => setDoel({ soort: 'nieuw' })} className="shrink-0"><UserPlus className="size-4" />Nieuw</Knop>
      </div>
      <div className="mb-3"><Segment<'alle' | Rol> scroll label="Filter op rol" waarde={rol} kies={setRol} opties={[{ w: 'alle', label: 'Iedereen' }, ...ROLLEN.map((r) => ({ w: r, label: ROL_MEERVOUD[r][0].toUpperCase() + ROL_MEERVOUD[r].slice(1) }))]} /></div>

      {zonderRol.length > 0 && (
        <section className="mb-4 rounded-2xl border border-oranje/40 bg-oranje/5 p-4" aria-labelledby="zonder-rol">
          <h2 id="zonder-rol" className="font-semibold">{zonderRol.length === 1 ? '1 account zonder rol' : `${zonderRol.length} accounts zonder rol`}</h2>
          <p className="mb-2 text-sm text-muted">Deze accounts kunnen nog niet aanmelden. Geef ze een rol (en klas).</p>
          <ul className="divide-y divide-line">
            {zonderRol.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{volleNaam(a.voornaam, a.achternaam) || a.email}</span>
                  <span className="block truncate text-xs text-muted">{a.email || (a.gebruikersnaam && `@${a.gebruikersnaam}`)}</span>
                </span>
                <Knop klein onClick={() => setDoel({ soort: 'rol', a })}>Rol geven</Knop>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
        <li aria-hidden className="hidden border-b border-line bg-surface-2/60 px-4 py-2 text-[11px] font-semibold tracking-wide text-muted uppercase lg:grid lg:gap-4 lg:grid-cols-[minmax(0,2.2fr)_100px_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,1.1fr)_16px]">
          <span className="pl-11">Naam</span><span>Rol</span><span>Klas of kinderen</span><span>E-mailadres</span><span>Gebruikersnaam</span><span />
        </li>
        {lijst.map((p) => {
          const kids = kidsVan(p.id).map((k) => basis.profiel.get(k)?.voornaam).filter(Boolean)
          const extra = p.rol === 'ouder' ? kids.join(', ') : p.rol === 'leerling' ? basis.klas.get(p.klas_id ?? '')?.naam ?? 'geen klas' : ''
          return (
            <li key={p.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => setDoel({ soort: 'bewerk', p })} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2/60 lg:grid lg:min-h-14 lg:gap-4 lg:grid-cols-[minmax(0,2.2fr)_100px_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,1.1fr)_16px]" aria-label={`${naam(p)} bewerken`}>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar p={p} klein />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate font-medium">{naam(p)}</span>{startww.has(p.id) && <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-px text-[11px] font-semibold text-muted" title="Heeft nog geen eigen wachtwoord gekozen">Startwachtwoord</span>}{geblokkeerd.has(p.id) && <span className="shrink-0 rounded-md bg-rood-soft px-1.5 py-px text-[11px] font-semibold text-rood">Geblokkeerd</span>}</span>
                  <span className="block truncate text-xs text-muted lg:hidden">{[ROL_LABEL[p.rol], extra, emails?.[p.id], gnamen?.[p.id] && `@${gnamen[p.id]}`].filter(Boolean).join(' · ')}</span>
                </span>
                </span>
                <span className="hidden truncate text-sm lg:block">{ROL_LABEL[p.rol]}</span>
                <span className="hidden truncate text-sm text-muted lg:block">{extra || '–'}</span>
                <span className="hidden truncate text-sm text-muted lg:block">{emails?.[p.id] || '–'}</span>
                <span className="hidden truncate text-sm text-muted lg:block">{gnamen?.[p.id] ? `@${gnamen[p.id]}` : '–'}</span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          )
        })}
        {!lijst.length && <li className="p-6 text-center text-muted">Niemand gevonden.</li>}
      </ul>
      <p className="mt-2 text-xs text-muted">{lijst.length} van {aantal(basis.profielen.length, 'gebruiker', 'gebruikers')}</p>

      <GebruikerFormulier doel={doel} sluit={() => setDoel(null)}
        email={doel?.soort === 'bewerk' ? emails?.[doel.p.id] : doel?.soort === 'rol' ? doel.a.email : undefined}
        gebruikersnaam={doel?.soort === 'bewerk' ? gnamen?.[doel.p.id] : doel?.soort === 'rol' ? doel.a.gebruikersnaam : undefined}
        kinderen={doel?.soort === 'bewerk' ? kidsVan(doel.p.id) : []}
        geblokkeerd={doel?.soort === 'bewerk' && geblokkeerd.has(doel.p.id)} />
    </>
  )
}

const normNaam = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ')

function GebruikerFormulier({ doel, sluit, email, gebruikersnaam, kinderen, geblokkeerd }: { doel: Doel | null; sluit: () => void; email?: string; gebruikersnaam?: string; kinderen: string[]; geblokkeerd?: boolean }) {
  const { basis, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const profiel = doel?.soort === 'bewerk' ? doel.p : null
  const [f, setF] = useState({ voornaam: '', achternaam: '', email: '', gebruikersnaam: '', rol: 'leerling' as Rol, klas_id: '', wachtwoord: '', kinderen: [] as string[] })
  const [lk, setLk] = useState('')
  const [lkHand, setLkHand] = useState(false)
  const [bezig, setBezig] = useState(false)
  const [kindZoek, setKindZoek] = useState('')
  const [wis, setWis] = useState(false)
  const [gemaakt, setGemaakt] = useState<{ naam: string; email: string; gebruikersnaam: string; ww: string } | null>(null)

  const huidigLk = profiel ? basis.mijnLk(profiel.id)?.id ?? '' : ''
  const vrijeLk = basis.leerkrachten.filter((k) => !k.profiel_id || k.id === huidigLk)

  useEffect(() => {
    if (!doel) return
    setKindZoek(''); setWis(false); setLkHand(false)
    if (doel.soort === 'bewerk') {
      const p = doel.p
      setF({ voornaam: p.voornaam, achternaam: p.achternaam, email: email ?? '', gebruikersnaam: gebruikersnaam ?? '', rol: p.rol, klas_id: p.klas_id ?? '', wachtwoord: '', kinderen })
      setLk(basis.mijnLk(p.id)?.id ?? '')
    } else {
      const a = doel.soort === 'rol' ? doel.a : null
      setF({ voornaam: a?.voornaam ?? '', achternaam: a?.achternaam ?? '', email: a?.email ?? '', gebruikersnaam: a?.gebruikersnaam ?? '', rol: 'leerling', klas_id: basis.klassen[0]?.id ?? '', wachtwoord: doel.soort === 'nieuw' ? wachtwoordVoorstel() : '', kinderen: [] })
      setLk('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doel])

  // Automatisch de bestaande leerkracht met dezelfde naam kiezen (zolang je niet zelf kiest).
  useEffect(() => {
    if (!doel || lkHand || f.rol !== 'leerkracht' || huidigLk) return
    const v = normNaam(f.voornaam), a = normNaam(f.achternaam)
    const match = v ? vrijeLk.filter((k) => normNaam(k.voornaam) === v && normNaam(k.achternaam) === a) : []
    setLk(match.length === 1 ? match[0].id : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.voornaam, f.achternaam, f.rol, lkHand, doel, basis.leerkrachten])

  const kiesLk = (id: string) => {
    setLk(id); setLkHand(true)
    const k = basis.leerkracht.get(id)
    if (k && !f.voornaam.trim() && !f.achternaam.trim()) setF({ ...f, voornaam: k.voornaam, achternaam: k.achternaam })
  }

  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && !f.kinderen.includes(p.id) && (!kindZoek || naam(p).toLowerCase().includes(kindZoek.toLowerCase()))).slice(0, 6)
  const ververs = async () => {
    await qc.invalidateQueries({ queryKey: ['basis'] })
    await Promise.all([qc.invalidateQueries({ queryKey: ['emails'] }), qc.invalidateQueries({ queryKey: ['ouder_kind_alle'] }), qc.invalidateQueries({ queryKey: ['leerkracht-emails'] })])
  }
  const lkId = f.rol === 'leerkracht' && lk ? lk : undefined

  const bewaar = async () => {
    if (!doel) return
    if (!f.voornaam.trim()) return meld('Vul een voornaam in.', true)
    if (!f.email.trim() && !f.gebruikersnaam.trim()) return meld('Vul een e-mailadres of een gebruikersnaam in.', true)
    setBezig(true)
    try {
      if (doel.soort === 'nieuw') {
        const r = await gebruikersApi({ actie: 'maak', ...f, voornaam: volleNaam(f.voornaam), achternaam: volleNaam(f.achternaam), email: f.email.trim() || undefined, gebruikersnaam: f.gebruikersnaam.trim() || undefined, leerkracht_id: lkId })
        if (r?.waarschuwing) meld(r.waarschuwing, true)
        setGemaakt({ naam: volleNaam(f.voornaam, f.achternaam), email: f.email.trim().toLowerCase(), gebruikersnaam: f.gebruikersnaam.trim(), ww: f.wachtwoord })
      } else {
        const id = doel.soort === 'bewerk' ? doel.p.id : doel.a.id
        await gebruikersApi({ actie: 'wijzig', id, voornaam: volleNaam(f.voornaam), achternaam: volleNaam(f.achternaam), rol: f.rol, klas_id: f.klas_id, wachtwoord: f.wachtwoord || undefined, kinderen: f.rol === 'ouder' ? f.kinderen : undefined, email: f.email.trim() !== (email ?? '') ? f.email.trim() : undefined, gebruikersnaam: f.gebruikersnaam.trim() !== (gebruikersnaam ?? '') ? f.gebruikersnaam.trim() : undefined, leerkracht_id: lkId && lkId !== huidigLk ? lkId : undefined })
        meld(doel.soort === 'rol' ? `${volleNaam(f.voornaam)} kan nu aanmelden als ${ROL_LABEL[f.rol].toLowerCase()}` : `${volleNaam(f.voornaam, f.achternaam)} opgeslagen`)
      }
      await ververs()
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const verwijder = async () => {
    if (!doel || doel.soort === 'nieuw') return
    const id = doel.soort === 'bewerk' ? doel.p.id : doel.a.id
    setBezig(true)
    try {
      await gebruikersApi({ actie: 'wis', id })
      await ververs()
      meld(`${f.voornaam || f.email} verwijderd`)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const blokkeer = async () => {
    if (!profiel) return
    setBezig(true)
    try {
      await gebruikersApi({ actie: 'blokkeer', id: profiel.id, aan: !geblokkeerd })
      await qc.invalidateQueries({ queryKey: ['emails'] })
      meld(geblokkeerd ? `${naam(profiel)} kan weer aanmelden` : `${naam(profiel)} is geblokkeerd en kan niet meer aanmelden`)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  // Enkel de directie beheert directie-accounts
  const directie = ik.rol === 'admin'
  const rollen = directie ? ROLLEN : ROLLEN.filter((r) => r !== 'admin')
  const vergrendeld = !directie && profiel?.rol === 'admin'
  const magWissen = doel && doel.soort !== 'nieuw' && !(doel.soort === 'bewerk' && doel.p.id === ik.id) && !vergrendeld
  const titel = !doel ? '' : doel.soort === 'nieuw' ? 'Nieuwe gebruiker' : doel.soort === 'rol' ? 'Rol geven' : `${naam(doel.p)} bewerken`

  return (
    <>
      <Venster open={!!doel && !wis} sluit={sluit} titel={titel}
        voet={<>
          {magWissen && <Knop variant="kaal" className="px-3 text-rood" onClick={() => setWis(true)} aria-label="Gebruiker verwijderen"><Trash2 className="size-4" /><span className="hidden sm:inline">Verwijderen</span></Knop>}
          {magWissen && profiel && <Knop variant="kaal" className="mr-auto px-3" onClick={blokkeer} bezig={bezig} aria-label={geblokkeerd ? 'Deblokkeren' : 'Blokkeren'}>{geblokkeerd ? <LockOpen className="size-4" /> : <Lock className="size-4" />}<span className="hidden sm:inline">{geblokkeerd ? 'Deblokkeren' : 'Blokkeren'}</span></Knop>}
          {!magWissen && <span className="mr-auto" />}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={bewaar} bezig={bezig} disabled={vergrendeld}>{doel?.soort === 'nieuw' ? 'Account maken' : 'Opslaan'}</Knop>
        </>}>
        <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
          {vergrendeld && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">Dit is een directie-account. Enkel de directie kan het aanpassen.</p>}
          {geblokkeerd && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood">Dit account is geblokkeerd: deze persoon kan niet aanmelden.</p>}
          <div className="grid grid-cols-2 gap-3">
            <Veld label="Voornaam" verplicht><Invoer value={f.voornaam} onChange={(e) => setF({ ...f, voornaam: e.target.value })} autoComplete="off" /></Veld>
            <Veld label="Achternaam"><Invoer value={f.achternaam} onChange={(e) => setF({ ...f, achternaam: e.target.value })} autoComplete="off" /></Veld>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Veld label="E-mailadres" hint="Voor berichten en om aan te melden. Mag leeg als er een gebruikersnaam is.">
              <Invoer type="email" inputMode="email" autoCapitalize="none" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Veld>
            <Veld label="Gebruikersnaam" hint="Om aan te melden zonder e-mailadres. De gebruiker kan die later zelf wijzigen.">
              <Invoer value={f.gebruikersnaam} onChange={(e) => setF({ ...f, gebruikersnaam: schoonGebruikersnaam(e.target.value) })} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={30} placeholder="bv. an.desmet" />
            </Veld>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Veld label="Rol">
              <Keuze value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value as Rol })}>
                {(vergrendeld ? ROLLEN : rollen).map((r) => <option key={r} value={r}>{ROL_LABEL[r]}</option>)}
              </Keuze>
            </Veld>
            {f.rol === 'leerling' && (
              <Veld label="Klas">
                <Keuze value={f.klas_id} onChange={(e) => setF({ ...f, klas_id: e.target.value })}>
                  <KlasOpties klassen={basis.klassen} />
                </Keuze>
              </Veld>
            )}
          </div>
          {f.rol === 'leerkracht' && (
            <Veld label="Welke leerkracht is dit?" hint={lk && !lkHand && !huidigLk ? 'Automatisch gekozen op naam. Vakken en lesuren van deze leerkracht horen dan bij dit account.' : 'Kies de leerkracht uit de lijst, zodat die niet dubbel komt te staan.'}>
              <Keuze value={lk} onChange={(e) => kiesLk(e.target.value)}>
                <option value="">Nieuwe leerkracht (staat nog niet in de lijst)</option>
                {vrijeLk.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.id === huidigLk ? ' (nu gekoppeld)' : ''}</option>)}
              </Keuze>
            </Veld>
          )}
          {f.rol === 'ouder' && (
            <div role="group" aria-labelledby="kinderen-label">
              <p id="kinderen-label" className="mb-1.5 text-sm font-medium">Kinderen</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {f.kinderen.map((id) => (
                  <button type="button" key={id} onClick={() => setF({ ...f, kinderen: f.kinderen.filter((x) => x !== id) })} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 text-sm" aria-label={`${naam(basis.profiel.get(id))} weghalen`}>
                    {naam(basis.profiel.get(id))} ×
                  </button>
                ))}
              </div>
              <Invoer value={kindZoek} onChange={(e) => setKindZoek(e.target.value)} placeholder="Zoek een leerling…" aria-label="Zoek een leerling om toe te voegen" />
              {kindZoek && (
                <ul className="mt-1 overflow-hidden rounded-xl border border-line">
                  {leerlingen.map((p) => (
                    <li key={p.id}><button type="button" onClick={() => { setF({ ...f, kinderen: [...f.kinderen, p.id] }); setKindZoek('') }} className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-surface-2">{naam(p)} <span className="text-muted">· {basis.klas.get(p.klas_id ?? '')?.naam}</span></button></li>
                  ))}
                  {!leerlingen.length && <li className="px-3 py-2 text-sm text-muted">Geen leerling gevonden.</li>}
                </ul>
              )}
            </div>
          )}
          <Veld label={doel?.soort === 'nieuw' ? 'Startwachtwoord' : 'Nieuw startwachtwoord (optioneel)'} hint={doel?.soort === 'nieuw' ? 'Geef dit door. Bij de eerste aanmelding kiest de gebruiker zelf een eigen wachtwoord.' : 'Voor als iemand het wachtwoord vergat. Bij de volgende aanmelding kiest de gebruiker opnieuw zelf een wachtwoord.'}>
            <div className="flex gap-2">
              <Invoer value={f.wachtwoord} onChange={(e) => setF({ ...f, wachtwoord: e.target.value })} placeholder={doel?.soort === 'nieuw' ? '' : 'Laat leeg om te behouden'} autoComplete="off" autoCapitalize="none" aria-label={doel?.soort === 'nieuw' ? 'Startwachtwoord' : 'Nieuw startwachtwoord'} />
              <Knop type="button" variant="rand" className="shrink-0" onClick={() => setF({ ...f, wachtwoord: wachtwoordVoorstel() })} aria-label="Wachtwoord voorstellen"><KeyRound className="size-4" /></Knop>
            </div>
          </Veld>
          <button type="submit" hidden />
        </form>
      </Venster>
      <Venster open={!!gemaakt} sluit={() => setGemaakt(null)} titel="Account gemaakt"
        voet={<Knop onClick={() => setGemaakt(null)}>Klaar</Knop>}>
        {gemaakt && (
          <div className="space-y-3">
            <p>Geef deze gegevens door aan <b className="font-semibold">{gemaakt.naam}</b>. Bij de eerste aanmelding kiest {gemaakt.naam.split(' ')[0]} zelf een nieuw wachtwoord.</p>
            <dl className="rounded-xl bg-surface-2 p-3 text-sm">
              <dt className="text-muted">Website</dt><dd className="mb-2 font-medium break-all">{location.origin + import.meta.env.BASE_URL}</dd>
              {gemaakt.gebruikersnaam && <><dt className="text-muted">Gebruikersnaam</dt><dd className="mb-2 font-medium break-all">{gemaakt.gebruikersnaam}</dd></>}
              {gemaakt.email && <><dt className="text-muted">E-mailadres</dt><dd className="mb-2 font-medium break-all">{gemaakt.email}</dd></>}
              <dt className="text-muted">Startwachtwoord</dt><dd className="font-mono text-base font-semibold">{gemaakt.ww}</dd>
            </dl>
            <Knop variant="rand" className="w-full" onClick={async () => {
              try { await navigator.clipboard.writeText([`Krijt: ${location.origin + import.meta.env.BASE_URL}`, gemaakt.gebruikersnaam && `Gebruikersnaam: ${gemaakt.gebruikersnaam}`, gemaakt.email && `E-mail: ${gemaakt.email}`, `Startwachtwoord: ${gemaakt.ww}`].filter(Boolean).join('\n')); meld('Gekopieerd') } catch { meld('Kopiëren lukte niet', true) }
            }}>Kopieer gegevens</Knop>
          </div>
        )}
      </Venster>
      <Venster open={wis} sluit={() => setWis(false)} titel="Gebruiker verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder} bezig={bezig}>Definitief verwijderen</Knop></>}>
        <p>{volleNaam(f.voornaam, f.achternaam) || f.email} verliest meteen toegang. Punten, berichten en taakstatus van deze persoon worden ook verwijderd.</p>
      </Venster>
    </>
  )
}

/* ───────── Leerkrachten (met of zonder account) ───────── */
export function Leerkrachten() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const emails = useQuery({ queryKey: ['leerkracht-emails'], queryFn: async () => Object.fromEntries((check(await supabase.rpc('leerkracht_emails')) as { id: string; email: string | null }[]).map((r) => [r.id, r.email ?? ''])) as Record<string, string> })
  const [bewerk, setBewerk] = useState<{ id?: string; voornaam: string; achternaam: string; email: string } | null>(null)
  const [wis, setWis] = useState<{ id: string; naam: string } | null>(null)
  const [fout, setFout] = useState('')
  const [samen, setSamen] = useState('')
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
      const profiel = bewerk.id ? basis.leerkracht.get(bewerk.id)?.profiel_id : undefined
      // Heeft de leerkracht een account? Dan is het e-mailadres dat van de account (één bron).
      const rij = { voornaam: volleNaam(bewerk.voornaam), achternaam: volleNaam(bewerk.achternaam), ...(profiel ? {} : { email: email || null }) }
      if (profiel && email !== (emails.data?.[bewerk.id!] ?? '')) await gebruikersApi({ actie: 'wijzig', id: profiel, email })
      if (bewerk.id) check(await supabase.from('leerkrachten').update(rij).eq('id', bewerk.id))
      else check(await supabase.from('leerkrachten').insert(rij))
      if (profiel) await qc.invalidateQueries({ queryKey: ['emails'] })
      await ververs()
      meld(`${volleNaam(rij.voornaam, rij.achternaam)} opgeslagen`)
      setBewerk(null)
    } catch (e) { setFout(/duplicate|unique/i.test((e as Error).message) ? 'Dit e-mailadres hoort al bij een andere leerkracht.' : (e as Error).message) }
  }
  const voegSamen = async () => {
    if (!bewerk?.id || !samen) return
    const van = basis.leerkracht.get(bewerk.id), naar = basis.leerkracht.get(samen)
    try {
      check(await supabase.rpc('voeg_leerkrachten_samen', { p_van: bewerk.id, p_naar: samen }))
      await ververs()
      meld(`${lkNaam(van)} samengevoegd met ${lkNaam(naar)}`)
      setBewerk(null)
    } catch (e) { setFout((e as Error).message) }
  }
  const verwijder = async () => {
    if (!wis) return
    try { check(await supabase.from('leerkrachten').delete().eq('id', wis.id)); await ververs(); meld(`${wis.naam} verwijderd`); setBewerk(null) } catch (e) { meld((e as Error).message, true) }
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
            <li key={k.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => { setFout(''); setSamen(''); setBewerk({ id: k.id, voornaam: k.voornaam, achternaam: k.achternaam, email: emails.data?.[k.id] ?? '' }) }}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2/60" aria-label={`${lkNaam(k)} bewerken`}>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{lkNaam(k)}</span>
                    <span className={cn('shrink-0 rounded-md px-1.5 py-px text-[11px] font-semibold', k.profiel_id ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>{k.profiel_id ? 'Account' : 'Geen account'}</span>
                  </span>
                  <span className="block truncate text-xs text-muted">{vakken.length ? vakken.join(' · ') : 'Nog aan geen vak gekoppeld'}</span>
                  {emails.data?.[k.id] && <span className="block truncate text-xs text-muted">{emails.data[k.id]}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          )
        })}
        {!lijst.length && <li className="p-6 text-center text-muted">{basis.leerkrachten.length ? 'Niemand gevonden.' : 'Nog geen leerkrachten.'}</li>}
      </ul>

      <Venster open={!!bewerk && !wis} breed={!!bewerk?.id} sluit={() => setBewerk(null)} titel={bewerk?.id ? 'Leerkracht bewerken' : 'Nieuwe leerkracht'}
        voet={<>
          {bewerk?.id && <Knop variant="kaal" className="mr-auto px-3 text-rood" aria-label="Leerkracht verwijderen" onClick={() => setWis({ id: bewerk.id!, naam: volleNaam(bewerk.voornaam, bewerk.achternaam) })}><Trash2 className="size-4" /><span className="hidden sm:inline">Verwijderen</span></Knop>}
          <Knop variant="rand" onClick={() => setBewerk(null)}>Annuleren</Knop><Knop onClick={bewaar}>Opslaan</Knop>
        </>}>
        {bewerk && (
          <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Veld label="Voornaam" verplicht fout={fout && !bewerk.voornaam.trim() ? fout : undefined}><Invoer value={bewerk.voornaam} onChange={(e) => setBewerk({ ...bewerk, voornaam: e.target.value })} /></Veld>
              <Veld label="Achternaam"><Invoer value={bewerk.achternaam} onChange={(e) => setBewerk({ ...bewerk, achternaam: e.target.value })} /></Veld>
            </div>
            <Veld label="E-mailadres (optioneel)" fout={fout && bewerk.voornaam.trim() ? fout : undefined} hint={bewerk.id && basis.leerkracht.get(bewerk.id)?.profiel_id ? 'Dit is het e-mailadres van de account. Leeg maken kan als de account een gebruikersnaam heeft.' : 'Enkel de directie ziet dit. Wordt gebruikt om een latere account automatisch te koppelen.'}>
              <Invoer type="email" inputMode="email" autoCapitalize="none" value={bewerk.email} onChange={(e) => setBewerk({ ...bewerk, email: e.target.value })} />
            </Veld>
            {bewerk.id && <LeerkrachtOpdracht lkId={bewerk.id} />}
            {bewerk.id && (
              <details className="rounded-xl border border-line px-3 py-2">
                <summary className="min-h-9 cursor-pointer py-1.5 text-sm font-medium">Staat deze leerkracht er dubbel in?</summary>
                <p className="mb-2 text-sm text-muted">Kies de andere versie. Vakken, lesuren en het account komen samen bij die leerkracht; deze verdwijnt.</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Keuze value={samen} onChange={(e) => setSamen(e.target.value)} aria-label="Samenvoegen met">
                    <option value="">Kies een leerkracht…</option>
                    {basis.leerkrachten.filter((k) => k.id !== bewerk.id).map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.profiel_id ? ' (account)' : ''}</option>)}
                  </Keuze>
                  <Knop type="button" variant="rand" className="shrink-0" disabled={!samen} onClick={voegSamen}>Samenvoegen</Knop>
                </div>
              </details>
            )}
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

/** Wat een leerkracht geeft: vakken per klas, titularisschap en lessenrooster. Alles wordt meteen bewaard. */
function LeerkrachtOpdracht({ lkId }: { lkId: string }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [klas, setKlas] = useState('')
  const [vak, setVak] = useState('')
  const [nieuwVak, setNieuwVak] = useState('')
  const [titKlas, setTitKlas] = useState('')
  const [vakOpen, setVakOpen] = useState<string | null>(null)
  const [bezig, setBezig] = useState(false)
  const k = basis.leerkracht.get(lkId)
  const ververs = () => qc.invalidateQueries({ queryKey: ['basis'] })
  const klasNaam = (id?: string) => basis.klas.get(id ?? '')?.naam ?? ''
  const vasteLgs = basis.lesgroepen.filter((l) => basis.lesgroepLk.get(l.id)?.includes(lkId))
  const losseLgs = basis.lesgroepen.filter((l) => !vasteLgs.includes(l) && basis.rooster.some((r) => r.lesgroep_id === l.id && basis.slotLk.get(r.id)?.includes(lkId)))
  const sorteer = (a: { klas_id: string; vak_id: string }, b: { klas_id: string; vak_id: string }) => klasVolgorde(klasNaam(a.klas_id), klasNaam(b.klas_id)) || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')
  const klasLgs = basis.lesgroepen.filter((l) => l.klas_id === klas && !vasteLgs.includes(l)).sort(sorteer)
  const anderVakken = [...new Map(basis.vakken.filter((v) => !basis.lesgroepen.some((l) => l.klas_id === klas && basis.vak.get(l.vak_id)?.naam === v.naam)).map((v) => [v.naam, v])).values()]
  const titVan = basis.klassen.filter((x) => basis.titularissen.get(x.id)?.includes(lkId))
  const doe = async (fn: () => Promise<void>, ok: string) => {
    setBezig(true)
    try { await fn(); await ververs(); meld(ok) } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const voegToe = () => doe(async () => {
    let lg = vak.startsWith('lg:') ? vak.slice(3) : ''
    if (!lg) {
      let vakId = vak.startsWith('vak:') ? vak.slice(4) : ''
      if (vak === NIEUW) {
        if (!nieuwVak.trim()) throw new Error('Geef het nieuwe vak een naam.')
        vakId = (check(await supabase.from('vakken').insert({ naam: nieuwVak.trim(), kort: nieuwVak.trim().slice(0, 3).toUpperCase() }).select('id').single()) as { id: string }).id
      }
      lg = (check(await supabase.from('lesgroepen').insert({ klas_id: klas, vak_id: vakId }).select('id').single()) as { id: string }).id
    }
    check(await supabase.from('lesgroep_leerkrachten').insert({ lesgroep_id: lg, leerkracht_id: lkId }))
    setVak(''); setNieuwVak('')
  }, `${lkNaam(k)} geeft nu ${vak === NIEUW ? nieuwVak.trim() : vak.startsWith('lg:') ? basis.vakVan(vak.slice(3))?.naam : basis.vak.get(vak.slice(4))?.naam} in ${klasNaam(klas)}`)
  const haalWeg = (lg: string, los: boolean) => doe(async () => {
    if (los) check(await supabase.from('rooster_leerkrachten').delete().eq('leerkracht_id', lkId).in('rooster_id', basis.rooster.filter((r) => r.lesgroep_id === lg).map((r) => r.id)))
    else check(await supabase.from('lesgroep_leerkrachten').delete().eq('lesgroep_id', lg).eq('leerkracht_id', lkId))
  }, `${lkNaam(k)} weggehaald bij ${basis.vakVan(lg)?.naam} ${klasNaam(basis.lesgroep.get(lg)?.klas_id)}`)
  const zetTit = (klasId: string, aan: boolean) => doe(async () => {
    if (aan) check(await supabase.from('klastitularissen').insert({ klas_id: klasId, leerkracht_id: lkId }))
    else check(await supabase.from('klastitularissen').delete().eq('klas_id', klasId).eq('leerkracht_id', lkId))
    setTitKlas('')
  }, aan ? `${lkNaam(k)} is titularis van ${klasNaam(klasId)}` : `${lkNaam(k)} is geen titularis meer van ${klasNaam(klasId)}`)

  // Lessenrooster van deze leerkracht (vast weekrooster)
  const mijnSlots = basis.rooster.filter((r) => basis.lkVanSlot(r).some((x) => x.id === lkId)).sort((a, b) => a.weekdag - b.weekdag || a.lesuur - b.lesuur)

  return (
    <div className="space-y-5 border-t border-line pt-4">
      <section>
        <h3 className="mb-1 font-semibold">Vakken en klassen</h3>
        <p className="mb-2 text-xs text-muted">Wijzigingen hier worden meteen bewaard.</p>
        {!vasteLgs.length && !losseLgs.length && <p className="mb-2 rounded-xl bg-surface-2/70 px-3 py-2.5 text-sm text-muted">Nog aan geen vak gekoppeld.</p>}
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line empty:hidden">
          {[...vasteLgs.sort(sorteer).map((l) => [l, false] as const), ...losseLgs.sort(sorteer).map((l) => [l, true] as const)].map(([l, los]) => {
            const uren = basis.rooster.filter((r) => r.lesgroep_id === l.id && (!los || basis.slotLk.get(r.id)?.includes(lkId))).length
            return (
              <li key={l.id} className="flex items-center gap-2 pl-2">
                <button type="button" onClick={() => setVakOpen(l.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-1.5 text-left">
                  <VakBlok vak={basis.vak.get(l.vak_id)} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{basis.vak.get(l.vak_id)?.naam} · {klasNaam(l.klas_id)}</span>
                    <span className="block truncate text-xs text-muted">{uren} {uren === 1 ? 'lesuur' : 'lesuren'}{los ? ' (enkele uren)' : ''} · tik om lesuren en lokalen aan te passen</span>
                  </span>
                </button>
                <button type="button" disabled={bezig} onClick={() => haalWeg(l.id, los)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${lkNaam(k)} weghalen bij ${basis.vak.get(l.vak_id)?.naam} ${klasNaam(l.klas_id)}`}><Trash2 className="size-4" /></button>
              </li>
            )
          })}
        </ul>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto]">
          <Keuze value={klas} onChange={(e) => { setKlas(e.target.value); setVak('') }} aria-label="Klas">
            <option value="">Klas…</option>
            <KlasOpties klassen={basis.klassen} />
          </Keuze>
          <Keuze value={vak} onChange={(e) => setVak(e.target.value)} disabled={!klas} aria-label="Vak">
            <option value="">Vak…</option>
            {klasLgs.length > 0 && <optgroup label={`Vakken van ${klasNaam(klas)}`}>{klasLgs.map((l) => <option key={l.id} value={`lg:${l.id}`}>{basis.vak.get(l.vak_id)?.naam}{basis.lkVanLesgroep(l.id).length ? ` · nu ${lkNamen(basis.lkVanLesgroep(l.id))}` : ' · nog geen leerkracht'}</option>)}</optgroup>}
            {anderVakken.length > 0 && <optgroup label={`Nieuw in ${klasNaam(klas)}`}>{anderVakken.map((v) => <option key={v.id} value={`vak:${v.id}`}>{v.naam}</option>)}</optgroup>}
            <option value={NIEUW}>+ Nieuw vak…</option>
          </Keuze>
          <Knop type="button" variant="zacht" disabled={!klas || !vak || bezig} onClick={voegToe}><Plus className="size-4" />Toevoegen</Knop>
        </div>
        {vak === NIEUW && <div className="mt-2"><Invoer value={nieuwVak} onChange={(e) => setNieuwVak(e.target.value)} placeholder="Naam van het nieuwe vak, bv. Latijn" aria-label="Naam nieuw vak" /></div>}
      </section>

      <section>
        <h3 className="mb-2 font-semibold">Klastitularis</h3>
        <div className="flex flex-wrap items-center gap-2">
          {titVan.map((x) => (
            <span key={x.id} className="inline-flex h-9 items-center gap-1 rounded-full bg-bord-soft pr-1 pl-3 text-sm font-medium text-bord">
              {x.naam}
              <button type="button" disabled={bezig} onClick={() => zetTit(x.id, false)} className="flex size-7 items-center justify-center rounded-full hover:bg-surface" aria-label={`Geen titularis meer van ${x.naam}`}><X className="size-3.5" /></button>
            </span>
          ))}
          <Keuze value={titKlas} onChange={(e) => e.target.value && zetTit(e.target.value, true)} className="!h-9 !w-auto" aria-label="Titularis maken van klas">
            <option value="">{titVan.length ? '+ Nog een klas' : '+ Titularis van…'}</option>
            <KlasOpties klassen={basis.klassen.filter((x) => !titVan.includes(x))} />
          </Keuze>
        </div>
      </section>

      <section>
        <h3 className="mb-2 font-semibold">Lessenrooster</h3>
        {!mijnSlots.length ? <p className="rounded-xl bg-surface-2/70 px-3 py-2.5 text-sm text-muted">Nog geen lesuren in het rooster.</p> : (
          <div className="grid gap-2 sm:grid-cols-5">
            {[1, 2, 3, 4, 5].map((wd) => {
              const dag = mijnSlots.filter((r) => r.weekdag === wd)
              return (
                <div key={wd} className="rounded-xl bg-surface-2/60 p-2">
                  <p className="mb-1 text-xs font-semibold text-muted uppercase">{DAGEN_KORT[wd]}</p>
                  {!dag.length && <p className="text-xs text-muted">–</p>}
                  <ul className="space-y-1">
                    {dag.map((r) => {
                      const v = basis.vakVan(r.lesgroep_id)
                      return (
                        <li key={r.id}>
                          <button type="button" onClick={() => setVakOpen(r.lesgroep_id)} className="w-full rounded-lg border-l-[3px] bg-surface px-2 py-1 text-left text-xs hover:shadow-sm" style={{ borderLeftColor: v?.kleur }}>
                            <span className="block font-semibold"><span className="num">{r.lesuur}e</span> · {v?.naam}</span>
                            <span className="block truncate text-muted">{klasNaam(basis.lesgroep.get(r.lesgroep_id)?.klas_id)}{r.lokaal ? ` · ${r.lokaal}` : ''}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </section>
      <VakBewerken lgId={vakOpen} sluit={() => setVakOpen(null)} />
    </div>
  )
}

/* ───────── Klassen, vakken, lesgroepen ───────── */
const NIEUW = '__nieuw'

export function Klassen() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [klasId, setKlasId] = useState(basis.klassen[0]?.id ?? '')
  const [venster, setVenster] = useState<'lesgroep' | null>(null)
  const [lkVan, setLkVan] = useState<string | null>(null)
  const [f, setF] = useState({ naam: '', richting: '', kort: '', kleur: '#2563eb', vak_id: '', lks: [] as string[] })
  const [klas, setKlas] = useState<{ id?: string; naam: string; richting: string; tit: string[] } | null>(null)
  const [wisKlas, setWisKlas] = useState(false)
  const [klasFout, setKlasFout] = useState('')
  const bewaarKlas = async () => {
    if (!klas) return
    const naam = klas.naam.trim().toUpperCase()
    if (!naam) return setKlasFout('Geef de klas een naam.')
    if (basis.klassen.some((k) => k.naam.toUpperCase() === naam && k.id !== klas.id)) return setKlasFout('Er bestaat al een klas met die naam.')
    setKlasFout('')
    try {
      let id = klas.id
      if (id) check(await supabase.from('klassen').update({ naam, richting: klas.richting.trim() || null }).eq('id', id))
      else id = (check(await supabase.from('klassen').insert({ naam, richting: klas.richting.trim() || null }).select('id').single()) as { id: string }).id
      const oud = klas.id ? basis.titularissen.get(klas.id) ?? [] : []
      const weg = oud.filter((x) => !klas.tit.includes(x)), bij = klas.tit.filter((x) => !oud.includes(x))
      if (weg.length) check(await supabase.from('klastitularissen').delete().eq('klas_id', id).in('leerkracht_id', weg))
      if (bij.length) check(await supabase.from('klastitularissen').insert(bij.map((k) => ({ klas_id: id, leerkracht_id: k }))))
      await ververs()
      meld(klas.id ? `${naam} opgeslagen` : `Klas ${naam} toegevoegd`)
      setKlasId(id!)
      setKlas(null)
    } catch (e) { setKlasFout((e as Error).message) }
  }
  const verwijderKlas = async () => {
    if (!klas?.id) return
    try {
      check(await supabase.from('klassen').delete().eq('id', klas.id))
      await ververs()
      meld(`${klas.naam} verwijderd`)
      setKlasId(basis.klassen.find((k) => k.id !== klas.id)?.id ?? '')
      setKlas(null)
    } catch (e) { meld((e as Error).message, true) }
    setWisKlas(false)
  }
  const groepen = basis.lesgroepen.filter((l) => l.klas_id === klasId).sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
  const ververs = () => qc.invalidateQueries({ queryKey: ['basis'] })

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
      let vakId = f.vak_id
      if (vakId === NIEUW) {
        if (!f.naam.trim()) return meld('Geef het nieuwe vak een naam.', true)
        vakId = (check(await supabase.from('vakken').insert({ naam: f.naam.trim(), kort: f.kort.trim().toUpperCase() || f.naam.trim().slice(0, 3).toUpperCase(), kleur: f.kleur }).select('id').single()) as { id: string }).id
      }
      const lg = (check(await supabase.from('lesgroepen').insert({ klas_id: klasId, vak_id: vakId }).select('id').single()) as { id: string }).id
      if (f.lks.length) check(await supabase.from('lesgroep_leerkrachten').insert(f.lks.map((k) => ({ lesgroep_id: lg, leerkracht_id: k }))))
      await ververs(); meld('Vak gekoppeld'); setVenster(null)
    } catch (e) { meld((e as Error).message, true) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <Kaart titel="Klassen" actie={<Knop klein variant="zacht" onClick={() => { setKlasFout(''); setKlas({ naam: '', richting: '', tit: [] }) }}><Plus className="size-4" />Klas</Knop>}>
        {perJaar(basis.klassen, (k) => k.naam).map(([jaar, klassen]) => (
        <div key={jaar} className="mb-2 last:mb-0">
        {basis.klassen.length > 3 && <p className="mb-1 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{jaarLabel(jaar)}</p>}
        <ul className="-mx-2">
          {klassen.map((k) => {
            const tit = (basis.titularissen.get(k.id) ?? []).map((x) => basis.leerkracht.get(x)).filter(Boolean) as Leerkracht[]
            const lln = basis.profielen.filter((p) => p.klas_id === k.id && p.rol === 'leerling').length
            return (
              <li key={k.id} className={cn('flex items-center rounded-xl', klasId === k.id ? 'bg-bord-soft' : 'hover:bg-surface-2')}>
                <button onClick={() => setKlasId(k.id)} aria-pressed={klasId === k.id} className={cn('min-w-0 flex-1 px-2 py-2 text-left', klasId === k.id && 'text-bord')}>
                  <span className="block font-medium">{k.naam}</span>
                  {k.richting && <span className="block text-xs text-muted">{k.richting}</span>}
                  <span className="block text-xs text-muted">{lln} {lln === 1 ? 'leerling' : 'leerlingen'}{tit.length ? ` · titularis ${lkNamen(tit)}` : ''}</span>
                </button>
                <button type="button" onClick={() => { setKlasFout(''); setKlas({ id: k.id, naam: k.naam, richting: k.richting ?? '', tit: basis.titularissen.get(k.id) ?? [] }) }}
                  className="mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink" aria-label={`${k.naam} bewerken`}><Pencil className="size-4" /></button>
              </li>
            )
          })}
        </ul>
        </div>
        ))}
        {!basis.klassen.length && <p className="py-4 text-center text-sm text-muted">Nog geen klassen.</p>}
      </Kaart>
      <Kaart titel={`Vakken in ${basis.klas.get(klasId)?.naam ?? ''}`}
        actie={<Knop klein variant="zacht" onClick={() => { setF({ ...f, naam: '', kort: '', vak_id: basis.vakken.find((v) => !groepen.some((g) => g.vak_id === v.id))?.id ?? NIEUW, lks: [] }); setVenster('lesgroep') }}><Plus className="size-4" />Vak</Knop>}>
        <ul className="-mx-2">
          {groepen.map((l) => {
            const vak = basis.vak.get(l.vak_id)
            const uren = basis.rooster.filter((r) => r.lesgroep_id === l.id).length
            const lks = basis.lkVanLesgroep(l.id)
            return (
              <li key={l.id}>
                <button type="button" onClick={() => setLkVan(l.id)} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2" aria-label={`${vak?.naam} aanpassen`}>
                  <VakBlok vak={vak} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{vak?.naam}</span>
                    <span className={cn('block truncate text-xs', lks.length ? 'text-muted' : 'text-oranje')}>{lks.length ? lkNamen(lks) : 'Nog geen leerkracht'} · {uren} {uren === 1 ? 'lesuur' : 'lesuren'}{(() => { const lok = [...new Set(basis.rooster.filter((r) => r.lesgroep_id === l.id).map((r) => r.lokaal).filter(Boolean))]; return lok.length ? ` · ${lok.slice(0, 3).join(', ')}${lok.length > 3 ? '…' : ''}` : '' })()}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
        {!groepen.length && <p className="py-4 text-center text-sm text-muted">Nog geen vakken in deze klas.</p>}
        <p className="mt-3 text-xs text-muted">Tik op een vak om alles aan te passen: naam, kleur, leerkrachten, lesuren en lokalen.</p>
      </Kaart>

      <VakBewerken lgId={lkVan} sluit={() => setLkVan(null)} />

      <Venster open={!!klas && !wisKlas} sluit={() => setKlas(null)} titel={klas?.id ? `${klas.naam || 'Klas'} bewerken` : 'Nieuwe klas'}
        voet={<>
          {klas?.id && <Knop variant="kaal" className="mr-auto px-3 text-rood" onClick={() => setWisKlas(true)}><Trash2 className="size-4" /><span className="hidden sm:inline">Verwijderen</span></Knop>}
          <Knop variant="rand" onClick={() => setKlas(null)}>Annuleren</Knop><Knop onClick={bewaarKlas}>{klas?.id ? 'Opslaan' : 'Toevoegen'}</Knop>
        </>}>
        {klas && (
          <form onSubmit={(e) => { e.preventDefault(); bewaarKlas() }} className="space-y-4">
            <Veld label="Naam" verplicht fout={klasFout || undefined}><Invoer value={klas.naam} onChange={(e) => setKlas({ ...klas, naam: e.target.value.toUpperCase() })} placeholder="Bv. 4LAT" /></Veld>
            <Veld label="Richting"><Invoer value={klas.richting} onChange={(e) => setKlas({ ...klas, richting: e.target.value })} placeholder="Bv. Latijn" /></Veld>
            <div>
              <p className="mb-1.5 text-sm font-medium">Klastitularis</p>
              <LeerkrachtKiezer gekozen={klas.tit} zet={(tit) => setKlas({ ...klas, tit })} label="Titularis kiezen" />
              <p className="mt-1.5 text-xs text-muted">De titularis schrijft de titulariscommentaar op het rapport.</p>
            </div>
            <button type="submit" hidden />
          </form>
        )}
      </Venster>
      <Venster open={wisKlas} sluit={() => setWisKlas(false)} titel={`${klas?.naam ?? 'Klas'} verwijderen?`}
        voet={<><Knop variant="rand" onClick={() => setWisKlas(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijderKlas}>Verwijderen</Knop></>}>
        {klas?.id && (() => {
          const lln = basis.profielen.filter((p) => p.klas_id === klas.id && p.rol === 'leerling').length
          const vakken = basis.lesgroepen.filter((l) => l.klas_id === klas.id).length
          return <p>{vakken} {vakken === 1 ? 'vak' : 'vakken'} van {klas.naam} verdwijnen, met hun lesuren, taken, toetsen, punten en materiaal. {lln ? `${lln} ${lln === 1 ? 'leerling blijft' : 'leerlingen blijven'} bestaan, maar ${lln === 1 ? 'zit' : 'zitten'} dan in geen klas meer. ` : ''}Dit kan niet ongedaan worden.</p>
        })()}
      </Venster>
      <Venster open={venster === 'lesgroep'} sluit={() => setVenster(null)} titel={`Vak toevoegen aan ${basis.klas.get(klasId)?.naam ?? ''}`}
        voet={<Knop onClick={voegVakToe} disabled={!f.vak_id}>Toevoegen</Knop>}>
        <div className="space-y-4">
          <Veld label="Vak"><Keuze value={f.vak_id} onChange={(e) => setF({ ...f, vak_id: e.target.value })}>{basis.vakken.filter((v) => !groepen.some((g) => g.vak_id === v.id)).map((v) => {
            const lks = [...new Set(basis.lesgroepen.filter((g) => g.vak_id === v.id).flatMap((g) => basis.lesgroepLk.get(g.id) ?? []))].map((k) => basis.leerkracht.get(k)).filter(Boolean) as Leerkracht[]
            const dubbel = basis.vakken.filter((x) => x.naam === v.naam).length > 1
            return <option key={v.id} value={v.id}>{v.naam}{dubbel || lks.length ? ` · ${lks.length ? lkNamen(lks) : 'nog geen leerkracht'}` : ''}</option>
          })}<option value={NIEUW}>+ Nieuw vak…</option></Keuze></Veld>
          {f.vak_id === NIEUW && (
            <div className="grid grid-cols-[minmax(0,1fr)_84px_64px] gap-3">
              <Veld label="Naam" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} placeholder="Bv. Latijn" /></Veld>
              <Veld label="Afkorting"><Invoer value={f.kort} maxLength={4} onChange={(e) => setF({ ...f, kort: e.target.value })} placeholder="LAT" /></Veld>
              <Veld label="Kleur"><Invoer type="color" value={f.kleur} onChange={(e) => setF({ ...f, kleur: e.target.value })} className="p-1" /></Veld>
            </div>
          )}
          <div><p className="mb-1.5 text-sm font-medium">Leerkrachten (mag later)</p><LeerkrachtKiezer gekozen={f.lks} zet={(lks) => setF({ ...f, lks })} label="Leerkracht kiezen" /></div>
        </div>
      </Venster>
    </div>
  )
}

/* ───────── Prikbord ───────── */
export function PrikbordBeheer() {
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
