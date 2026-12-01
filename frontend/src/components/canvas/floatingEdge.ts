import { getBezierPath, type InternalNode, type Position } from '@xyflow/react'

export type EdgePoint = { x: number; y: number }
export type FloatingBounds = { x: number; y: number; width: number; height: number }

export function nodeBounds(node?: InternalNode): FloatingBounds | undefined {
  if (!node) return undefined
  const width = node.measured.width ?? node.width ?? 178
  const height = node.measured.height ?? node.height ?? 64
  return { x: node.internals.positionAbsolute.x, y: node.internals.positionAbsolute.y, width, height }
}

function center(bounds: FloatingBounds): EdgePoint {
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
}

function intersect(bounds: FloatingBounds, toward: EdgePoint): EdgePoint {
  const origin = center(bounds)
  const dx = toward.x - origin.x
  const dy = toward.y - origin.y
  if (dx === 0 && dy === 0) return origin
  const scale = 1 / Math.max(Math.abs(dx) / (bounds.width / 2), Math.abs(dy) / (bounds.height / 2))
  return { x: origin.x + dx * scale, y: origin.y + dy * scale }
}

export function floatingEndpoints(source?: FloatingBounds, target?: FloatingBounds): { source: EdgePoint; target: EdgePoint } | undefined {
  if (!source || !target) return undefined
  const sourceCenter = center(source)
  const targetCenter = center(target)
  return { source: intersect(source, targetCenter), target: intersect(target, sourceCenter) }
}

export function handleBezierPath(source: EdgePoint, target: EdgePoint, sourcePosition: Position, targetPosition: Position): string {
  return getBezierPath({
    sourceX: source.x,
    sourceY: source.y,
    targetX: target.x,
    targetY: target.y,
    sourcePosition,
    targetPosition,
  })[0]
}

export function bowedPath(source: EdgePoint, target: EdgePoint, bow = 32): { path: string; label: EdgePoint } {
  const dx = target.x - source.x
  const dy = target.y - source.y
  const length = Math.hypot(dx, dy) || 1
  const control = {
    x: (source.x + target.x) / 2 - (dy / length) * bow,
    y: (source.y + target.y) / 2 + (dx / length) * bow,
  }
  const label = {
    x: source.x * 0.25 + control.x * 0.5 + target.x * 0.25 - (dy / length) * 40,
    y: source.y * 0.25 + control.y * 0.5 + target.y * 0.25 + (dx / length) * 40,
  }
  return { path: `M ${source.x},${source.y} Q ${control.x},${control.y} ${target.x},${target.y}`, label }
}
