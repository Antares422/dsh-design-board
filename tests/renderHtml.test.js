import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

// html-to-image is CommonJS. Stub before importing the named ESM bindings in this test process.
const images = createRequire(import.meta.url)('html-to-image')
let rasterize
images.toPng = () => rasterize('png')
images.toJpeg = () => rasterize('jpeg')
const { renderHtml } = await import('../src/export.ts')

for (const type of ['png', 'jpeg']) {
  for (const outcome of ['resolve', 'reject']) {
    test(`renderHtml ${type} removes iframe once after delayed ${outcome}`, async t => {
      let removed = 0
      const frame = {
        style: {}, setAttribute() {}, remove() { removed++ },
        contentDocument: { images: [], documentElement: {} },
        addEventListener(_, callback) { queueMicrotask(callback) },
      }
      globalThis.document = { createElement: () => frame, body: { appendChild() {} } }
      t.after(() => { delete globalThis.document })
      const pending = Promise.withResolvers()
      rasterize = actual => {
        assert.equal(actual, type)
        return pending.promise
      }
      const result = renderHtml('', 320, 240, { type })
      await new Promise(resolve => setImmediate(resolve))
      const before = removed
      if (outcome === 'reject') {
        pending.reject(new Error('render failed'))
        await assert.rejects(result, /render failed/)
      } else {
        pending.resolve('data:image')
        assert.equal(await result, 'data:image')
      }
      assert.equal(before, 0)
      assert.equal(removed, 1)
    })
  }
}
