import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { MijProvider, useMij, useSessie } from './lib/data'
import { supabase } from './lib/supabase'
import type { Rol } from './lib/types'
import { Layout, Logo } from './components/Layout'
import { Knop } from './components/ui'
import { Login } from './pages/Login'
import { Vandaag } from './pages/Vandaag'
import { Laden } from './components/ui'

const Agenda = lazy(() => import('./pages/Agenda').then((m) => ({ default: m.Agenda })))
const Taken = lazy(() => import('./pages/Taken').then((m) => ({ default: m.Taken })))
const Punten = lazy(() => import('./pages/Punten').then((m) => ({ default: m.Punten })))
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
      <Knop variant="rand" onClick={() => supabase.auth.signOut()}>Afmelden</Knop>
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
  return (
    <MijProvider uid={sessie.user.id} laden={<Splash />} geenProfiel={<GeenToegang />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Vandaag />} />
          <Route path="agenda" element={<L c={<Agenda />} />} />
          <Route path="taken" element={<Enkel rollen={['leerling', 'ouder']}><L c={<Taken />} /></Enkel>} />
          <Route path="punten" element={<L c={<Punten />} />} />
          <Route path="berichten" element={<L c={<Berichten />} />} />
          <Route path="berichten/:draad" element={<L c={<Berichten />} />} />
          <Route path="vakken" element={<L c={<Vakken />} />} />
          <Route path="vakken/:id" element={<L c={<VakDetail />} />} />
          <Route path="planner" element={<Enkel rollen={['leerling', 'ouder']}><L c={<Studieplanner />} /></Enkel>} />
          <Route path="beheer" element={<Enkel rollen={['admin']}><L c={<Beheer />} /></Enkel>} />
          <Route path="profiel" element={<L c={<Profiel />} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MijProvider>
  )
}
