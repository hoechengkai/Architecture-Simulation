import { Background, ControlButton, Controls, NodeChangeset, ReactFlow, useReactFlow } from '@xyflow/react'
import { Focus, Maximize, Minimize } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useArchitecture, useSimulation } from '../../state'
import { copy } from '../../copy'
import type { ArchNode } from '../../types'
import { edgeTypes } from './edges'
import { nodeTypes } from './ArchNode'
import { buildCanvasModel } from '../../domain/simulation/canvasModel'
import { TracePlayer } from '../TracePlayer'

function FitCanvasOnResize({ containerRef, layoutKey }: { containerRef: RefObject<HTMLDivElement | null>; layoutKey: string }) {
  const { fitView } = useReactFlow()
  const previousLayoutKey = useRef(layoutKey)

  useEffect(() => {
    const element = containerRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let previous: { width: number; height: number } | undefined
    let frame = 0
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (previous && (Math.abs(width - previous.width) > 1 || Math.abs(height - previous.height) > 1)) {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => { void fitView({ padding: 48, duration: 250, minZoom: 0.25 }) })
        })
      }
      previous = { width, height }
    })
    observer.observe(element)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [fitView, containerRef])

  useEffect(() => {
    let timer = 0
    const refit = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void fitView({ padding: 48, duration: 200, minZoom: 0.25 })
      }, 120)
    }
    window.addEventListener('resize', refit)
    window.visualViewport?.addEventListener('resize', refit)
    return () => {
      window.removeEventListener('resize', refit)
      window.visualViewport?.removeEventListener('resize', refit)
      window.clearTimeout(timer)
    }
  }, [fitView])

  useEffect(() => {
    if (previousLayoutKey.current === layoutKey) return
    previousLayoutKey.current = layoutKey
    let firstFrame = 0
    let secondFrame = 0
    const timer = window.setTimeout(() => {
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => { void fitView({ padding: 48, duration: 250, minZoom: 0.25 }) })
      })
    }, 180)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
    }
  }, [fitView, layoutKey])

  return null
}

function FullscreenControl({ targetRef }: { targetRef: RefObject<HTMLDivElement | null> }) {
  const { fitView } = useReactFlow()
  const fitViewRef = useRef(fitView)
  const [fullscreen, setFullscreen] = useState(false)
  const label = fullscreen ? copy.exitFullscreen : copy.enterFullscreen

  useEffect(() => { fitViewRef.current = fitView }, [fitView])

  useEffect(() => {
    let timer = 0
    const update = () => {
      setFullscreen(document.fullscreenElement === targetRef.current)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { void fitViewRef.current({ padding: 48, duration: 250, minZoom: 0.25 }) }, 150)
    }
    document.addEventListener('fullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      window.clearTimeout(timer)
    }
  }, [targetRef])

  return (
    <ControlButton
      type="button"
      title={label}
      aria-label={label}
      onClick={() => {
        const target = targetRef.current
        if (!target) return
        if (document.fullscreenElement === target) void document.exitFullscreen()
        else void target.requestFullscreen().catch(() => undefined)
      }}
    >
      {fullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
    </ControlButton>
  )
}

function FitViewControl() {
  const { fitView } = useReactFlow()
  return (
    <ControlButton type="button" title={copy.fitCanvas} aria-label={copy.fitCanvas} onClick={() => { void fitView({ padding: 48, duration: 200 }) }}>
      <Focus size={16} aria-hidden="true" />
    </ControlButton>
  )
}

export function ArchitectureCanvas({ viewportKey = '' }: { viewportKey?: string }) {
  const { state, dispatch } = useArchitecture()
  const { state: simulation, dispatch: dispatchSimulation } = useSimulation()
  const architecture = state.present
  const mapRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const canvas = useMemo(() => buildCanvasModel({ architecture, simulation, showFullTrace: true }), [architecture, simulation])
  const simulationLayout = `${simulation.phase}:${'runId' in simulation ? simulation.runId : simulation.phase === 'completed' ? simulation.simulationId : ''}`
  const layoutKey = `${architecture.version}:${simulationLayout}:${viewportKey}`
  const onNodesChange = useCallback((changes: NodeChangeset<ArchNode>) => {
    dispatch({ type: 'nodes/changed', changes: changes.toArray() })
  }, [dispatch])

  return (
    <section className="grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] bg-bg p-6 max-[767px]:p-4" aria-label={copy.canvasLabel}>
      <div className="flex items-center justify-between px-0.5 pb-[18px]">
        <div>
          <h2 className="m-0 text-[15px] font-semibold">{copy.canvasHeading}</h2>
          <p className="mb-0 mt-1 text-xs text-text-2">{copy.canvasSubtitle}</p>
        </div>
        <span className="rounded-ui-sm border border-border bg-surface px-2 py-1.5 text-[11px] tabular-nums text-text-2">{copy.nodeCount(architecture.nodes.length)}</span>
      </div>
      <div ref={cardRef} className="relative h-full min-h-[220px] min-w-0 overflow-hidden rounded-ui-card border border-border bg-surface max-[767px]:min-h-[240px] max-[767px]:rounded-[14px] [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none">
        <div ref={mapRef} className="absolute inset-0 min-w-0">
          {architecture.nodes.length === 0 ? (
            <div className="absolute inset-0 z-[1] grid place-content-center justify-items-center gap-2 p-6 text-center">
              <span className="text-2xl font-normal text-text-2" aria-hidden="true">+</span>
              <h3 className="m-0 text-sm font-semibold">{copy.emptyCanvasTitle}</h3>
              <p className="m-0 max-w-[260px] text-xs leading-relaxed text-text-2">{copy.emptyCanvasBody}</p>
            </div>
          ) : null}
          <ReactFlow
            nodes={canvas.nodes}
            edges={canvas.edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            fitView
            fitViewOptions={{ padding: 48 }}
            nodesDraggable
            nodesConnectable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
            nodesFocusable
            elementsSelectable
            proOptions={{ hideAttribution: true }}
            aria-label={copy.canvasLabel}
            ariaLabelConfig={{
              'controls.ariaLabel': copy.controlPanel,
              'controls.zoomIn.ariaLabel': copy.zoomIn,
              'controls.zoomOut.ariaLabel': copy.zoomOut,
              'controls.fitView.ariaLabel': copy.fitCanvas,
            }}
            minZoom={0.25}
            className="h-full w-full"
          >
            <FitCanvasOnResize containerRef={cardRef} layoutKey={layoutKey} />
            <Background color="var(--border)" gap={24} size={1} />
            <Controls className="!bottom-4 !right-4 !m-0" showInteractive={false} showFitView={false} position="bottom-right">
              <FitViewControl />
              <FullscreenControl targetRef={cardRef} />
            </Controls>
          </ReactFlow>
          <div className="absolute left-3 top-3 z-[5] grid gap-1 rounded-ui-sm border border-border bg-surface/95 px-2 py-1.5 text-[10px] leading-tight text-text-2 shadow-sm">
            <div className="flex items-center gap-1.5"><span className="h-px w-4 bg-text-muted" aria-hidden="true" /><span>{copy.architectureConnection}</span></div>
            <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-accent" aria-hidden="true" /><span>{copy.simulationTrace}</span></div>
            <div className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-accent" aria-hidden="true" /><span>{copy.currentStep}</span></div>
          </div>
          {simulation.phase === 'completed' && simulation.steps.length > 0 && (
            <TracePlayer state={simulation} nodes={architecture.nodes} dispatch={dispatchSimulation} />
          )}
        </div>
      </div>
    </section>
  )
}
