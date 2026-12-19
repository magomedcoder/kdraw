export interface BrowserFlags {
  pointer: boolean // Поддержка Pointer Events
  touch: boolean // Доступны touch- или pointer-события
  touchNative: boolean // нативные Touch Events / maxTouchPoints
  retina: boolean // Экраны с высокой плотностью / масштабирование
  mobile: boolean
  safari: boolean // tapHold default; без UA-CSS классов
}

type NavigatorUAData = {
  mobile?: boolean
}

type SafariWindow = Window & {
  safari?: unknown
  chrome?: unknown
}

function getUAData(): NavigatorUAData | undefined {
  return (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData
}

function coarsePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

function noHover(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none)').matches
}

const uaData = typeof navigator !== 'undefined' ? getUAData() : undefined
const win = typeof window !== 'undefined' ? (window as SafariWindow) : undefined

const pointer = typeof PointerEvent !== 'undefined'

const touchNative = !!win && ('ontouchstart' in win || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0))

const touch = touchNative || pointer

const retina = !!win && (win.devicePixelRatio || 1) > 1

const mobile = uaData?.mobile === true || (coarsePointer() && (noHover() || touchNative))

const safari = !!win && !win.chrome && (typeof win.safari !== 'undefined' || 'GestureEvent' in win)

const Browser: BrowserFlags = {
  pointer,
  touch,
  touchNative,
  retina,
  mobile,
  safari,
}

export default Browser
