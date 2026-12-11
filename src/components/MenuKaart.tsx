import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Home, MoreHorizontal, RotateCcw } from 'lucide-react'
import { useMij } from '../lib/data'
import { inVolgorde, MAX_BALK, STANDAARD_BALK, useMenu, type Menu } from '../lib/menu'
import { vertaalFout } from '../lib/supabase'
import { cn } from '../lib/utils'
import { huidigeExamenperiode } from '../lib/examens'
import { EXAMENS, menuBasis, useBeheerToegang } from './Layout'
import { IconKnop, Kaart, Knop, Segment, useMeld } from './ui'

/** Profiel → Menu: volgorde kiezen (pijltjes of slepen) en welke knoppen onderaan op de gsm staan. */
export function MenuKaart() {
  const { ik, rol, basis: schoolBasis } = useMij()
  const { menu, bron, bewaar } = useMenu(ik.id)
  const meld = useMeld()
  const basis = menuBasis(rol, useBeheerToegang(rol))
  const [waar, setWaar] = useState<'account' | 'toestel'>(bron)
  useEffect(() => setWaar(bron), [bron])
  const [stem, setStem] = useState('')
  // Tijdens (de aanloop naar) de examens staat Examens tijdelijk vooraan, net als in het menu zelf
  const examenVoor = rol !== 'admin' && !!huidigeExamenperiode(schoolBasis, rol === 'leerkracht' ? 21 : 14, rol === 'leerkracht')
  const [sleep, setSleep] = useState<{ pad: string; volgorde: string[] } | null>(null)
  const lijstRef = useRef<HTMLOListElement>(null)

  const geordend = inVolgorde(basis, menu?.volgorde ?? [])
  const volgorde = sleep?.volgorde ?? geordend.map((n) => n.pad)
  const lijst = volgorde.map((p) => basis.find((n) => n.pad === p)!).filter(Boolean)
  const balk = (menu?.balk ?? STANDAARD_BALK).filter((p) => basis.some((n) => n.pad === p))
  const inBalk = [...(examenVoor ? [EXAMENS] : []), ...lijst.filter((n) => balk.includes(n.pad))].slice(0, MAX_BALK)

  async function zet(m: Menu | null, w = waar) {
    try { await bewaar(m, w) } catch (e) { meld(vertaalFout((e as Error).message), true) }
  }
  const zetVolgorde = (v: string[]) => zet({ volgorde: v, balk })
  const verplaats = (pad: string, stap: number) => {
    const v = [...volgorde]
    const i = v.indexOf(pad)
    const j = i + stap
    if (j < 0 || j >= v.length) return
    v.splice(i, 1)
    v.splice(j, 0, pad)
    zetVolgorde(v)
    setStem(`${basis.find((n) => n.pad === pad)?.label}: plaats ${j + 2} van ${v.length + 1}`)
  }
  const wisselBalk = (pad: string) => {
    const aan = balk.includes(pad)
    if (!aan && balk.length >= MAX_BALK) return meld(`Onderaan passen maximaal ${MAX_BALK} knoppen naast Vandaag en Meer.`, true)
    zet({ volgorde, balk: aan ? balk.filter((p) => p !== pad) : [...balk, pad] })
  }
  const kiesWaar = (w: 'account' | 'toestel') => {
    setWaar(w)
    // De indeling die je nu ziet, gaat mee naar de nieuwe plek
    zet({ volgorde, balk }, w)
    meld(w === 'toestel' ? 'Deze indeling geldt nu enkel op dit toestel.' : 'Deze indeling geldt nu op al je toestellen.')
  }

  // Slepen aan het handvat: werkt met muis, vinger en pen
  function startSleep(e: ReactPointerEvent<HTMLButtonElement>, pad: string) {
    if (e.button !== 0) return
    e.preventDefault()
    const knop = e.currentTarget
    knop.setPointerCapture(e.pointerId)
    let v = [...volgorde]
    setSleep({ pad, volgorde: v })
    const beweeg = (ev: PointerEvent) => {
      const rijen = [...(lijstRef.current?.querySelectorAll<HTMLElement>('[data-pad]') ?? [])]
      const plek = rijen.filter((r) => {
        if (r.dataset.pad === pad) return false
        const b = r.getBoundingClientRect()
        return b.top + b.height / 2 < ev.clientY
      }).length
      if (v.indexOf(pad) === plek) return
      v = v.filter((p) => p !== pad)
      v.splice(plek, 0, pad)
      setSleep({ pad, volgorde: v })
    }
    const stop = () => {
      knop.removeEventListener('pointermove', beweeg)
      knop.removeEventListener('pointerup', stop)
      knop.removeEventListener('pointercancel', stop)
      setSleep(null)
      if (v.join() !== geordend.map((n) => n.pad).join()) zetVolgorde(v)
    }
    knop.addEventListener('pointermove', beweeg)
    knop.addEventListener('pointerup', stop)
    knop.addEventListener('pointercancel', stop)
  }

  return (
    <Kaart titel="Menu" actie={menu && <Knop variant="rand" klein onClick={() => { zet(null); meld('Standaardmenu teruggezet') }}><RotateCcw className="size-4" />Standaard</Knop>}>
      <p className="mb-3 text-sm text-muted"><span className="md:hidden">Kies de volgorde en welke knoppen onderaan op je gsm staan.</span><span className="hidden md:inline">Kies de volgorde van je menu.</span> Vandaag staat altijd eerst.</p>
      <p className="sr-only" aria-live="polite">{stem}</p>
      <Segment label="Waar geldt deze indeling?" waarde={waar} kies={kiesWaar} className="mb-4"
        opties={[{ w: 'account', label: 'Alle toestellen' }, { w: 'toestel', label: 'Enkel dit toestel' }]} />

      <div className="mb-4 rounded-xl bg-surface-2 p-2 md:hidden" role="img" aria-label={`Onderaan op je gsm: ${['Vandaag', ...inBalk.map((n) => n.label), 'Meer'].join(', ')}`}>
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${inBalk.length + 2}, minmax(0, 1fr))` }}>
          {[{ pad: '/', label: 'Vandaag', icoon: Home }, ...inBalk, { pad: 'meer', label: 'Meer', icoon: MoreHorizontal }].map((n) => (
            <div key={n.pad} className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg bg-surface py-1.5 text-muted">
              <n.icoon className="size-4" aria-hidden />
              <span className="max-w-full truncate px-0.5 text-[10px] font-medium">{'kort' in n && n.kort ? n.kort : n.label}</span>
            </div>
          ))}
        </div>
      </div>

      <ol ref={lijstRef} className="space-y-1.5">
        <li className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-2 py-2 text-sm text-muted">
          <span className="flex size-9 items-center justify-center"><Home className="size-4" aria-hidden /></span>
          <span className="flex-1 font-medium">Vandaag</span>
          <span className="pr-2 text-xs">altijd eerst</span>
        </li>
        {lijst.map((n, i) => {
          const aan = balk.includes(n.pad)
          const vol = !aan && balk.length >= MAX_BALK
          return (
            <li key={n.pad} data-pad={n.pad}
              className={cn('flex items-center gap-1 rounded-xl border border-line bg-surface py-1 pr-1 pl-0.5 transition-shadow md:py-1.5', sleep?.pad === n.pad && 'relative z-10 shadow-lg ring-2 ring-bord')}>
              <button type="button" aria-label={`${n.label} verslepen`} tabIndex={-1} onPointerDown={(e) => startSleep(e, n.pad)}
                className="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted active:cursor-grabbing md:hidden">
                <GripVertical className="size-4" aria-hidden />
              </button>
              <n.icoon className="size-4 shrink-0 text-muted md:ml-2.5" aria-hidden />
              <span className="min-w-0 flex-1 truncate pl-1.5 text-sm font-medium">{n.label}</span>
              <button type="button" role="switch" aria-checked={aan} onClick={() => wisselBalk(n.pad)} aria-disabled={vol}
                aria-label={`${n.label} onderaan op de gsm`}
                className={cn('h-8 shrink-0 rounded-lg px-2 text-xs font-medium whitespace-nowrap md:hidden', aan ? 'bg-bord-soft text-bord' : 'text-muted hover:bg-surface-2', vol && 'opacity-50')}>
                {aan ? 'Onderaan' : 'In Meer'}
              </button>
              <IconKnop label={`${n.label} omhoog`} disabled={i === 0} onClick={() => verplaats(n.pad, -1)} className="!size-8 max-[359px]:!w-7 disabled:opacity-30"><ArrowUp className="size-4" /></IconKnop>
              <IconKnop label={`${n.label} omlaag`} disabled={i === lijst.length - 1} onClick={() => verplaats(n.pad, 1)} className="!size-8 max-[359px]:!w-7 disabled:opacity-30"><ArrowDown className="size-4" /></IconKnop>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-xs text-muted num md:hidden">{balk.length} van {MAX_BALK} knoppen onderaan gekozen</p>
      {examenVoor && <p className="mt-1 text-xs text-muted">Tijdens de examens staat Examens tijdelijk vooraan<span className="md:hidden">, ook onderaan op je gsm</span>. Daarna zie je weer je eigen indeling.</p>}
    </Kaart>
  )
}
