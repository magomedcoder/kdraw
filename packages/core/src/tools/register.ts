import type { Tool } from './tool'

/**
 * Подключение инструментов к хосту без побочных эффектов addInitHook.
 * Реестр хранится в WeakMap, хост не мутируется.
 */

const registry = new WeakMap<object, Map<string, Tool>>()

function toolsOf(host: object): Map<string, Tool> {
  let tools = registry.get(host)
  if (!tools) {
    tools = new Map()
    registry.set(host, tools)
  }
  return tools
}

/**
 * Включает инструмент на хосте; инструмент с тем же id заменяется
 * @param host 
 * @param tool 
 * @returns 
 */
export function useTool<T extends Tool>(host: object, tool: T): T {
  const tools = toolsOf(host)
  const prev = tools.get(tool.id)
  if (prev && prev !== tool) prev.disable()
  tools.set(tool.id, tool)
  tool.enable(host)
  return tool
}

/**
 * Синоним useTool
 */
export const registerTool = useTool

/**
 * Выключает и забывает инструмент (по экземпляру или id)
 * @param host 
 * @param tool 
 * @returns 
 */
export function releaseTool(host: object, tool: Tool | string): boolean {
  const tools = registry.get(host)
  if (!tools) {
    return false
  }

  const id = typeof tool === 'string' ? tool : tool.id
  const found = tools.get(id)
  if (!found) {
    return false
  }

  found.disable()
  tools.delete(id)
  return true
}

export function getTool<T extends Tool = Tool>(host: object, id: string): T | undefined {
  return registry.get(host)?.get(id) as T | undefined
}

export function listTools(host: object): Tool[] {
  return [...(registry.get(host)?.values() ?? [])]
}

/**
 * Выключает и забывает все инструменты хоста
 * @param host 
 * @returns 
 */
export function releaseAllTools(host: object): void {
  const tools = registry.get(host)
  if (!tools) {
    return
  }

  for (const tool of tools.values()) {
    tool.disable()
  }
  registry.delete(host)
}
