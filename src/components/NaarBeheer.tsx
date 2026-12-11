import { useContext, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowUpRight, Settings2 } from 'lucide-react'
import { BeheerCtx, Kaart, Knop, Laden, PaginaKop } from './ui'

export const beheerUrl = (pad = '') => import.meta.env.BASE_URL + 'beheer/' + pad
/** Draait dit onderdeel in Krijt Beheer (en niet in Krijt zelf)? */
export const useInBeheerApp = () => useContext(BeheerCtx).kop === false

const OUDE_TABS: Record<string, string> = { mensen: 'accounts', onderwerpen: 'lesonderwerpen' }

/** Oude links naar /beheer (ook /beheer#rooster) openen Krijt Beheer. */
export function NaarBeheer() {
  const loc = useLocation()
  useEffect(() => {
    const sub = loc.pathname.replace(/^\/beheer\/?/, '') || loc.hash.replace('#', '')
    location.replace(beheerUrl(OUDE_TABS[sub] ?? sub))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <Laden regels={2} />
}

/** Voor de directie in Krijt: dit beheer je voortaan in Krijt Beheer. */
export function BeheerKaart({ titel, pad, tekst }: { titel: string; pad: string; tekst: string }) {
  return (
    <>
      <PaginaKop titel={titel} />
      <Kaart>
        <div className="flex flex-col items-start gap-4 py-2 sm:flex-row sm:items-center">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-bord-soft text-bord"><Settings2 className="size-5" aria-hidden /></span>
          <p className="min-w-0 flex-1 text-muted">{tekst}</p>
          <a href={beheerUrl(pad)} className="shrink-0"><Knop tabIndex={-1}>Open Krijt Beheer<ArrowUpRight className="size-4" /></Knop></a>
        </div>
      </Kaart>
    </>
  )
}
