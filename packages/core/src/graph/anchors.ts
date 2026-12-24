import type { GraphNodeInput, GraphPortAnchor } from './types'

const PORT_INSET = 6

/**
 * Якоря портов в layout px от левого верхнего угла ноды
 * @param node 
 * @returns 
 */
export function graphPortAnchors (node: GraphNodeInput): GraphPortAnchor[] {
  if (node.portAnchors?.length) {
    return node.portAnchors
  }
  const out: GraphPortAnchor[] = []
  const place = (ports: { key: string }[] | undefined, side: 'in' | 'out') => {
    const list = ports || []
    const n = Math.max(list.length, 1)
    for (let i = 0; i < list.length; i++) {
      out.push({
        key: list[i].key,
        side,
        x: side === 'in' ? PORT_INSET : node.width - PORT_INSET,
        y: node.height * ((i + 0.5) / n),
      })
    }
  }
  place(node.visual.inPorts, 'in')
  place(node.visual.outPorts, 'out')
  return out
}
