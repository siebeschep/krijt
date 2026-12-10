import { useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { Bold, Eraser, Heading2, Highlighter, Italic, List, ListOrdered, Palette, Strikethrough, Underline } from 'lucide-react'
import { cn, markdown } from '../lib/utils'

/* ───────── Veilige weergave van notities ─────────
 * Nieuwe notities zijn HTML met opmaak (kleur, vet, schuin…). Oudere notities zijn platte tekst met ## en - ;
 * die worden nog altijd goed getoond. Alles gaat door DOMPurify, en van stijlen blijven enkel kleuren over. */
const TOEGELATEN = ['p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'mark', 'font', 'blockquote']
let haken = false
function zetHaken() {
  if (haken) return
  haken = true
  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'style') {
      const ok = data.attrValue.split(';').map((d) => d.trim()).filter((d) => /^(color|background-color|font-weight|font-style|text-decoration|text-decoration-line)\s*:\s*[#a-z0-9(),.\s%-]+$/i.test(d))
      data.attrValue = ok.join('; ')
      if (!ok.length) data.keepAttr = false
    }
  })
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer') }
  })
}
const isHtml = (s: string) => /<\/?(p|div|span|b|strong|i|em|u|s|strike|h2|h3|ul|ol|li|br|mark|font|a|blockquote)\b[^>]*>/i.test(s)
export function notitieHtml(inhoud: string) {
  zetHaken()
  const html = isHtml(inhoud) ? inhoud : markdown(inhoud)
  return DOMPurify.sanitize(html, { ALLOWED_TAGS: TOEGELATEN, ALLOWED_ATTR: ['style', 'href', 'color', 'target', 'rel'] })
}
/** Platte tekst van een notitie (voor zoeken of een korte voorvertoning). */
export function notitieTekst(inhoud: string) {
  if (!isHtml(inhoud)) return inhoud
  const d = document.createElement('div')
  d.innerHTML = notitieHtml(inhoud)
  return d.textContent ?? ''
}

const KLEUREN: [string, string][] = [['#dc2626', 'rood'], ['#ea580c', 'oranje'], ['#16a34a', 'groen'], ['#2563eb', 'blauw'], ['#7c3aed', 'paars'], ['#db2777', 'roze'], ['#6b7280', 'grijs']]
const MARKEER: [string, string][] = [['#fef08a', 'geel'], ['#bbf7d0', 'groen'], ['#bfdbfe', 'blauw'], ['#fbcfe8', 'roze'], ['transparent', 'geen']]

/** Tekstvak met opmaak: vet, schuin, onderstreept, titel, lijstjes, tekstkleur en markeerstift. */
export function RijkeTekst({ waarde, zet, label = 'Inhoud', className }: { waarde: string; zet: (html: string) => void; label?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [palet, setPalet] = useState<'kleur' | 'markeer' | null>(null)
  const [actief, setActief] = useState<Record<string, boolean>>({})
  // Beginwaarde één keer zetten (daarna beheert de browser de inhoud)
  useEffect(() => {
    if (ref.current && ref.current.innerHTML === '') ref.current.innerHTML = notitieHtml(waarde)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const bijwerken = () => {
    zet(ref.current?.innerHTML ?? '')
    try {
      setActief({ bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline'), strikeThrough: document.queryCommandState('strikeThrough'), insertUnorderedList: document.queryCommandState('insertUnorderedList'), insertOrderedList: document.queryCommandState('insertOrderedList') })
    } catch { /* */ }
  }
  const doe = (cmd: string, arg?: string) => {
    ref.current?.focus()
    try { document.execCommand('styleWithCSS', false, 'true') } catch { /* */ }
    document.execCommand(cmd, false, arg)
    bijwerken()
  }
  const knop = (cmd: string, Icoon: typeof Bold, uitleg: string, arg?: string) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => doe(cmd, arg)} aria-label={uitleg} title={uitleg} aria-pressed={actief[cmd] ?? undefined}
      className={cn('flex size-9 items-center justify-center rounded-lg hover:bg-surface-2', actief[cmd] && 'bg-bord-soft text-bord')}>
      <Icoon className="size-4" />
    </button>
  )
  return (
    <div className={cn('overflow-hidden rounded-xl border border-veld bg-surface focus-within:border-bord', className)}>
      <div role="toolbar" aria-label="Opmaak" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-surface-2/50 px-1.5 py-1">
        {knop('bold', Bold, 'Vet')}
        {knop('italic', Italic, 'Schuin')}
        {knop('underline', Underline, 'Onderstreept')}
        {knop('strikeThrough', Strikethrough, 'Doorstreept')}
        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
        {knop('formatBlock', Heading2, 'Titel', 'h2')}
        {knop('insertUnorderedList', List, 'Opsomming')}
        {knop('insertOrderedList', ListOrdered, 'Genummerde lijst')}
        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPalet(palet === 'kleur' ? null : 'kleur')} aria-expanded={palet === 'kleur'} aria-label="Tekstkleur" title="Tekstkleur" className={cn('flex size-9 items-center justify-center rounded-lg hover:bg-surface-2', palet === 'kleur' && 'bg-surface-2')}><Palette className="size-4" /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPalet(palet === 'markeer' ? null : 'markeer')} aria-expanded={palet === 'markeer'} aria-label="Markeerstift" title="Markeerstift" className={cn('flex size-9 items-center justify-center rounded-lg hover:bg-surface-2', palet === 'markeer' && 'bg-surface-2')}><Highlighter className="size-4" /></button>
        {knop('removeFormat', Eraser, 'Opmaak wissen')}
      </div>
      {palet && (
        <div className="flex flex-wrap gap-1.5 border-b border-line px-2 py-1.5" role="group" aria-label={palet === 'kleur' ? 'Kies een tekstkleur' : 'Kies een markeerkleur'}>
          {(palet === 'kleur' ? KLEUREN : MARKEER).map(([k, n]) => (
            <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { doe(palet === 'kleur' ? 'foreColor' : 'hiliteColor', k); setPalet(null) }}
              aria-label={n} title={n} className="size-8 rounded-full ring-1 ring-line ring-offset-1 ring-offset-surface" style={{ background: k === 'transparent' ? 'repeating-linear-gradient(45deg,#fff 0 4px,#e5e7eb 4px 8px)' : k }} />
          ))}
        </div>
      )}
      <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-label={label}
        onInput={bijwerken} onKeyUp={bijwerken} onMouseUp={bijwerken} onBlur={bijwerken}
        className="prose-krijt min-h-48 px-3 py-2.5 leading-relaxed outline-none" />
    </div>
  )
}
