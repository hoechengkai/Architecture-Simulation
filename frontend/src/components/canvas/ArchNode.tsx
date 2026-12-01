import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  Box,
  Database,
  Globe,
  Layers,
  List,
  Monitor,
  Network,
  Server,
  Shield,
} from 'lucide-react'
import { NODE_CATALOG } from '../../domain/architecture'
import { copy } from '../../copy'
import type { ArchNode } from '../../types'

function NodeIcon({ name }: { name?: string }) {
  switch (name) {
    case 'globe': return <Globe size={18} strokeWidth={1.8} />
    case 'server': return <Server size={18} strokeWidth={1.8} />
    case 'database': return <Database size={18} strokeWidth={1.8} />
    case 'network':
    case 'gateway': return <Network size={18} strokeWidth={1.8} />
    case 'layers': return <Layers size={18} strokeWidth={1.8} />
    case 'shield': return <Shield size={18} strokeWidth={1.8} />
    case 'list': return <List size={18} strokeWidth={1.8} />
    case 'monitor': return <Monitor size={18} strokeWidth={1.8} />
    default: return <Box size={18} strokeWidth={1.8} />
  }
}

export function ArchNodeView({ data, selected }: NodeProps<ArchNode>) {
  const catalogEntry = NODE_CATALOG.find((item) => item.type === data.type)
  const source = data.visual === 'source'
  const target = data.visual === 'target'

  return (
    <div
      aria-label={copy.nodeAccessibleLabel(data.label, data.type)}
      className={`relative flex min-w-[178px] items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${source || target ? 'border-accent ring-2 ring-accent/20' : selected ? 'border-accent ring-2 ring-accent/20' : 'border-border'} ${target ? 'bg-accent/5' : 'bg-surface'}`}
    >
      <Handle className="!size-2 !border-0 !bg-accent" type="target" position={Position.Left} aria-label={copy.nodeInputLabel(data.label)} />
      <span className="shrink-0 text-text-2" aria-hidden="true">
        <NodeIcon name={catalogEntry?.icon} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate text-[13px] font-semibold text-text">{data.label}</span>
        <span className="truncate text-[11px] font-normal text-text-2">{data.type}</span>
      </span>
      {source && <span className="ml-auto shrink-0 text-[9px] font-semibold uppercase tracking-wide text-accent">{copy.fromTag}</span>}
      {target && <span className="ml-auto shrink-0 text-[9px] font-semibold uppercase tracking-wide text-accent">{copy.toTag}</span>}
      <Handle className="!size-2 !border-0 !bg-accent" type="source" position={Position.Right} aria-label={copy.nodeOutputLabel(data.label)} />
    </div>
  )
}

export const nodeTypes = { architecture: ArchNodeView }
