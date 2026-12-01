import { useEffect, useState } from 'react'
import { AlertCircle, Check, Circle, LoaderCircle } from 'lucide-react'
import { copy } from '../copy'
import type { SimulationState } from '../types'

export function SimulationStatus({ state, onCancel, onRetry }: {
  state: SimulationState
  onCancel: () => void
  onRetry: () => void
}) {
  const [now, setNow] = useState(0)
  const waiting = state.phase === 'submitting' || state.phase === 'polling'
  const startedAt = waiting ? state.startedAt : 0

  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [waiting])

  if (state.phase === 'idle') return null
  if (state.phase === 'completed') {
    if (state.steps.length > 0) return null
    return (
      <div className="border-b border-border bg-surface px-6 py-3 text-sm text-text-2" role="status" aria-live="polite">
        {copy.simulation.noTrace}
      </div>
    )
  }
  if (state.phase === 'failed') {
    return (
      <div className="flex items-center gap-3 border-b border-danger/30 bg-surface px-6 py-3 max-[767px]:px-4" role="alert">
        <AlertCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />
        <p className="m-0 flex-1 text-sm text-text">{state.error.message}</p>
        {state.error.retryable && <button className="min-h-9 rounded-ui-sm border border-border px-3 text-sm font-medium hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={onRetry}>{copy.simulation.retry}</button>}
      </div>
    )
  }

  const stage = state.phase === 'submitting' ? 'submitting' : state.status
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000))
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-6 py-3 max-[767px]:px-4" aria-label={copy.simulation.statusLabel} aria-live="polite">
      <ol className="m-0 flex list-none items-center gap-4 p-0 text-xs text-text-2">
        <StatusStage label={copy.simulation.submitting} complete={stage !== 'submitting'} current={stage === 'submitting'} />
        <StatusStage label={copy.simulation.queued} complete={stage === 'running'} current={stage === 'queued'} />
        <StatusStage label={copy.simulation.running} complete={false} current={stage === 'running'} />
      </ol>
      <button className="min-h-9 rounded-ui-sm border border-border px-3 text-xs font-medium text-text-2 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={onCancel} title={copy.simulation.cancelHint}>{copy.simulation.cancel}</button>
      <div className="col-span-2 grid grid-cols-[1fr_auto] items-center gap-3">
        <div className="h-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={copy.simulation.progressLabel}>
          <div className="h-full w-1/3 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
        </div>
        <span className="text-[11px] tabular-nums text-text-2">{copy.simulation.elapsed(elapsed)}</span>
      </div>
      <p className="col-span-2 m-0 text-[11px] text-text-muted">{copy.simulation.expectedDuration}</p>
    </section>
  )
}

function StatusStage({ label, complete, current }: { label: string; complete: boolean; current: boolean }) {
  const Icon = complete ? Check : current ? LoaderCircle : Circle
  return (
    <li className={`flex items-center gap-1.5 ${current ? 'font-semibold text-text' : ''}`}>
      <Icon className={`size-3.5 ${complete ? 'text-success' : current ? 'animate-spin text-accent' : 'text-text-muted'}`} aria-hidden="true" />
      <span>{label}</span>
    </li>
  )
}
