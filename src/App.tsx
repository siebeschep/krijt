import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { schoonGebruikersnaam } from './components/Gebruikersnaam'
import { MijProvider, useMij, useSessie } from './lib/data'
import { afmelden, supabase } from './lib/supabase'
import type { Rol } from './lib/types'
import { Layout, Logo } from './components/Layout'
import { Invoer, Knop, Veld } from './components/ui'
import { Login } from './pages/Login'
import { Vandaag } from './pages/Vandaag'
import { Laden } from './components/ui'

const Agenda = lazy(() => import('./pages/Agenda').then((m) => ({ default: m.Agenda })))
const Taken = lazy(() => import('./pages/Taken').then((m) => ({ default: m.Taken })))
const Punten = lazy(() => import('./pages/Punten').then((m) => ({ default: m.Punten })))
const Rapport = lazy(() => import('./pages/Rapport').then((m) => ({ default: m.Rapport })))
const Afwezigheden = lazy(() => import('./pages/Afwezigheden').then((m) => ({ default: m.Afwezigheden })))
const Examens = lazy(() => import('./pages/Examens').then((m) => ({ default: m.Examens })))
const Berichten = lazy(() => import('./pages/Berichten').then((m) => ({ default: m.Berichten })))
const Vakken = lazy(() => import('./pages/Vakken').then((m) => ({ default: m.Vakken })))
const VakDetail = lazy(() => import('./pages/Vakken').then((m) => ({ default: m.VakDetail })))
const Studieplanner = lazy(() => import('./pages/Studieplanner').then((m) => ({ default: m.Studieplanner })))
const Beheer = lazy(() => import('./pages/Beheer').then((m) => ({ default: m.Beheer })))
const Profiel = lazy(() => import('./pages/Profiel').then((m) => ({ default: m.Profiel })))
const L = ({ c }: { c: React.ReactNode }) => <Suspense fallback={<Laden regels={4} />}>{c}</Suspense>

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="animate-pulse"><Logo /></div>
    </div>
  )
}

function GeenToegang() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo />
      <p className="max-w-sm text-muted">Je account is nog niet gekoppeld aan een school. Vraag de directie of het secretariaat om je rol in te stellen.</p>
      <Knop variant="rand" onClick={() => afmelden()}>Afmelden</Knop>
    </div>
  )
}

/** Bij de eerste aanmelding (of na een nieuw startwachtwoord) kiest iedereen eerst een eigen wachtwoord. */
function EigenWachtwoord({ voornaam, uid }: { voornaam?: string; uid: string }) {
  const [gnaam, setGnaam] = useState<string | null>(null)
  const [oudeNaam, setOudeNaam] = useState('')
  useEffect(() => {
    supabase.from('gebruikersnamen').select('naam').eq('profiel_id', uid).maybeSingle().then(({ data }) => { setOudeNaam(data?.naam ?? ''); setGnaam((g) => g ?? data?.naam ?? '') })
  }, [uid])
  const [ww, setWw] = useState('')
  const [ww2, setWw2] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const bewaar = async (e: FormEvent) => {
    e.preventDefault()
    if (ww.length < 8) return setFout('Kies minstens 8 tekens.')
    if (ww !== ww2) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setFout(''); setBezig(true)
    if (gnaam && gnaam !== oudeNaam) {
      const { error } = await supabase.rpc('zet_gebruikersnaam', { p_naam: gnaam })
      if (error) { setBezig(false); return setFout(error.message) }
    }
    const { error } = await supabase.auth.updateUser({ password: ww, data: { nieuw_wachtwoord: false } })
    setBezig(false)
    if (error) setFout(/same|different/i.test(error.message) ? 'Kies een ander wachtwoord dan je startwachtwoord.' : error.message)
  }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-5">
      <form onSubmit={bewaar} className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 shadow-sm">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">{voornaam ? `Welkom, ${voornaam}` : 'Welkom'}</h1>
        <p className="mt-1 mb-5 text-muted">Je meldde aan met een startwachtwoord van school. Kies nu een wachtwoord dat alleen jij kent.</p>
        <div className="space-y-4">
          <Veld label="Nieuw wachtwoord" hint="Minstens 8 tekens."><Invoer type="password" autoComplete="new-password" value={ww} onChange={(e) => setWw(e.target.value)} autoFocus /></Veld>
          <Veld label="Herhaal je wachtwoord" fout={fout || undefined}><Invoer type="password" autoComplete="new-password" value={ww2} onChange={(e) => setWw2(e.target.value)} /></Veld>
          <Veld label="Gebruikersnaam (mag je zelf kiezen)" hint="Om voortaan aan te melden zonder e-mailadres. Kleine letters, cijfers, punt, - of _.">
            <Invoer value={gnaam ?? ''} onChange={(e) => setGnaam(schoonGebruikersnaam(e.target.value))} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} placeholder="bv. an.desmet" />
          </Veld>
        </div>
        <Knop type="submit" bezig={bezig} className="mt-5 w-full">Wachtwoord opslaan</Knop>
        <button type="button" onClick={() => afmelden()} className="mt-3 min-h-11 w-full text-sm font-medium text-muted hover:text-ink">Afmelden</button>
      </form>
    </main>
  )
}

function Enkel({ rollen, children }: { rollen: Rol[]; children: React.ReactNode }) {
  const { rol } = useMij()
  return rollen.includes(rol) ? <>{children}</> : <Navigate to="/" replace />
}

export default function App() {
  const sessie = useSessie()
  if (sessie === undefined) return <Splash />
  if (!sessie) return <Login />
  if (sessie.user.user_metadata?.nieuw_wachtwoord === true) return <EigenWachtwoord voornaam={sessie.user.user_metadata?.voornaam} uid={sessie.user.id} />
  return (
    <MijProvider uid={sessie.user.id} laden={<Splash />} geenProfiel={<GeenToegang />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Vandaag />} />
          <Route path="agenda" element={<L c={<Agenda />} />} />
          <Route path="taken" element={<Enkel rollen={['leerling', 'ouder']}><L c={<Taken />} /></Enkel>} />
          <Route path="resultaten" element={<L c={<Punten />} />} />
          <Route path="punten" element={<Navigate to="/resultaten" replace />} />
          <Route path="rapport" element={<L c={<Rapport />} />} />
          <Route path="afwezigheden" element={<L c={<Afwezigheden />} />} />
          <Route path="examens" element={<L c={<Examens />} />} />
          <Route path="berichten" element={<L c={<Berichten />} />} />
          <Route path="berichten/:draad" element={<L c={<Berichten />} />} />
          <Route path="vakken" element={<Enkel rollen={['leerling', 'leerkracht', 'admin']}><L c={<Vakken />} /></Enkel>} />
          <Route path="vakken/:id" element={<Enkel rollen={['leerling', 'leerkracht', 'admin']}><L c={<VakDetail />} /></Enkel>} />
          <Route path="planner" element={<Enkel rollen={['leerling', 'ouder']}><L c={<Studieplanner />} /></Enkel>} />
          <Route path="beheer" element={<Enkel rollen={['admin']}><L c={<Beheer />} /></Enkel>} />
          <Route path="profiel" element={<L c={<Profiel />} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MijProvider>
  )
}
