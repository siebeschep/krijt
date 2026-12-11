export function Logo({ klein }: { klein?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className={klein ? 'size-8' : 'size-9'} aria-hidden>
        <rect width="64" height="64" rx="16" fill="var(--bord)" />
        <path d="M22 16v32M42 17 23.5 33.5M28 29l15 19" fill="none" stroke="var(--bord-ink)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="48" cy="16" r="4" fill="var(--krijt)" />
      </svg>
      <span className="text-[19px] font-bold tracking-tight">Krijt</span>
    </span>
  )
}
