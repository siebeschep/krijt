import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App'
import { SessieProvider } from './lib/data'
import { MeldProvider } from './components/ui'
import { Foutgrens } from './components/Foutgrens'
import { registreer } from './lib/push'

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <SessieProvider>
          <MeldProvider>
            <Foutgrens>
              <App />
            </Foutgrens>
          </MeldProvider>
        </SessieProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

// Service worker voor pushmeldingen (enkel in de gepubliceerde app)
if (import.meta.env.PROD) registreer()?.catch(() => { /* geen meldingen mogelijk */ })
