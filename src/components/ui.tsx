import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, Check, CalendarDays } from 'lucide-react'
import { cn, fmt, initialen, TYPE_META } from '../lib/utils'
import type { ItemType, Profiel, Vak } from '../lib/types'

/* ───────── Beheer-app: eigen paginakop, en onderdelen die je enkel mag bekijken ───────── */
export const BeheerCtx = createContext<{ kop?: boolean; lezen?: boolean }>({})

/* ───────── Knoppen ───────── */
type KnopVariant = 'primair' | 'zacht' | 'rand' | 'kaal' | 'gevaar'
export function Knop({ variant = 'primair', klein, bezig, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: KnopVariant; klein?: boolean; bezig?: boolean }) {
  // Enkel bekijken: knoppen die iets bewaren, maken of wissen werken niet
  const lezen = useContext(BeheerCtx).lezen && (variant === 'primair' || variant === 'gevaar' || p.type === 'submit')
  return (
    <button
      {...p}
      title={lezen ? 'Je kan dit onderdeel enkel bekijken' : p.title}
      disabled={p.disabled || bezig || lezen}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors select-none disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
        klein ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]',
        variant === 'primair' && 'bg-bord text-bord-ink hover:brightness-110 active:brightness-95',
        variant === 'zacht' && 'bg-bord-soft text-bord hover:brightness-[.97]',
        variant === 'rand' && 'border border-line bg-surface hover:bg-surface-2',
        variant === 'kaal' && 'hover:bg-surface-2 text-ink',
        variant === 'gevaar' && 'bg-rood-soft text-rood hover:brightness-95',
        className,
      )}
    >
      {bezig && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export function IconKnop({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button {...p} aria-label={label} title={label}
      className={cn('inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink transition-colors', className)}>
      {children}
    </button>
  )
}

/* ───────── Kaarten & koppen ───────── */
export function Kaart({ titel, actie, children, className, padding = true }: { titel?: ReactNode; actie?: ReactNode; children: ReactNode; className?: string; padding?: boolean }) {
  return (
    <section className={cn('rounded-2xl border border-line bg-surface', className)}>
      {(titel || actie) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-1 md:px-5">
          <h2 className="text-[15px] font-semibold">{titel}</h2>
          {actie}
        </header>
      )}
      <div className={cn(padding && 'px-4 pb-4 pt-2 md:px-5')}>{children}</div>
    </section>
  )
}

export function PaginaKop({ titel, sub, acties }: { titel: ReactNode; sub?: ReactNode; acties?: ReactNode }) {
  // In de beheer-app staat de titel al in de bovenbalk: enkel de knoppen blijven
  if (useContext(BeheerCtx).kop === false) return acties ? <div className="mb-4 flex flex-wrap justify-end gap-2">{acties}</div> : null
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight md:text-[30px] text-balance">{titel}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {acties && <div className="flex flex-wrap gap-2">{acties}</div>}
    </div>
  )
}

/* ───────── Kleine bouwstenen ───────── */
export function TypeLabel({ type }: { type: ItemType }) {
  const m = TYPE_META[type]
  return (
    <span className="inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold" style={{ background: m.zacht, color: m.kleur }}>
      {m.label}
    </span>
  )
}

export function VakBlok({ vak, groot }: { vak?: Vak; groot?: boolean }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-lg font-semibold text-white', groot ? 'size-11 text-sm' : 'size-8 text-[11px]')}
      style={{ background: vak?.kleur ?? 'var(--muted)' }}
      aria-hidden
    >
      {vak?.kort ?? '?'}
    </span>
  )
}

export function Avatar({ p, klein }: { p?: Profiel | null; klein?: boolean }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white', klein ? 'size-7 text-[11px]' : 'size-9 text-xs')}
      style={{ background: p?.kleur ?? 'var(--muted)' }}
      aria-hidden
    >
      {initialen(p)}
    </span>
  )
}

export function Vinkje({ aan, onClick, label, uit }: { aan: boolean; onClick?: () => void; label: string; uit?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={aan}
      aria-label={label}
      disabled={uit}
      onClick={(e) => { e.stopPropagation(); onClick?.() }}
      className={cn(
        'tikvlak flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
        aan ? 'border-bord bg-bord text-bord-ink' : 'border-veld bg-surface hover:border-bord',
        uit && 'pointer-events-none opacity-70',
      )}
    >
      {aan && <Check className="size-4" strokeWidth={3} />}
    </button>
  )
}

export function Leeg({ icoon, titel, tekst, actie }: { icoon?: ReactNode; titel: string; tekst?: string; actie?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {icoon && <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">{icoon}</div>}
      <p className="font-medium">{titel}</p>
      {tekst && <p className="mt-1 max-w-sm text-sm text-muted">{tekst}</p>}
      {actie && <div className="mt-4">{actie}</div>}
    </div>
  )
}

export function Laden({ regels = 3 }: { regels?: number }) {
  return (
    <div className="space-y-2.5 py-2" role="status" aria-busy="true">
      <span className="sr-only">Laden…</span>
      {Array.from({ length: regels }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-2" style={{ opacity: 1 - i * 0.2 }} />
      ))}
    </div>
  )
}

/** Keuzeknoppen. Met `scroll` blijven ze op één rij en schuif je opzij op een smal scherm. */
/** `raster`: op de gsm alle keuzes zichtbaar in 3 kolommen (in plaats van opzij te scrollen). */
export function Segment<const T extends string>({ opties, waarde, kies, className, label, scroll, raster }: { opties: { w: T; label: ReactNode }[]; waarde: T; kies: (w: T) => void; className?: string; label?: string; scroll?: boolean; raster?: boolean }) {
  const groep = (
    <div role="group" aria-label={label} className={cn(raster ? 'grid w-full grid-cols-3 gap-0.5 rounded-xl bg-surface-2 p-1 sm:flex' : 'inline-flex rounded-xl bg-surface-2 p-1', !scroll && className)}>
      {opties.map((o) => (
        <button key={o.w} type="button" aria-pressed={waarde === o.w}
          onClick={(e) => { kies(o.w); if (scroll) e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }) }}
          className={cn('min-h-9 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap', waarde === o.w ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
  if (!scroll) return groep
  return <div className={cn('scroll-x -mx-4 px-4 md:mx-0 md:px-0', className)}>{groep}</div>
}

/* ───────── Formulieren ───────── */
const veldStijl = 'w-full rounded-xl border border-veld bg-surface px-3 text-ink placeholder:text-muted focus:border-bord aria-[invalid=true]:border-rood'
export function Veld({ label, hint, fout, children, className, verplicht }: { label: string; hint?: string; fout?: string; children: ReactNode; className?: string; verplicht?: boolean }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const foutId = fout ? `${id}-fout` : undefined
  // Eén veld: koppel label, hint en fout eraan. Meerdere kinderen (bv. een lijst en een zoekveld): laat ze zoals ze zijn.
  const kind = Children.count(children) === 1 ? Children.toArray(children)[0] : null
  const veld = kind && isValidElement(kind)
    ? cloneElement(kind as ReactElement<Record<string, unknown>>, {
        'aria-invalid': fout ? true : undefined,
        'aria-describedby': [foutId, hintId].filter(Boolean).join(' ') || undefined,
        'aria-required': verplicht || undefined,
        // De naam van het veld is enkel het label; de hint is de beschrijving
        'aria-labelledby': (kind.props as Record<string, unknown>)['aria-label'] || (typeof kind.type === 'string' && !['input', 'select', 'textarea'].includes(kind.type)) ? undefined : `${id}-label`,
      })
    : children
  // Enkel rond één invulveld een <label>; staan er knoppen of meerdere dingen in, dan een groep (anders reageren klikken vreemd in Safari)
  const isVeld = !!kind && isValidElement(kind) && (typeof kind.type !== 'string' || ['input', 'select', 'textarea'].includes(kind.type))
  const Wrapper = isVeld ? 'label' : 'div'
  return (
    <Wrapper className={cn('block', className)} {...(isVeld ? {} : { role: 'group', 'aria-labelledby': `${id}-label` })}>
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium">{label}{verplicht && <span className="text-rood" aria-hidden> *</span>}</span>
      {veld}
      {fout && <span id={foutId} className="mt-1 block text-sm font-medium text-rood">{fout}</span>}
      {hint && <span id={hintId} className="mt-1 block text-xs text-muted">{hint}</span>}
    </Wrapper>
  )
}
/** Aan/uit-schakelaar met label (bv. "Hele dag"), even groot als een invulveld */
export function Schakelaar({ aan, zet, label, uitleg, className }: { aan: boolean; zet: (v: boolean) => void; label: string; uitleg?: string; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={aan} onClick={() => zet(!aan)}
      className={cn('flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left', className)}>
      <span className="min-w-0"><span className="block text-sm font-medium">{label}</span>{uitleg && <span className="block text-xs text-muted">{uitleg}</span>}</span>
      <span aria-hidden className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', aan ? 'bg-bord' : 'bg-surface-2 ring-1 ring-veld ring-inset')}>
        <span className={cn('absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform', aan && 'translate-x-5')} />
      </span>
    </button>
  )
}
export const Invoer = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) =>
  p.type === 'date' ? <DatumVeld className={className} {...p} /> : <input {...p} className={cn(veldStijl, 'h-11', className)} />

/**
 * Datumveld dat er overal hetzelfde uitziet (bv. "vr 11 dec. 2026"), ook in Safari op de Mac.
 * Het echte datumveld ligt er onzichtbaar over: tikken of klikken opent de kalender van het toestel.
 */
function DatumVeld({ className, value, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  const v = typeof value === 'string' ? value : ''
  const tekst = /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmt(v, 'EEEEEE d MMM yyyy') : 'Kies een datum'
  return (
    <div className={cn(veldStijl, 'relative flex h-11 items-center gap-2 focus-within:border-bord focus-within:ring-2 focus-within:ring-bord/25', p.disabled && 'opacity-60', p['aria-invalid'] && 'border-rood', className)}>
      <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
      <span className={cn('min-w-0 flex-1 truncate whitespace-nowrap', !v && 'text-muted')} aria-hidden>{tekst}</span>
      <input {...p} type="date" value={v}
        onClick={(e) => { p.onClick?.(e); try { e.currentTarget.showPicker?.() } catch { /* sommige browsers openen hem zelf */ } }}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0" />
    </div>
  )
}
export const Keuze = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cn(veldStijl, 'h-11 pr-8', className)}>{children}</select>
)
export const Tekstvak = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(veldStijl, 'min-h-28 py-2.5 leading-relaxed', className)} />

/* ───────── Venster (desktop: midden, gsm: onderblad) ───────── */
/** `rustig`: zet de focus niet in het eerste invulveld (dan springt op een gsm het toetsenbord niet open). */
export function Venster({ open, sluit, titel, children, voet, breed, rustig }: { open: boolean; sluit: () => void; titel: string; children: ReactNode; voet?: ReactNode; breed?: boolean; rustig?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // sluit kan elke render een nieuwe functie zijn; via een ref springt de focus niet terug bij elke toetsaanslag
  const sluitRef = useRef(sluit)
  sluitRef.current = sluit
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => {
      // Enkel het bovenste venster reageert (bv. een notitie boven het lesvenster)
      const vensters = document.querySelectorAll('[role=dialog]')
      if (vensters[vensters.length - 1] !== ref.current?.parentElement) return
      if (e.key === 'Escape') { e.stopPropagation(); sluitRef.current() }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null)
        if (!f.length) return
        const eerste = f[0], laatste = f[f.length - 1]
        if (e.shiftKey && document.activeElement === eerste) { e.preventDefault(); laatste.focus() }
        else if (!e.shiftKey && document.activeElement === laatste) { e.preventDefault(); eerste.focus() }
      }
    }
    window.addEventListener('keydown', k)
    const vorig = document.activeElement as HTMLElement | null
    setTimeout(() => ((rustig ? null : ref.current?.querySelector<HTMLElement>('input:not([type=hidden]),textarea,select,button[data-autofocus]')) ?? ref.current?.querySelector<HTMLElement>('[data-sluit]'))?.focus(), 30)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; vorig?.focus?.() }
  }, [open])
  if (!open) return null
  // Via een portal: zo kan een venster ook vanuit een ander venster geopend worden
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal aria-label={titel}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={sluit} />
      <div ref={ref} className={cn('opkomen relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface shadow-2xl md:rounded-3xl', breed ? 'md:max-w-2xl' : 'md:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold">{titel}</h2>
          <IconKnop label="Sluiten" data-sluit onClick={sluit} className="-mr-2"><X className="size-5" /></IconKnop>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {voet && <div className="flex justify-end gap-2 border-t border-line px-5 pt-3 pb-[max(0.75rem,var(--safe-b))]">{voet}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ───────── Meldingen ───────── */
type Melding = { id: number; tekst: string; fout?: boolean }
const MeldCtx = createContext<(tekst: string, fout?: boolean) => void>(() => {})
export const useMeld = () => useContext(MeldCtx)
export function MeldProvider({ children }: { children: ReactNode }) {
  const [lijst, setLijst] = useState<Melding[]>([])
  const meld = useCallback((tekst: string, fout?: boolean) => {
    const id = Date.now() + Math.random()
    setLijst((l) => [...l, { id, tekst, fout }])
    setTimeout(() => setLijst((l) => l.filter((m) => m.id !== id)), fout ? 6000 : 3000)
  }, [])
  return (
    <MeldCtx.Provider value={meld}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+var(--safe-b))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
        {lijst.map((m) => (
          <div key={m.id} role={m.fout ? 'alert' : 'status'} className={cn('opkomen pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg', m.fout ? 'bg-rood text-white' : 'bg-ink text-bg')}>
            {m.tekst}
          </div>
        ))}
      </div>
    </MeldCtx.Provider>
  )
}

export function PctBalk({ pct, kleur }: { pct: number; kleur: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, Math.min(100, pct))}%`, background: kleur }} />
    </div>
  )
}
