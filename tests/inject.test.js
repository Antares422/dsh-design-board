import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'

test('host injects connection statically and the 0.2.3 authentication service dynamically', async () => {
  const source = await readFile(new URL('../src/host.js', import.meta.url), 'utf8')
  const match = /export const inject = \[([^\]]*)\]/.exec(source)
  assert.ok(match, 'inject export missing')
  assert.match(match[1], /['"]connection['"]/)
  assert.doesNotMatch(match[1], /connection\.authentication/)
  assert.match(source, /ctx\.inject(?:\?\.)?\(\[[^\]]*['"]connection['"][^\]]*['"]connection\.authentication['"]/)

  const hostMod = await import(new URL('../index.js', import.meta.url).href)
  assert.ok(hostMod.inject.includes('connection'))
  assert.ok(!hostMod.inject.includes('connection.authentication'))
})

test('built host resolves connection.admit via injected sub-context without throwing def-site error', async () => {
  const hostMod = await import(new URL('../index.js', import.meta.url).href)
  const routes = new Map()
  let admitResult = { rejection: 503 }
  const available = new Set(['skills', 'tools', 'webServer', 'connection', 'connection.authentication'])

  const makeCtx = (injected) => ({
    get(service) {
      if (service === 'webServer') return { register: ({ path, handler }) => { routes.set(path, handler); return () => {} } }
      if (service === 'connection') {
        return {
          admit() {
            if (!injected.has('connection.authentication')) {
              throw new Error('cannot get property "connection.authentication" without inject')
            }
            return admitResult
          },
        }
      }
      return undefined
    },
    effect(fn) { fn() },
    inject(deps, cb) {
      if (!deps.every(dep => available.has(dep))) return () => {}
      let dispose
      queueMicrotask(() => {
        dispose = cb(makeCtx(new Set([...injected, ...deps])))
      })
      return () => dispose?.()
    },
    on() {},
    skills: { register: () => () => {} },
    tools: { register: () => () => {} },
  })

  const rootCtx = makeCtx(new Set(hostMod.inject))
  assert.throws(() => rootCtx.get('connection').admit({}), /connection\.authentication/)

  hostMod.apply(rootCtx)
  await new Promise(resolve => queueMicrotask(resolve))

  const hit = async (body) => {
    const req = Readable.from([JSON.stringify(body)])
    req.method = 'POST'
    req.url = '/dsh-design-board/context'
    let status = 0
    let out = ''
    await routes.get('/dsh-design-board/context')(req, {
      writeHead(s) { status = s },
      end(c = '') { out += c },
    })
    return { status, out }
  }

  assert.deepEqual(await hit({ sessionId: 's1', text: 'x' }), { status: 503, out: 'authentication unavailable' })
  admitResult = { peer: { id: 'p1' } }
  assert.deepEqual(await hit({ sessionId: 's1', text: 'ok' }), { status: 204, out: '' })
})
