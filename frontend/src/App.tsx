import { useCallback, useEffect, useState } from 'react'
import { getHealth } from './api/simulationApi'
import { ChatPanel } from './components/ChatPanel'
import { ArchitectureCanvas } from './components/canvas/ArchitectureCanvas'
import { SimulationStatus } from './components/SimulationStatus'
import { copy } from './copy'
import { useArchitecture, AppProvider } from './state'
import { useSimulationRunner } from './hooks/useSimulationRunner'

type ServiceState = 'checking' | 'online' | 'offline'

function Workspace() {
  const { state: architectureState } = useArchitecture()
  const runner = useSimulationRunner()
  const [serviceState, setServiceState] = useState<ServiceState>('checking')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(() => { if (!controller.signal.aborted) setServiceState('online') })
      .catch(() => { if (!controller.signal.aborted) setServiceState('offline') })
    return () => controller.abort()
  }, [retry])

  const checkService = useCallback(() => {
    setServiceState('checking')
    setRetry((value) => value + 1)
  }, [])

  return (
    <main className="mx-auto grid h-full min-h-[480px] w-full grid-rows-[60px_auto_minmax(0,1fr)] bg-bg text-text min-[1440px]:max-w-[1600px] min-[1440px]:border-x min-[1440px]:border-border">
      <header className="z-10 flex items-center gap-3 border-b border-border bg-surface px-6 max-[767px]:px-4">
        <div className="text-[15px] font-bold text-text-2" aria-hidden="true">A</div>
        <h1 className="m-0 text-[15px] font-semibold tracking-tight">{copy.title}</h1>
        <div className="ml-auto flex items-center gap-2 text-xs text-text-2" role="status" aria-live="polite">
          <span className={`size-2 rounded-full bg-text-muted ${serviceState === 'online' ? 'bg-success' : serviceState === 'offline' ? 'bg-danger' : ''}`} aria-hidden="true" />
          <span>{copy.service[serviceState]}</span>
          {serviceState === 'offline' && (
            <button className="min-h-8 border-0 bg-transparent px-2 font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={checkService}>{copy.retry}</button>
          )}
        </div>
        <button
          className="min-h-10 rounded-ui-sm bg-accent px-4 text-sm font-semibold text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
          type="button"
          onClick={() => { void runner.run(architectureState.present) }}
          disabled={serviceState !== 'online' || architectureState.present.nodes.length < 2 || runner.state.phase === 'submitting' || runner.state.phase === 'polling'}
          title={architectureState.present.nodes.length < 2 ? copy.noNodes : undefined}
        >
          {copy.run}
        </button>
      </header>
      <SimulationStatus state={runner.state} onCancel={runner.cancel} onRetry={runner.retry} />
      <section className="grid min-h-0 grid-cols-[352px_minmax(0,1fr)] max-[767px]:grid-cols-1 max-[767px]:grid-rows-[minmax(300px,45vh)_minmax(280px,1fr)] max-[767px]:overflow-auto" aria-label={copy.workspaceLabel}>
        <ChatPanel onSimulate={(architecture) => { void runner.run(architecture) }} />
        <ArchitectureCanvas />
      </section>
    </main>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  )
}
