import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Vangt onverwachte fouten op, zodat je nooit een leeg wit scherm krijgt. */
export class Foutgrens extends Component<{ children: ReactNode }, { fout: Error | null }> {
  state = { fout: null as Error | null }
  static getDerivedStateFromError(fout: Error) { return { fout } }
  componentDidCatch(fout: Error, info: ErrorInfo) { console.error('Krijt:', fout, info.componentStack) }
  render() {
    if (!this.state.fout) return this.props.children
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="max-w-sm rounded-3xl border border-line bg-surface p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold">Er ging iets mis</h1>
          <p className="mt-2 text-sm text-muted">Dit scherm kon niet getoond worden. Je gegevens zijn niet verloren.</p>
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-left font-mono text-xs break-words text-muted">{this.state.fout.message}</p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" onClick={() => this.setState({ fout: null })} className="h-11 rounded-xl border border-line px-4 font-medium">Terug</button>
            <button type="button" onClick={() => location.reload()} className="h-11 rounded-xl bg-bord px-4 font-medium text-bord-ink">Opnieuw laden</button>
          </div>
        </div>
      </main>
    )
  }
}
