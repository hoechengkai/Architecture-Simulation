import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react'
import type { ArchEdge } from '../../types'

export function ArchitectureEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd }: EdgeProps<ArchEdge>) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      style={{ stroke: 'var(--edge)', strokeWidth: 1.75 }}
    />
  )
}

export const edgeTypes = { architecture: ArchitectureEdge }
