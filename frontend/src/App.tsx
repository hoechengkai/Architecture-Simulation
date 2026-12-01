import { useCallback, useEffect, useState, type CSSProperties } from 'react'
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
  const { state: simulationState, run: runSimulation, cancel: cancelSimulation, clear: clearSimulation, invalidate: invalidateTrace, retry: retrySimulation } = runner
  const [serviceState, setServiceState] = useState<ServiceState>('checking')
  const [retry, setRetry] = useState(0)
  const [mobileView, setMobileView] = useState<'canvas' | 'chat'>('canvas')
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false)
  const [desktopCommandsOpen, setDesktopCommandsOpen] = useState(true)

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

  useEffect(() => {
    if (simulationState.phase !== 'completed') return
    const nodeIds = new Set(architectureState.present.nodes.map((node) => node.id))
    const removedEndpoint = simulationState.steps.some((step) => !nodeIds.has(step.source) || !nodeIds.has(step.target))
    if (removedEndpoint) invalidateTrace()
  }, [architectureState.present, simulationState, invalidateTrace])

  const staleTrace = simulationState.phase === 'completed'
    && simulationState.snapshotVersion !== architectureState.present.version

  const startRun = useCallback((architecture = architectureState.present) => {
    setTabletDrawerOpen(false)
    void runSimulation(architecture)
  }, [architectureState.present, runSimulation])

  const clearTrace = useCallback(() => {
    clearSimulation()
  }, [clearSimulation])

  return (
    <main className="mx-auto grid h-dvh min-h-0 w-full grid-rows-[clamp(3.5rem,8dvh,4rem)_auto_minmax(0,1fr)] overflow-y-auto bg-bg text-text min-[1440px]:max-w-[1600px] min-[1440px]:border-x min-[1440px]:border-border max-[767px]:pb-[env(safe-area-inset-bottom)]">
      <header className="z-10 flex items-center gap-3 border-b border-border bg-surface px-6 max-[767px]:gap-2 max-[767px]:px-4">
        <div className="text-[15px] font-bold text-text-2 max-[767px]:hidden" aria-hidden="true">A</div>
        <h1 className="m-0 whitespace-nowrap text-[15px] font-semibold tracking-tight max-[767px]:text-[13px]">{copy.title}</h1>
        <div className="ml-auto flex items-center gap-2 text-xs text-text-2" role="status" aria-live="polite">
          <span className={`size-2 rounded-full ${serviceState === 'online' ? 'bg-success' : serviceState === 'offline' ? 'bg-danger' : 'bg-text-muted'}`} aria-hidden="true" />
          <span className="max-[767px]:text-[10px]">{copy.service[serviceState]}</span>
          {serviceState === 'offline' && (
            <button className="min-h-9 min-w-9 border-0 bg-transparent px-2 font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={checkService}>{copy.retry}</button>
          )}
        </div>
        <button
          className="min-h-10 rounded-ui-sm bg-accent px-4 text-sm font-semibold text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 max-[767px]:px-2 max-[767px]:text-xs"
          type="button"
          aria-label={copy.run}
          onClick={() => startRun()}
          disabled={serviceState !== 'online' || architectureState.present.nodes.length < 2 || simulationState.phase === 'submitting' || simulationState.phase === 'polling'}
          title={serviceState === 'offline' ? copy.simulation.offlineRunHint : architectureState.present.nodes.length < 2 ? copy.noNodes : undefined}
        >
          <span className="max-[767px]:hidden">{copy.run}</span>
          <span className="hidden max-[767px]:inline">{copy.mobileRun}</span>
        </button>
      </header>
      <SimulationStatus state={simulationState} onCancel={cancelSimulation} onRetry={retrySimulation} notice={staleTrace ? 'stale' : undefined} />
      <section className="relative row-start-3 grid h-full min-h-0 grid-cols-[var(--commands-width)_minmax(0,1fr)] max-[1023px]:grid-cols-1 max-[767px]:grid-rows-[auto_minmax(0,1fr)]" style={{ '--commands-width': desktopCommandsOpen ? 'clamp(18rem,25vw,22rem)' : '3rem' } as CSSProperties} aria-label={copy.workspaceLabel}>
        <div className="hidden max-[767px]:grid grid-cols-2 border-b border-border bg-surface p-2" role="tablist" aria-label={copy.workspaceLabel} onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
          event.preventDefault()
          const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
          const nextIndex = event.key === 'ArrowRight' ? 1 : 0
          tabs[nextIndex]?.focus()
          setMobileView(nextIndex === 0 ? 'canvas' : 'chat')
        }}>
          <button id="canvas-tab" className={'min-h-11 rounded-ui-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' + (mobileView === 'canvas' ? 'bg-surface-2 text-text' : 'text-text-2')} type="button" role="tab" aria-selected={mobileView === 'canvas'} aria-controls="architecture-canvas" onClick={() => setMobileView('canvas')}>{copy.mobileCanvasTab}</button>
          <button id="chat-tab" className={'min-h-11 rounded-ui-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' + (mobileView === 'chat' ? 'bg-surface-2 text-text' : 'text-text-2')} type="button" role="tab" aria-selected={mobileView === 'chat'} aria-controls="commands-panel" onClick={() => setMobileView('chat')}>{copy.mobileChatTab}</button>
        </div>
        <button className="absolute left-4 top-4 z-10 hidden min-[768px]:max-[1023px]:block rounded-ui-sm border border-border bg-surface px-3 py-2 text-xs font-medium text-text shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" aria-expanded={tabletDrawerOpen} onClick={() => setTabletDrawerOpen((open) => !open)}>{tabletDrawerOpen ? copy.closeCommands : copy.openCommands}</button>
        <ChatPanel mobileVisible={mobileView === 'chat'} tabletDrawerOpen={tabletDrawerOpen} desktopCommandsOpen={desktopCommandsOpen} onClose={() => setTabletDrawerOpen(false)} onToggleDesktopCommands={() => setDesktopCommandsOpen((open) => !open)} onSimulate={startRun} onClearSimulation={clearTrace} />
        <div id="architecture-canvas" role="tabpanel" aria-label={copy.canvasLabel} aria-labelledby="canvas-tab" className={'h-full min-h-0 min-w-0 ' + (mobileView === 'chat' ? 'max-[767px]:hidden' : '')}>
          <ArchitectureCanvas viewportKey={desktopCommandsOpen ? 'commands-open' : 'commands-closed'} />
        </div>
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
