import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { ArrowRight, LogOut, ShieldAlert } from 'lucide-react'
import { MijProvider, useSessie } from '../lib/data'
import { magIets, useRechten, type Niveau } from '../lib/rechten'
import { afmelden, andereAanmeldingen, gebruikAanmelding, supabase } from '../lib/supabase'
import { aanmeldenMet } from '../lib/aanmelden'
import { BeheerCtx, Invoer, Kaart, Knop, Laden, Segment, Veld } from '../components/ui'
import { Shell, BeheerLogo, krijtUrl } from './Shell'
import { SECTIES } from './onderdelen'
import { Overzicht } from './Overzicht'
import { EigenWachtwoord } from '../components/EigenWachtwoord'
import { Rollen } from './Rollen'

const lui = <T,>(f: () => Promise<T>, k: keyof T) => lazy(async () => ({ default: (await f())[k] as React.ComponentType }))
const Gebruikers = lui(() => import('../pages/Beheer'), 'Gebruikers')
const Leerkrachten = lui(() => import('../pages/Beheer'), 'Leerkrachten')
const Klassen = lui(() => import('../pages/Beheer'), 'Klassen')
const PrikbordBeheer = lui(() => import('../pages/Beheer'), 'PrikbordBeheer')
const RoosterBeheer = lui(() => import('../pages/RoosterBeheer'), 'RoosterBeheer')
const VakantieBeheer = lui(() => import('../components/VakantieBeheer'), 'VakantieBeheer')
const ActiviteitBeheer = lui(() => import('../components/Activiteiten'), 'ActiviteitBeheer')
const Examens = lui(() => import('../pages/Examens'), 'Examens')
const Afwezigheden = lui(() => import('../pages/Afwezigheden'), 'Afwezigheden')
const Rapport = lui(() => import('../pages/Rapport'), 'Rapport')
const RapportBeheer = lui(() => import('../components/RapportBeheer'), 'RapportBeheer')
const OnderwerpOverzicht = lui(() => import('../components/OnderwerpOverzicht'), 'OnderwerpOverzicht')

/* ───────── Aanmelden ───────── */
function Aanmelden() {
  const [wie, setWie] = useState('')
  const [ww, setWw] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [andere] = useState(andereAanmeldingen)
  useEffect(() => { document.title = 'Aanmelden · Krijt Beheer' }, [])
  const meldAan = async (e: React.FormEvent) => {
    e.preventDefault()
    setFout(''); setBezig(true)
    setFout((await aanmeldenMet(supabase, wie, ww)) ?? '')
    setBezig(false)
  }
  return (
    <div className="grid min-h-dvh md:grid-cols-[minmax(340px,0.9fr)_1fr]">
      <div className="zijbalk relative flex flex-col justify-between overflow-hidden px-6 pt-[max(1.5rem,var(--safe-t))] pb-8 md:px-12 md:py-12">
        <BeheerLogo />
        <div className="mt-10 hidden md:block">
          <p className="max-w-md text-[34px] leading-[1.1] font-semibold tracking-tight text-white text-balance">De school in één overzicht.</p>
          <p className="mt-4 max-w-sm text-[var(--zijbalk-zacht)]">Accounts, lessenrooster, examens, afwezigheden en rapporten. Voor de directie en wie zij rechten geeft.</p>
        </div>
        <Raster />
      </div>
      <main className="flex flex-col bg-bg px-5 py-8 sm:px-10">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center md:py-10">
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Aanmelden</h1>
          <p className="mt-1.5 text-muted">Met je account van Krijt.</p>
          {andere.length > 0 && (
            <ul className="mt-6 space-y-1.5">
              {andere.map((a) => (
                <li key={a.slot}>
                  <button type="button" onClick={() => gebruikAanmelding(a.slot)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left hover:border-bord">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">Verder als {a.naam.split(' · ')[0]}</span><span className="block truncate text-xs text-muted">{a.naam.split(' · ')[1]}</span></span>
                    <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={meldAan} className="mt-6 space-y-4">
            <Veld label="E-mailadres of gebruikersnaam">
              <Invoer type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={wie} onChange={(e) => setWie(e.target.value)} required />
            </Veld>
            <Veld label="Wachtwoord">
              <Invoer type="password" autoComplete="current-password" value={ww} onChange={(e) => setWw(e.target.value)} required />
            </Veld>
            {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
            <Knop type="submit" className="w-full" bezig={bezig}>Aanmelden <ArrowRight className="size-4" /></Knop>
          </form>
          <a href={krijtUrl()} className="mt-6 text-center text-sm font-medium text-bord hover:underline">Naar Krijt</a>
        </div>
      </main>
    </div>
  )
}

/** Fijn raster als achtergrond van het donkere vlak */
function Raster() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[.07]" aria-hidden>
      <defs><pattern id="raster" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#fff" strokeWidth="1" /></pattern></defs>
      <rect width="100%" height="100%" fill="url(#raster)" />
    </svg>
  )
}

function Melding({ titel, tekst }: { titel: string; tekst: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg p-6 text-center">
      <div className="zijbalk rounded-2xl px-4 py-3"><BeheerLogo /></div>
      <ShieldAlert className="mt-4 size-8 text-muted" aria-hidden />
      <h1 className="text-xl font-semibold">{titel}</h1>
      <p className="max-w-sm text-muted">{tekst}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <a href={krijtUrl()}><Knop variant="rand" tabIndex={-1}>Naar Krijt</Knop></a>
        <Knop variant="kaal" onClick={() => afmelden()}><LogOut className="size-4" />Afmelden</Knop>
      </div>
    </div>
  )
}

function Splash() {
  return <div className="flex min-h-dvh items-center justify-center bg-bg"><div className="zijbalk animate-pulse rounded-2xl px-4 py-3"><BeheerLogo /></div></div>
}

/* ───────── Een onderdeel: enkel met het juiste recht; met enkel bekijken werken de knoppen om te bewaren niet ───────── */
function Onderdeel({ pad, children }: { pad: string; children: ReactNode }) {
  const rechten = useRechten().data ?? {}
  const s = SECTIES.find((x) => x.pad === pad)!
  const niveau: Niveau | undefined = s.recht ? rechten[s.recht] : 'aanpassen'
  if (!niveau) return <Kaart><p className="py-6 text-center text-muted">Je hebt geen toegang tot {s.label.toLowerCase()}.</p></Kaart>
  return (
    <BeheerCtx.Provider value={{ kop: false, lezen: niveau === 'bekijken' }}>
      {niveau === 'bekijken' && (
        <p role="status" className="mb-4 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-muted">Je kan dit onderdeel <b className="text-ink">enkel bekijken</b>. Wil je iets aanpassen, vraag het dan aan de directie.</p>
      )}
      <Suspense fallback={<Laden regels={5} />}>{children}</Suspense>
    </BeheerCtx.Provider>
  )
}

function RapportenSectie() {
  const [tab, setTab] = useSearchTab<'bekijken' | 'periodes'>('bekijken')
  return (
    <>
      <div className="mb-4"><Segment<'bekijken' | 'periodes'> label="Rapporten" waarde={tab} kies={setTab} opties={[{ w: 'bekijken', label: 'Rapporten bekijken' }, { w: 'periodes', label: 'Rapportperiodes' }]} /></div>
      {tab === 'bekijken' ? <Rapport /> : <RapportBeheer />}
    </>
  )
}
function useSearchTab<T extends string>(standaard: T): [T, (t: T) => void] {
  const [sp, setSp] = useSearchParams()
  return [(sp.get('tab') as T) || standaard, (t) => setSp(t === standaard ? {} : { tab: t }, { replace: true })]
}

export function BeheerApp() {
  const sessie = useSessie()
  const rechten = useRechten(!!sessie)
  if (sessie === undefined) return <Splash />
  if (!sessie) return <Aanmelden />
  if (sessie.user.user_metadata?.nieuw_wachtwoord === true) {
    return <EigenWachtwoord voornaam={sessie.user.user_metadata?.voornaam} uid={sessie.user.id} logo={<span className="zijbalk inline-flex rounded-2xl px-3 py-2"><BeheerLogo /></span>} />
  }
  if (rechten.isLoading) return <Splash />
  if (!magIets(rechten.data)) {
    return <Melding titel="Geen toegang tot Krijt Beheer" tekst="Dit is voor de directie en voor wie van de directie rechten kreeg. Vraag de directie als je iets moet kunnen beheren." />
  }
  return (
    <MijProvider uid={sessie.user.id} alsBeheer laden={<Splash />}
      geenProfiel={<Melding titel="Je account hoort bij geen school" tekst="Vraag de directie om je account in orde te brengen." />}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overzicht />} />
          <Route path="accounts" element={<Onderdeel pad="accounts"><Gebruikers /></Onderdeel>} />
          <Route path="leerkrachten" element={<Onderdeel pad="leerkrachten"><Leerkrachten /></Onderdeel>} />
          <Route path="rollen" element={<Onderdeel pad="rollen"><Rollen /></Onderdeel>} />
          <Route path="klassen" element={<Onderdeel pad="klassen"><Klassen /></Onderdeel>} />
          <Route path="rooster" element={<Onderdeel pad="rooster"><RoosterBeheer /></Onderdeel>} />
          <Route path="vakanties" element={<Onderdeel pad="vakanties"><VakantieBeheer /></Onderdeel>} />
          <Route path="activiteiten" element={<Onderdeel pad="activiteiten"><ActiviteitBeheer /></Onderdeel>} />
          <Route path="prikbord" element={<Onderdeel pad="prikbord"><PrikbordBeheer /></Onderdeel>} />
          <Route path="examens" element={<Onderdeel pad="examens"><Examens /></Onderdeel>} />
          <Route path="afwezigheden" element={<Onderdeel pad="afwezigheden"><Afwezigheden /></Onderdeel>} />
          <Route path="rapporten" element={<Onderdeel pad="rapporten"><RapportenSectie /></Onderdeel>} />
          <Route path="lesonderwerpen" element={<Onderdeel pad="lesonderwerpen"><OnderwerpOverzicht /></Onderdeel>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MijProvider>
  )
}
