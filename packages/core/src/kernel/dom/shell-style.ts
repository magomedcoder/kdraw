export const KDRAW_DEFAULT_BG = '#ddd'

function containerCanvas (container: HTMLElement): HTMLElement | null {
  return container.querySelector(':scope > .kdraw-canvas')
}

export function applyContainerShell (el: HTMLElement): void {
  el.style.overflow = 'hidden'
  el.style.outlineOffset = '1px'
  el.style.setProperty('-webkit-tap-highlight-color', 'transparent')
  if (!el.style.background && !el.style.backgroundColor) {
    el.style.background = KDRAW_DEFAULT_BG
  }
  syncContainerChrome(el)
}

export function applyPaneShell (el: HTMLElement): void {
  el.style.position = 'absolute'
  el.style.left = '0'
  el.style.top = '0'
  if (!el.style.zIndex) {
    el.style.zIndex = '400'
  }
}

export function applyCanvasShell (el: HTMLElement): void {
  el.style.position = 'absolute'
  el.style.left = '0'
  el.style.top = '0'
}

function isDragging (): boolean {
  return typeof document !== 'undefined' && document.body.classList.contains('kdraw-dragging')
}

export function syncContainerChrome (container: HTMLElement, canvas?: HTMLElement | null): void {
  const cl = container.classList
  const touchZoom = cl.contains('kdraw-touch-zoom')
  const touchDrag = cl.contains('kdraw-touch-drag')

  if (touchDrag && touchZoom) {
    container.style.touchAction = 'none'
  } else if (touchZoom) {
    container.style.touchAction = 'pan-x pan-y'
  } else if (touchDrag) {
    container.style.touchAction = 'pinch-zoom'
  } else {
    container.style.touchAction = ''
  }

  let cursor = ''
  if (cl.contains('kdraw-crosshair') || cl.contains('kdraw-editable-drawing')) {
    cursor = 'crosshair'
  } else if (isDragging() && cl.contains('kdraw-grab')) {
    cursor = 'grabbing'
  } else if (cl.contains('kdraw-grab')) {
    cursor = 'grab'
  }
  container.style.cursor = cursor

  const target = canvas === undefined ? containerCanvas(container) : canvas
  if (target) {
    syncCanvasCursor(target, container)
  }
}

export function syncCanvasCursor (canvas: HTMLElement, container: HTMLElement): void {
  const cl = container.classList
  if (cl.contains('kdraw-crosshair') || cl.contains('kdraw-editable-drawing')) {
    canvas.style.cursor = 'crosshair'
  } else if (isDragging() && cl.contains('kdraw-grab')) {
    canvas.style.cursor = 'grabbing'
  } else if (canvas.classList.contains('kdraw-interactive')) {
    canvas.style.cursor = 'pointer'
  } else if (cl.contains('kdraw-grab')) {
    canvas.style.cursor = 'grab'
  } else {
    canvas.style.cursor = ''
  }
}

export function syncAllContainerChrome (): void {
  if (typeof document === 'undefined') {
    return
  }
  document.querySelectorAll('.kdraw-container').forEach((node) => {
    syncContainerChrome(node as HTMLElement)
  })
}
