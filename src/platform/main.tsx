import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../index.css'
import './platform.css'
import { MeldProvider } from '../components/ui'
import { PlatformApp } from './App'

// Na vernieuwen van een diepe link (bv. /platform/scholen) stuurt 404.html ons hierheen met het pad apart bewaard
try {
  const pad = sessionStorage.getItem('krijt-pad-platform')
  if (pad) { sessionStorage.removeItem('krijt-pad-platform'); history.replaceState(null, '', import.meta.env.BASE_URL + 'platform' + pad) }
} catch { /* */ }

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter basename={import.meta.env.BASE_URL + 'platform'}>
        <MeldProvider>
          <PlatformApp />
        </MeldProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
