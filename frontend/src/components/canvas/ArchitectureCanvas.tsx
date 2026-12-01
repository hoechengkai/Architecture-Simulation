import { Background, Controls, NodeChangeset, ReactFlow } from '@xyflow/react'
import { useCallback } from 'react'
import { useArchitecture } from '../../state'
import { copy } from '../../copy'
import type { ArchNode } from '../../types'
import { edgeTypes } from './edges'
import { nodeTypes } from './ArchNode'

export function ArchitectureCanvas() {
  const { state, dispatch } = useArchitecture()
  const architecture = state.present
  const onNodesChange = useCallback((changes: NodeChangeset<ArchNode>) => {
    dispatch({ type: 'nodes/changed', changes: changes.toArray() })
  }, [dispatch])

  return (
    <section className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] bg-bg p-6 max-[767px]:min-h-[320px] max-[767px]:p-4" aria-label={copy.canvasLabel}>
      <div className="flex items-center justify-between px-0.5 pb-[18px]">
        <div>
          <h2 className="m-0 text-[15px] font-semibold">{copy.canvasHeading}</h2>
          <p className="mb-0 mt-1 text-xs text-text-2">{copy.canvasSubtitle}</p>
        </div>
        <span className="rounded-ui-sm border border-border bg-surface px-2 py-1.5 text-[11px] tabular-nums text-text-2">{copy.nodeCount(architecture.nodes.length)}</span>
      </div>
      <div className="relative min-h-0 overflow-hidden rounded-ui-card border border-border bg-surface max-[767px]:min-h-[270px] max-[767px]:rounded-[14px]">
        {architecture.nodes.length === 0 ? (
          <div className="absolute inset-0 z-[1] grid place-content-center justify-items-center gap-2 p-6 text-center">
            <span className="text-2xl font-normal text-text-2" aria-hidden="true">+</span>
            <h3 className="m-0 text-sm font-semibold">{copy.emptyCanvasTitle}</h3>
            <p className="m-0 max-w-[260px] text-xs leading-relaxed text-text-2">{copy.emptyCanvasBody}</p>
          </div>
        ) : null}
        <ReactFlow
          nodes={architecture.nodes}
          edges={architecture.edges}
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
        >
          <Background color="var(--border)" gap={24} size={1} />
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
        <div className="absolute bottom-4 left-4 z-[2] flex items-center gap-2 rounded-ui-sm border border-border bg-surface px-2.5 py-2 text-[11px] text-text-2">
          <span className="h-px w-5 bg-text-muted" aria-hidden="true" />
          <span>{copy.architectureConnection}</span>
        </div>
      </div>
    </section>
  )
}
