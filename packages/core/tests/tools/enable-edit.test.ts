import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { enableEdit, setEditableAdapter, type EditableHost } from '../../src/geometry-model/editable-bind.ts'

const geometryDir = join(dirname(fileURLToPath(import.meta.url)), '../../src/geometry-model')

function geometrySources(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...geometrySources(path))
    } else if (entry.name.endsWith('.ts')) {
      out.push(path)
    }
  }
  return out
}

function fakeHost(): EditableHost {
  return {
    _map: null,
    options: {},
    getEditorClass() {
      return undefined
    },
    enableEdit() {
      return undefined
    },
    createEditor() {
      return undefined
    },
    _onEditableAdd() {},
    on() {
      return undefined
    },
  }
}

describe('enableEdit adapter', () => {
  it('geometry-model не импортирует tools', () => {
    for (const file of geometrySources(geometryDir)) {
      const src = readFileSync(file, 'utf8')
      assert.equal(/from ['"][^'"]*\/tools\//.test(src), false, file)
    }
  })

  it('enableEdit без адаптера бросает ошибку', () => {
    assert.throws(() => enableEdit(fakeHost()), /Editable ещё не подключен/)
  })

  it('enableEdit идёт через зарегистрированный адаптер', () => {
    const host = fakeHost()
    let called = 0
    setEditableAdapter({
      createEditor() {
        return undefined
      },
      enableEdit(next) {
        called += 1
        assert.equal(next, host)
        return { ok: true }
      },
      editEnabled() {
        return false
      },
      disableEdit() {},
      toggleEdit() {},
      onEditableAdd() {},
    })

    assert.deepEqual(enableEdit(host), { ok: true })
    assert.equal(called, 1)
  })
})
