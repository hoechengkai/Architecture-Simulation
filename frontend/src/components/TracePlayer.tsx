import { useEffect, useMemo } from 'react'
import { ChevronLeft, ChevronRight, List } from 'lucide-react'
import { copy } from '../copy'
import type { ArchNode } from '../types'
import type { SimulationState } from '../types'
import type { SimAction } from '../state'

export function TracePlayer({ state, nodes, dispatch }: {
  state: Extract<SimulationState, { phase: 'completed' }>
  nodes: ArchNode[]
  dispatch: (action: SimAction) => void
}) {
  const current = state.steps[state.currentIndex]
  const labels = useMemo(() => new Map(nodes.map((node) => [node.id, node.data.label])), [nodes])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]'))) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowLeft') dispatch({ type: 'step/prev' })
      if (event.key === 'ArrowRight') dispatch({ type: 'step/next' })
      if (event.key === 'Home') dispatch({ type: 'step/set', index: 0 })
      if (event.key === 'End') dispatch({ type: 'step/set', index: state.steps.length - 1 })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch, state.steps.length])

  if (!current) return null
  return (
    <aside className="absolute bottom-4 left-1/2 z-10 grid w-[min(640px,calc(100%-32px))] -translate-x-1/2 gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xl shadow-black/10 max-[767px]:bottom-3 max-[767px]:p-3" aria-label={copy.trace.player}>
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-[13px] font-semibold tabular-nums" aria-live="polite">{copy.trace.step(state.currentIndex + 1, state.steps.length)}</p>
        <div className="flex items-center gap-2">
          <button
            className="grid size-11 place-items-center rounded-ui-sm border border-border text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
            type="button"
            aria-label={copy.trace.previous(state.currentIndex)}
            onClick={() => dispatch({ type: 'step/prev' })}
            disabled={state.currentIndex === 0}
          ><ChevronLeft size={20} aria-hidden="true" /></button>
          <button
            className="grid size-11 place-items-center rounded-ui-sm border border-border text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
            type="button"
            aria-label={copy.trace.next(state.currentIndex + 2)}
            onClick={() => dispatch({ type: 'step/next' })}
            disabled={state.currentIndex === state.steps.length - 1}
          ><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      </div>
      <p className="m-0 text-[13px] leading-relaxed text-text-2" aria-live="polite">{current.description}</p>
      <ol className="m-0 flex max-w-full list-none items-center gap-1 overflow-x-auto p-0" aria-label={copy.trace.steps}>
        {state.steps.map((step, index) => (
          <li key={step.id} className="shrink-0">
            <button
              className={`grid size-9 place-items-center rounded-full text-xs font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${index === state.currentIndex ? 'bg-accent text-white' : 'text-text-2 hover:bg-surface-2'}`}
              type="button"
              aria-label={copy.trace.jumpToStep(index + 1)}
              aria-current={index === state.currentIndex ? 'step' : undefined}
              onClick={() => dispatch({ type: 'step/set', index })}
            >{index + 1}</button>
          </li>
        ))}
      </ol>
      <details className="border-t border-border pt-2">
        <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-xs font-medium text-text-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <List size={15} aria-hidden="true" />{copy.trace.stepList}
        </summary>
        <div className="mt-2 max-h-40 overflow-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="sticky top-0 bg-surface text-text-muted">
              <tr><th className="px-2 py-1">{copy.trace.steps}</th><th className="px-2 py-1">{copy.trace.from}</th><th className="px-2 py-1">{copy.trace.to}</th><th className="px-2 py-1 text-right">{copy.trace.latency}</th><th className="px-2 py-1 text-right">{copy.trace.packets}</th><th className="px-2 py-1">{copy.trace.status}</th></tr>
            </thead>
            <tbody>
              {state.steps.map((step, index) => (
                <tr
                  key={step.id}
                  className={`cursor-pointer border-t border-border hover:bg-surface-2 ${index === state.currentIndex ? 'bg-accent/5' : ''}`}
                  aria-current={index === state.currentIndex ? 'step' : undefined}
                  aria-label={copy.trace.jumpToStep(index + 1)}
                  tabIndex={0}
                  onClick={() => dispatch({ type: 'step/set', index })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      dispatch({ type: 'step/set', index })
                    }
                  }}
                >
                  <td className="px-2 py-1.5 font-medium tabular-nums">{index + 1}</td>
                  <td className="max-w-24 truncate px-2 py-1.5">{labels.get(step.source) ?? step.source}</td>
                  <td className="max-w-24 truncate px-2 py-1.5">{labels.get(step.target) ?? step.target}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{step.latencyMs} ms</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{step.packets}</td>
                  <td className={step.status === 'success' ? 'px-2 py-1.5' : 'px-2 py-1.5 font-semibold text-danger'}>{step.status === 'success' ? step.status : copy.trace.failed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </aside>
  )
}
