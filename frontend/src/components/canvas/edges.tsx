import { BaseEdge, EdgeLabelRenderer, useInternalNode, type EdgeProps } from '@xyflow/react'
import { copy } from '../../copy'
import type { ArchEdge, SimulationEdge } from '../../types'
import { bowedPath, floatingEndpoints, nodeBounds } from './floatingEdge'

export function ArchitectureEdge({ id, source, target, sourceX, sourceY, targetX, targetY, markerEnd }: EdgeProps<ArchEdge>) {
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)
  const endpoints = floatingEndpoints(nodeBounds(sourceNode), nodeBounds(targetNode))
  const from = endpoints?.source ?? { x: sourceX, y: sourceY }
  const to = endpoints?.target ?? { x: targetX, y: targetY }
  return <BaseEdge id={id} path={`M ${from.x},${from.y} L ${to.x},${to.y}`} markerEnd={markerEnd} style={{ stroke: 'var(--edge)', strokeWidth: 1.75 }} />
}

export function SimulationEdgeView(props: EdgeProps<SimulationEdge>) {
  const { id, source, target, sourceX, sourceY, targetX, targetY, markerEnd, data } = props
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)
  const endpoints = floatingEndpoints(nodeBounds(sourceNode), nodeBounds(targetNode))
  const from = endpoints?.source ?? { x: sourceX, y: sourceY }
  const to = endpoints?.target ?? { x: targetX, y: targetY }
  const curve = bowedPath(from, to)
  const failed = data?.status !== 'success'
  const current = data?.state === 'current'
  const color = failed ? 'var(--danger)' : 'var(--trace)'
  const label = data
    ? `${copy.trace.step(data.step, data.total)}${current ? `, ${copy.trace.metrics(data.latencyMs, data.packets)}` : ''}${failed ? `, ${copy.trace.failed}` : ''}`
    : ''
  return (
    <>
      <BaseEdge
        id={id}
        path={curve.path}
        markerEnd={markerEnd}
        className={current ? 'trace-edge-flow' : undefined}
        style={{
          stroke: color,
          strokeWidth: current ? 3 : 2,
          strokeDasharray: current ? '8 5' : '6 4',
          opacity: data?.state === 'upcoming' ? 0.42 : data?.state === 'past' ? 0.72 : 1,
          ...(current ? { animation: 'trace-dash 1.2s linear infinite' } : {}),
        }}
      />
      {data && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute rounded-full border px-2 py-1 text-[10px] font-semibold tabular-nums shadow-sm"
            style={{
              transform: `translate(-50%, -50%) translate(${curve.label.x}px,${curve.label.y - 14}px)`,
              color,
              borderColor: color,
              background: 'var(--surface)',
              zIndex: current ? 2 : 1,
            }}
            aria-label={label}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export const edgeTypes = { architecture: ArchitectureEdge, simulation: SimulationEdgeView }
