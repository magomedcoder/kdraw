import type { SceneObject } from './object'

function resolveOverlayContent (content: unknown, source?: SceneObject): unknown {
  return typeof content === 'function' ? (content as (layer: SceneObject) => unknown)(source || ({} as SceneObject)) : content
}

export function overlayContentToPlainText (content: unknown, source?: SceneObject): string {
  const resolved = resolveOverlayContent(content, source)
  if (resolved && typeof resolved === 'object' && 'nodeType' in (resolved as object)) {
    const el = resolved as { innerText?: string; textContent?: string | null }
    return el.innerText || el.textContent || ''
  }
  return String(resolved ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, '')
    .trim()
}
