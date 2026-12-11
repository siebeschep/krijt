import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, ImagePlus, KeyRound, Lock, LockOpen, Plus, School as SchoolIcoon, UserPlus, X } from 'lucide-react'
import { check } from '../lib/fouten'
import { cn, naam, relTijd, schoonGebruikersnaam, volleNaam } from '../lib/utils'
import { Avatar, Invoer, Kaart, Keuze, Knop, Laden, Leeg, Schakelaar, Segment, Veld, Venster, useMeld } from '../components/ui'
import { RollenBeheer } from '../components/RollenBeheer'
import type { Profiel } from '../lib/types'
import { gebruikers, sb, type Personeel, type School } from './client'
import { useScholen } from './Gebruik'

const schooljaarNu = () => { const d = new Date(); const j = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${j}-${j + 1}` }
const wachtwoordVoorstel = () => {
  const w = ['krijt', 'bord', 'pen', 'les', 'map', 'boek', 'quiz', 'atlas', 'gom', 'passer']
  return `${w[Math.floor(Math.random() * w.length)]}-${w[Math.floor(Math.random() * w.length)]}-${Math.floor(100 + Math.random() * 900)}`
}

function SchoolMerk({ s, groot }: { s: Pick<School, 'naam' | 'afkorting' | 'kleur' | 'logo'>; groot?: boolean }) {
  return s.logo
    ? <img src={s.logo} alt="" className={cn('shrink-0 rounded-xl border border-line bg-white object-contain', groot ? 'size-14 p-1.5' : 'size-10 p-1')} />
    : <span className={cn('inline-flex shrink-0 items-center justify-center rounded-xl font-semibold text-white', groot ? 'size-14 text-lg' : 'size-10 text-sm')} style={{ background: s.kleur ?? '#0f5c4d' }}>{(s.afkorting || s.naam).slice(0, 3)}</span>
}

/* ───────── Lijst ───────── */
export function Scholen() {
  const scholen = useScholen()
  const [nieuw, setNieuw] = useState(false)
  return (
    <>
      <div className="mb-4 flex justify-end"><Knop onClick={() => setNieuw(true)}><Plus className="size-4" />School toevoegen</Knop></div>
      {scholen.isLoading ? <Laden regels={3} /> : !scholen.data?.length ? (
        <Kaart><Leeg icoon={<SchoolIcoon className="size-5" />} titel="Nog geen scholen" /></Kaart>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {scholen.data.map((s) => (
            <li key={s.id}>
              <Link to={`/scholen/${s.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-bord">
                <SchoolMerk s={s} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate font-semibold">{s.naam}</span>{!s.actief && <span className="shrink-0 rounded-md bg-rood-soft px-1.5 text-[11px] font-semibold text-rood">Gepauzeerd</span>}</span>
                  <span className="block text-sm text-muted">{s.leerlingen} leerlingen · {s.leerkrachten} leerkrachten · {s.directie} directie</span>
                  <span className="block text-xs text-muted">{s.schooljaar ? `Schooljaar ${s.schooljaar}` : 'Geen schooljaar'} · {s.laatst ? `laatst actief ${relTijd(s.laatst)}` : 'nog niemand aangemeld'}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {nieuw && <NieuweSchool scholen={scholen.data ?? []} sluit={() => setNieuw(false)} />}
    </>
  )
}

function NieuweSchool({ scholen, sluit }: { scholen: School[]; sluit: () => void }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const nav = useNavigate()
  const [f, setF] = useState({ naam: '', afkorting: '', schooljaar: schooljaarNu(), kopie: scholen[0]?.id ?? '' })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const maak = async () => {
    if (f.naam.trim().length < 2) return setFout('Vul de naam van de school in.')
    if (f.schooljaar && !/^\d{4}-\d{4}$/.test(f.schooljaar)) return setFout('Schooljaar zoals 2026-2027.')
    setFout(''); setBezig(true)
    try {
      const id = check(await sb.rpc('platform_school_maken', { p_naam: f.naam.trim(), p_afkorting: f.afkorting.trim(), p_kleur: '', p_schooljaar: f.schooljaar, p_kopieer_van: f.kopie || null })) as string
      await qc.invalidateQueries({ queryKey: ['platform'] })
      meld(`${f.naam.trim()} toegevoegd`)
      nav(`/scholen/${id}?tab=personeel`)
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel="School toevoegen" voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={maak} bezig={bezig}>School maken</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); maak() }} className="space-y-4">
        <Veld label="Naam van de school" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} maxLength={120} /></Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Afkorting"><Invoer value={f.afkorting} onChange={(e) => setF({ ...f, afkorting: e.target.value })} maxLength={12} placeholder="bv. KvRi" /></Veld>
          <Veld label="Schooljaar"><Invoer value={f.schooljaar} onChange={(e) => setF({ ...f, schooljaar: e.target.value })} placeholder="2026-2027" inputMode="numeric" /></Veld>
        </div>
        {scholen.length > 0 && (
          <Veld label="Lesuren en pauzes" hint="De directie kan ze nadien aanpassen in Krijt Beheer.">
            <Keuze value={f.kopie} onChange={(e) => setF({ ...f, kopie: e.target.value })}>
              <option value="">Leeg beginnen</option>
              {scholen.map((s) => <option key={s.id} value={s.id}>Overnemen van {s.naam}</option>)}
            </Keuze>
          </Veld>
        )}
        <p className="text-sm text-muted">Daarna maak je de eerste directie-account. Die richt de rest van de school in.</p>
        {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ───────── Eén school ───────── */
type Tab = 'instellingen' | 'personeel' | 'rollen'
export function SchoolDetail() {
  const { id } = useParams()
  const scholen = useScholen()
  const s = scholen.data?.find((x) => x.id === id)
  const [tab, setTab] = useState<Tab>(() => { const t = new URLSearchParams(location.search).get('tab'); return t === 'personeel' || t === 'rollen' ? t : 'instellingen' })
  const personeel = useQuery({ queryKey: ['platform', 'personeel', id], enabled: !!id, queryFn: async () => check(await sb.rpc('platform_personeel', { p_school: id })) as Personeel[] })
  if (scholen.isLoading) return <Laden regels={4} />
  if (!s) return <Kaart><Leeg titel="School niet gevonden" actie={<Link to="/scholen" className="text-bord">Terug naar de scholen</Link>} /></Kaart>
  const lijst = personeel.data ?? []
  return (
    <>
      <Link to="/scholen" className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Alle scholen</Link>
      <div className="mb-5 flex items-center gap-3">
        <SchoolMerk s={s} groot />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold">{s.naam}</h2>
          <p className="text-sm text-muted">{s.leerlingen} leerlingen · {s.leerkrachten} leerkrachten · {s.ouders} ouders · {s.directie} directie</p>
        </div>
      </div>
      <div className="mb-4"><Segment<Tab> raster label="Onderdeel" waarde={tab} kies={setTab} opties={[{ w: 'instellingen', label: 'Instellingen' }, { w: 'personeel', label: 'Personeel' }, { w: 'rollen', label: 'Rollen' }]} /></div>
      {tab === 'instellingen' && <Instellingen s={s} />}
      {tab === 'personeel' && <PersoneelLijst s={s} lijst={lijst} laden={personeel.isLoading} />}
      {tab === 'rollen' && (personeel.isLoading ? <Laden regels={4} /> : (
        <RollenBeheer client={sb} schoolId={s.id} personeel={lijst.filter((p) => p.rol === 'leerkracht')} directie={lijst.filter((p) => p.rol === 'admin')}
          directieUitleg="Directie-accounts maak je bij Personeel." />
      ))}
    </>
  )
}

/** Logo verkleinen tot max. 256 px (als PNG-gegevens in de databank) */
async function verklein(bestand: File): Promise<string> {
  const url = URL.createObjectURL(bestand)
  try {
    const img = await new Promise<HTMLImageElement>((ok, nee) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nee; i.src = url })
    const f = Math.min(1, 256 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } finally { URL.revokeObjectURL(url) }
}

function Instellingen({ s }: { s: School }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ naam: s.naam, afkorting: s.afkorting ?? '', schooljaar: s.schooljaar ?? '', kleur: s.kleur, logo: s.logo, actief: s.actief })
  useEffect(() => setF({ naam: s.naam, afkorting: s.afkorting ?? '', schooljaar: s.schooljaar ?? '', kleur: s.kleur, logo: s.logo, actief: s.actief }), [s])
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [pauze, setPauze] = useState(false)
  const bewaar = async (extra?: Partial<typeof f>) => {
    const g = { ...f, ...extra }
    if (g.naam.trim().length < 2) return setFout('Vul de naam van de school in.')
    if (g.schooljaar && !/^\d{4}-\d{4}$/.test(g.schooljaar)) return setFout('Schooljaar zoals 2026-2027.')
    setFout(''); setBezig(true)
    try {
      check(await sb.from('scholen').update({ naam: g.naam.trim(), afkorting: g.afkorting.trim() || null, schooljaar: g.schooljaar.trim() || null, kleur: g.kleur, logo: g.logo, actief: g.actief }).eq('id', s.id))
      await qc.invalidateQueries({ queryKey: ['platform'] })
      meld(extra?.actief === false ? `${g.naam} is gepauzeerd` : extra?.actief === true ? `${g.naam} is weer actief` : 'Opgeslagen')
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Kaart titel="Gegevens">
        <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
          <Veld label="Naam" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} maxLength={120} /></Veld>
          <div className="grid grid-cols-2 gap-3">
            <Veld label="Afkorting"><Invoer value={f.afkorting} onChange={(e) => setF({ ...f, afkorting: e.target.value })} maxLength={12} /></Veld>
            <Veld label="Schooljaar"><Invoer value={f.schooljaar} onChange={(e) => setF({ ...f, schooljaar: e.target.value })} placeholder="2026-2027" /></Veld>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Kleur in Krijt</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setF({ ...f, kleur: null })} aria-pressed={!f.kleur}
                className={cn('min-h-10 rounded-lg border px-3 text-sm font-medium', !f.kleur ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface')}>Standaard (groen)</button>
              <label className={cn('inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium', f.kleur ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface')}>
                <input type="color" value={f.kleur ?? '#1e3a5f'} onChange={(e) => setF({ ...f, kleur: e.target.value })} className="size-6 cursor-pointer rounded border-0 bg-transparent p-0" aria-label="Eigen kleur kiezen" />
                Eigen kleur
              </label>
            </div>
            <p className="mt-1 text-xs text-muted">Te lichte kleuren worden niet gebruikt, zodat tekst leesbaar blijft.</p>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Logo</p>
            <div className="flex flex-wrap items-center gap-3">
              <SchoolMerk s={{ ...s, ...f, afkorting: f.afkorting || null }} groot />
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2">
                <ImagePlus className="size-4" aria-hidden />{f.logo ? 'Ander logo' : 'Logo kiezen'}
                <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" onChange={async (e) => {
                  const b = e.target.files?.[0]; e.target.value = ''
                  if (!b) return
                  try { setF({ ...f, logo: await verklein(b) }) } catch { setFout('Dit bestand kon niet gelezen worden.') }
                }} />
              </label>
              {f.logo && <Knop type="button" variant="kaal" klein onClick={() => setF({ ...f, logo: null })}><X className="size-4" />Weghalen</Knop>}
            </div>
          </div>
          {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
          <div className="flex justify-end"><Knop type="submit" bezig={bezig}>Opslaan</Knop></div>
        </form>
      </Kaart>
      <Kaart titel="Toegang">
        <Schakelaar aan={f.actief} label="School actief" uitleg={f.actief ? 'Iedereen van deze school kan Krijt gebruiken.' : 'Gepauzeerd: niemand van deze school ziet nog iets. Er gaat niets verloren.'}
          zet={(v) => (v ? bewaar({ actief: true }).then(() => setF((x) => ({ ...x, actief: true }))) : setPauze(true))} />
      </Kaart>
      <Venster open={pauze} sluit={() => setPauze(false)} titel={`${s.naam} pauzeren?`}
        voet={<><Knop variant="rand" onClick={() => setPauze(false)}>Annuleren</Knop><Knop variant="gevaar" bezig={bezig} onClick={async () => { await bewaar({ actief: false }); setF((x) => ({ ...x, actief: false })); setPauze(false) }}>Pauzeren</Knop></>}>
        <p>Leerlingen, ouders, leerkrachten en directie van {s.naam} zien meteen niets meer in Krijt. Alle gegevens blijven bewaard; je kan de school op elk moment weer actief zetten.</p>
      </Venster>
    </div>
  )
}

function PersoneelLijst({ s, lijst, laden }: { s: School; lijst: Personeel[]; laden: boolean }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [nieuw, setNieuw] = useState(() => new URLSearchParams(location.search).get('tab') === 'personeel' && s.directie === 0)
  const [wie, setWie] = useState<Personeel | null>(null)
  const [zoek, setZoek] = useState('')
  const [bezig, setBezig] = useState(false)
  const [ww, setWw] = useState('')
  const ververs = () => qc.invalidateQueries({ queryKey: ['platform'] })
  const actie = async (body: Record<string, unknown>, tekst: string) => {
    setBezig(true)
    try { await gebruikers({ ...body, school_id: s.id }); await ververs(); meld(tekst); setWie(null); setWw('') } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const t = zoek.trim().toLowerCase()
  const getoond = lijst.filter((p) => !t || `${naam(p)} ${p.email ?? ''} ${p.gebruikersnaam ?? ''}`.toLowerCase().includes(t))
  const directie = getoond.filter((p) => p.rol === 'admin'), leerkrachten = getoond.filter((p) => p.rol === 'leerkracht')
  const Rij = ({ p }: { p: Personeel }) => (
    <li className="border-b border-line last:border-0">
      <button type="button" onClick={() => { setWie(p); setWw('') }} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2/60">
        <Avatar p={p as unknown as Profiel} klein />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2"><span className="truncate font-medium">{naam(p)}</span>
            {p.geblokkeerd && <span className="shrink-0 rounded-md bg-rood-soft px-1.5 text-[11px] font-semibold text-rood">Geblokkeerd</span>}
            {p.rollen.length > 0 && <span className="shrink-0 rounded-md bg-bord-soft px-1.5 text-[11px] font-semibold text-bord">{p.rollen.length === 1 ? '1 rol' : `${p.rollen.length} rollen`}</span>}
          </span>
          <span className="block truncate text-xs text-muted">{[p.email, p.gebruikersnaam && `@${p.gebruikersnaam}`, p.laatst ? `laatst ${relTijd(p.laatst)}` : 'nog nooit aangemeld'].filter(Boolean).join(' · ')}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  )
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoeken" aria-label="Personeel zoeken op naam of e-mail" className="!w-auto min-w-0 flex-1" />
        <Knop onClick={() => setNieuw(true)}><UserPlus className="size-4" />Directie-account</Knop>
      </div>
      {laden ? <Laden regels={4} /> : (
        <div className="space-y-4">
          <Kaart titel={`Directie (${directie.length})`} padding={false}>
            {directie.length ? <ul>{directie.map((p) => <Rij key={p.id} p={p} />)}</ul> : <p className="px-4 pb-4 text-sm text-muted md:px-5">Nog geen directie. Maak de eerste directie-account: die richt de school verder in.</p>}
          </Kaart>
          <Kaart titel={`Leerkrachten en personeel (${leerkrachten.length})`} padding={false}>
            {leerkrachten.length ? <ul>{leerkrachten.map((p) => <Rij key={p.id} p={p} />)}</ul> : <p className="px-4 pb-4 text-sm text-muted md:px-5">De directie maakt deze accounts aan in Krijt Beheer.</p>}
          </Kaart>
        </div>
      )}
      {nieuw && <NieuweDirectie school={s} sluit={() => setNieuw(false)} />}
      <Venster open={!!wie} sluit={() => setWie(null)} titel={wie ? naam(wie) : ''}>
        {wie && (
          <div className="space-y-5">
            <Gegevens p={wie} bezig={bezig} bewaar={(g) => actie({ actie: 'wijzig', id: wie.id, ...g }, 'Opgeslagen')} />
            <p className="text-sm text-muted">{wie.rol === 'admin' ? 'Directie' : 'Leerkracht'} · {wie.laatst ? `laatst aangemeld ${relTijd(wie.laatst)}` : 'nog nooit aangemeld'}</p>
            <div className="space-y-2">
              <p className="text-sm font-medium">Rol</p>
              <Knop variant="rand" bezig={bezig} onClick={() => actie({ actie: 'wijzig', id: wie.id, rol: wie.rol === 'admin' ? 'leerkracht' : 'admin', voornaam: wie.voornaam }, wie.rol === 'admin' ? `${wie.voornaam} is geen directie meer` : `${wie.voornaam} is nu directie`)}>
                {wie.rol === 'admin' ? 'Gewone leerkracht maken' : 'Directie maken'}
              </Knop>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Nieuw startwachtwoord</p>
              <p className="text-xs text-muted">Bij de volgende aanmelding kiest {wie.voornaam} zelf een nieuw wachtwoord.</p>
              <div className="flex gap-2">
                <Invoer value={ww} onChange={(e) => setWw(e.target.value)} placeholder="Minstens 8 tekens" autoComplete="off" autoCapitalize="none" aria-label="Nieuw startwachtwoord" />
                <Knop type="button" variant="rand" className="shrink-0" onClick={() => setWw(wachtwoordVoorstel())} aria-label="Wachtwoord voorstellen"><KeyRound className="size-4" /></Knop>
              </div>
              <Knop variant="rand" disabled={ww.length < 8} bezig={bezig} onClick={() => actie({ actie: 'wijzig', id: wie.id, wachtwoord: ww }, `Nieuw startwachtwoord voor ${wie.voornaam}: ${ww}`)}>Instellen</Knop>
            </div>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-sm font-medium">Toegang</p>
              <Knop variant={wie.geblokkeerd ? 'rand' : 'gevaar'} bezig={bezig} onClick={() => actie({ actie: 'blokkeer', id: wie.id, aan: !wie.geblokkeerd }, wie.geblokkeerd ? `${wie.voornaam} kan weer aanmelden` : `${wie.voornaam} is geblokkeerd`)}>
                {wie.geblokkeerd ? <><LockOpen className="size-4" />Deblokkeren</> : <><Lock className="size-4" />Blokkeren</>}
              </Knop>
            </div>
          </div>
        )}
      </Venster>
    </>
  )
}

/** Naam, e-mailadres en gebruikersnaam van een account aanpassen */
function Gegevens({ p, bezig, bewaar }: { p: Personeel; bezig: boolean; bewaar: (g: Record<string, string>) => void }) {
  const [f, setF] = useState({ voornaam: p.voornaam, achternaam: p.achternaam, email: p.email ?? '', gebruikersnaam: p.gebruikersnaam ?? '' })
  useEffect(() => setF({ voornaam: p.voornaam, achternaam: p.achternaam, email: p.email ?? '', gebruikersnaam: p.gebruikersnaam ?? '' }), [p])
  const veranderd: Record<string, string> = {}
  if (volleNaam(f.voornaam) !== p.voornaam) veranderd.voornaam = volleNaam(f.voornaam)
  if (volleNaam(f.achternaam) !== p.achternaam) veranderd.achternaam = volleNaam(f.achternaam)
  if (f.email.trim() && f.email.trim().toLowerCase() !== (p.email ?? '')) veranderd.email = f.email.trim().toLowerCase()
  if (f.gebruikersnaam !== (p.gebruikersnaam ?? '')) veranderd.gebruikersnaam = f.gebruikersnaam
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (Object.keys(veranderd).length) bewaar(veranderd) }} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Veld label="Voornaam"><Invoer value={f.voornaam} onChange={(e) => setF({ ...f, voornaam: e.target.value })} autoComplete="off" /></Veld>
        <Veld label="Achternaam"><Invoer value={f.achternaam} onChange={(e) => setF({ ...f, achternaam: e.target.value })} autoComplete="off" /></Veld>
      </div>
      <Veld label="E-mailadres"><Invoer type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoCapitalize="none" autoComplete="off" /></Veld>
      <Veld label="Gebruikersnaam"><Invoer value={f.gebruikersnaam} onChange={(e) => setF({ ...f, gebruikersnaam: schoonGebruikersnaam(e.target.value) })} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} autoComplete="off" /></Veld>
      <div className="flex justify-end"><Knop type="submit" bezig={bezig} disabled={!Object.keys(veranderd).length || !f.voornaam.trim()}>Opslaan</Knop></div>
    </form>
  )
}

function NieuweDirectie({ school, sluit }: { school: School; sluit: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ voornaam: '', achternaam: '', email: '', gebruikersnaam: '', wachtwoord: wachtwoordVoorstel() })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [klaar, setKlaar] = useState(false)
  const maak = async () => {
    if (!f.voornaam.trim()) return setFout('Vul een voornaam in.')
    if (!f.email.trim() && !f.gebruikersnaam.trim()) return setFout('Vul een e-mailadres of een gebruikersnaam in.')
    if (f.wachtwoord.length < 8) return setFout('Het startwachtwoord heeft minstens 8 tekens.')
    setFout(''); setBezig(true)
    try {
      await gebruikers({ actie: 'maak', school_id: school.id, rol: 'admin', voornaam: volleNaam(f.voornaam), achternaam: volleNaam(f.achternaam), email: f.email.trim() || undefined, gebruikersnaam: f.gebruikersnaam.trim() || undefined, wachtwoord: f.wachtwoord })
      await qc.invalidateQueries({ queryKey: ['platform'] })
      setKlaar(true)
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const site = location.origin + import.meta.env.BASE_URL
  if (klaar) return (
    <Venster open sluit={sluit} titel="Directie-account gemaakt" voet={<Knop onClick={sluit}>Klaar</Knop>}>
      <div className="space-y-3">
        <p>Geef dit door aan <b>{volleNaam(f.voornaam, f.achternaam)}</b>. Bij de eerste aanmelding kiest {f.voornaam.trim()} zelf een wachtwoord.</p>
        <dl className="rounded-xl bg-surface-2 p-3 text-sm">
          <dt className="text-muted">Krijt Beheer</dt><dd className="mb-2 font-medium break-all">{site}beheer/</dd>
          {f.gebruikersnaam && <><dt className="text-muted">Gebruikersnaam</dt><dd className="mb-2 font-medium">{f.gebruikersnaam}</dd></>}
          {f.email && <><dt className="text-muted">E-mailadres</dt><dd className="mb-2 font-medium break-all">{f.email.trim().toLowerCase()}</dd></>}
          <dt className="text-muted">Startwachtwoord</dt><dd className="font-mono text-base font-semibold">{f.wachtwoord}</dd>
        </dl>
      </div>
    </Venster>
  )
  return (
    <Venster open sluit={sluit} titel={`Directie-account voor ${school.naam}`} voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={maak} bezig={bezig}>Account maken</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); maak() }} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Voornaam" verplicht><Invoer value={f.voornaam} onChange={(e) => setF({ ...f, voornaam: e.target.value })} autoComplete="off" /></Veld>
          <Veld label="Achternaam"><Invoer value={f.achternaam} onChange={(e) => setF({ ...f, achternaam: e.target.value })} autoComplete="off" /></Veld>
        </div>
        <Veld label="E-mailadres"><Invoer type="email" inputMode="email" autoCapitalize="none" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Veld>
        <Veld label="Gebruikersnaam" hint="Mag leeg als er een e-mailadres is."><Invoer value={f.gebruikersnaam} onChange={(e) => setF({ ...f, gebruikersnaam: schoonGebruikersnaam(e.target.value) })} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={30} /></Veld>
        <Veld label="Startwachtwoord" hint="Bij de eerste aanmelding kiest de directeur zelf een eigen wachtwoord.">
          <div className="flex gap-2">
            <Invoer value={f.wachtwoord} onChange={(e) => setF({ ...f, wachtwoord: e.target.value })} autoComplete="off" autoCapitalize="none" aria-label="Startwachtwoord" />
            <Knop type="button" variant="rand" className="shrink-0" onClick={() => setF({ ...f, wachtwoord: wachtwoordVoorstel() })} aria-label="Wachtwoord voorstellen"><KeyRound className="size-4" /></Knop>
          </div>
        </Veld>
        {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}
