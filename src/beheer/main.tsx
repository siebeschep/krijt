import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../index.css'
import './beheer.css'
import { SessieProvider } from '../lib/data'
import { MeldProvider } from '../components/ui'
import { Foutgrens } from '../components/Foutgrens'
import { BeheerApp } from './App'

// Na vernieuwen van een diepe link (bv. /beheer/rooster) stuurt 404.html ons hierheen met het pad apart bewaard
try {
  const pad = sessionStorage.getItem('krijt-pad-beheer')
  if (pad) { sessionStorage.removeItem('krijt-pad-beheer'); history.replaceState(null, '', import.meta.env.BASE_URL + 'beheer' + pad) }
} catch { /* */ }

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter basename={import.meta.env.BASE_URL + 'beheer'}>
        <SessieProvider>
          <MeldProvider>
            <Foutgrens>
              <BeheerApp />
            </Foutgrens>
          </MeldProvider>
        </SessieProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
