
function userAgentContains(str: string): boolean {
  return navigator.userAgent.toLowerCase().includes(str)
}

export interface BrowserFlags {
  chrome: boolean
  safari: boolean
  mobile: boolean
  mobileOpera: boolean // Мобильный Opera (отключает zoom-анимацию)
  pointer: boolean // Поддержка Pointer Events
  touch: boolean // Доступны touch- или pointer-события
  touchNative: boolean // Touch Events API
  retina: boolean // Экраны с высокой плотностью / масштабирование
  mac: boolean
  linux: boolean
}

const opera = userAgentContains('opera') || userAgentContains('opr/')

const chrome = userAgentContains('chrome')

const safari = !chrome && userAgentContains('safari')

const mobile = typeof orientation !== 'undefined' || userAgentContains('mobile')

const mobileOpera = mobile && opera

const pointer = typeof PointerEvent !== 'undefined'

const touchNative = 'ontouchstart' in window || typeof TouchEvent !== 'undefined'

const touch = touchNative || pointer

const retina = (window.devicePixelRatio || 1) > 1

const mac = navigator.platform.startsWith('Mac')

const linux = navigator.platform.startsWith('Linux')

const Browser: BrowserFlags = {
  chrome,
  safari,
  mobile,
  mobileOpera,
  pointer,
  touch,
  touchNative,
  retina,
  mac,
  linux
}

export default Browser
