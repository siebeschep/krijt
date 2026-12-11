import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { EigenWachtwoord } from './components/EigenWachtwoord'
import { MijProvider, useMij, useSessie } from './lib/data'
import { afmelden } from './lib/supabase'
import type { Rol } from './lib/types'
import { Layout, Logo } from './components/Layout'
import { Knop } from './components/ui'
import { Login } from './pages/Login'
import { Vandaag } from './pages/Vandaag'
import { Laden } from './components/ui'
import { NaarBeheer } from './components/NaarBeheer'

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
          <Route path="beheer/*" element={<NaarBeheer />} />
          <Route path="profiel" element={<L c={<Profiel />} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MijProvider>
  )
}
