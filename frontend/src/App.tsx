import { useCallback, useEffect, useState } from 'react'
import {
  Background,
  BaseEdge,
  Controls,
  getBezierPath,
  NodeChangeset,
  ReactFlow,
  type EdgeProps,
} from '@xyflow/react'
import type { ArchEdge, ArchNode } from './types'
import { getHealth } from './api/simulationApi'
import { createSeedArchitecture } from './domain/architecture'
import { copy } from './copy'
import { AppProvider } from './state'

type ServiceState = 'checking' | 'online' | 'offline'

function ArchitectureEdge(props: EdgeProps<ArchEdge>) {
  const [path] = getBezierPath(props)
  return <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={{ stroke: 'var(--edge)', strokeWidth: 1.6 }} />
}

const edgeTypes = { architecture: ArchitectureEdge }

function Workspace() {
  const [serviceState, setServiceState] = useState<ServiceState>('checking')
  const [retry, setRetry] = useState(0)
  const [architecture] = useState(createSeedArchitecture)
  const [nodes, setNodes] = useState<ArchNode[]>(architecture.nodes)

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
  const onNodesChange = useCallback((changes: NodeChangeset<ArchNode>) => {
    setNodes((current) => changes.applyTo(current))
  }, [])

  return (
    <main className="mx-auto grid h-full min-h-[480px] w-full grid-rows-[60px_minmax(0,1fr)] bg-bg text-text min-[1440px]:max-w-[1600px] min-[1440px]:border-x min-[1440px]:border-border">
      <header className="z-10 flex items-center gap-3 border-b border-border bg-surface px-6 max-[767px]:px-4">
        <div className="grid size-[30px] place-items-center rounded-ui-sm bg-accent text-[15px] font-bold text-white" aria-hidden="true">A</div>
        <h1 className="m-0 text-[15px] font-semibold tracking-tight">{copy.title}</h1>
        <div className="ml-auto flex items-center gap-2 text-xs text-text-2" role="status" aria-live="polite">
          <span className={`size-2 rounded-full bg-text-muted ${serviceState === 'online' ? 'bg-success' : serviceState === 'offline' ? 'bg-danger' : ''}`} aria-hidden="true" />
          <span>{copy.service[serviceState]}</span>
          {serviceState === 'offline' && (
            <button className="min-h-8 border-0 bg-transparent px-2 font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={checkService}>{copy.retry}</button>
          )}
        </div>
      </header>
      <section className="grid min-h-0 grid-cols-[352px_minmax(0,1fr)] max-[767px]:grid-cols-1 max-[767px]:grid-rows-[auto_minmax(280px,1fr)] max-[767px]:overflow-auto" aria-label={copy.workspaceLabel}>
        <aside className="z-[1] flex min-h-0 flex-col border-r border-border bg-surface p-5 max-[767px]:border-r-0 max-[767px]:border-b max-[767px]:px-4 max-[767px]:py-[18px]">
          <div className="mb-6 flex items-center justify-between max-[767px]:mb-[14px]">
            <div>
              <p className="mb-1 mt-0 text-[10px] font-semibold uppercase tracking-[.1em] text-text-muted">{copy.panelEyebrow}</p>
              <h2 className="m-0 text-lg font-semibold tracking-tight">{copy.commandsHeading}</h2>
            </div>
            <span className="grid size-[26px] place-items-center rounded-ui-sm border border-border text-xs tabular-nums text-text-2">{architecture.nodes.length}</span>
          </div>
          <div className="flex gap-3 rounded-ui-md border border-border p-3.5 max-[767px]:p-[11px]">
            <span className="grid size-[26px] shrink-0 place-items-center rounded-ui-sm bg-accent-soft text-lg font-semibold text-accent" aria-hidden="true">↳</span>
            <p className="m-0 text-[13px] leading-relaxed text-text-2">{copy.scaffoldIntro}</p>
          </div>
          <div className="mt-5 grid gap-1 max-[767px]:mt-2.5 max-[767px]:grid-cols-3">
            {architecture.nodes.map((node) => (
              <div className="flex min-h-[42px] items-center gap-2.5 rounded-ui-sm px-2.5 text-[13px] font-medium max-[767px]:min-h-[34px] max-[767px]:gap-1.5 max-[767px]:px-1.5 max-[767px]:text-[11px]" key={node.id}>
                <span className="size-2 rounded-full border-2 border-accent" aria-hidden="true" />
                <span>{node.data.label}</span>
                <span className="ml-auto text-[11px] font-normal text-text-muted max-[767px]:hidden">{node.data.type}</span>
              </div>
            ))}
          </div>
          <div className="mt-auto max-[767px]:hidden">
            <label className="mb-2 block text-xs font-semibold" htmlFor="command-placeholder">{copy.commandLabel}</label>
            <div className="flex min-h-12 items-center justify-between gap-2 rounded-ui-sm border border-border px-3 text-[13px] text-text-muted" id="command-placeholder">
              <span>{copy.commandPlaceholder}</span>
              <kbd className="grid size-[23px] place-items-center rounded-md border border-border text-[11px] text-text-2">↵</kbd>
            </div>
            <p className="mb-0 mt-2 text-[11px] text-text-muted">{copy.commandHint}</p>
          </div>
        </aside>
        <section className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] bg-bg p-6 max-[767px]:min-h-[320px] max-[767px]:p-4" aria-label={copy.canvasLabel}>
          <div className="flex items-center justify-between px-0.5 pb-[18px]">
            <div>
              <h2 className="m-0 text-[15px] font-semibold">{copy.canvasHeading}</h2>
              <p className="mb-0 mt-1 text-xs text-text-2">{copy.canvasSubtitle}</p>
            </div>
            <span className="rounded-ui-sm border border-border bg-surface px-2 py-1.5 text-[11px] tabular-nums text-text-2">{copy.nodeCount(nodes.length)}</span>
          </div>
          <div className="relative min-h-0 overflow-hidden rounded-ui-card border border-border bg-surface max-[767px]:min-h-[270px] max-[767px]:rounded-[14px]">
            <ReactFlow
              nodes={nodes}
              edges={architecture.edges}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              fitView
              fitViewOptions={{ padding: 48 }}
              nodesDraggable
              nodesConnectable={false}
              elementsSelectable={false}
              proOptions={{ hideAttribution: true }}
              aria-label={copy.canvasLabel}
            >
              <Background color="var(--border)" gap={24} size={1} />
              <Controls showInteractive={false} position="bottom-right" />
            </ReactFlow>
            <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-ui-sm border border-border bg-surface px-2.5 py-2 text-[11px] text-text-2">
              <span className="h-px w-5 bg-text-muted" aria-hidden="true" />
              <span>{copy.architectureConnection}</span>
            </div>
          </div>
        </section>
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
