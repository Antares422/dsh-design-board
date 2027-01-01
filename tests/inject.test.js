import test from 'node:test'
import assert from 'node:assert/strict'
import * as hostMod from '../index.js'
import { Readable } from 'node:stream'

test('host injects connection statically and leaves authentication optional', () => {
  assert.ok(hostMod.inject.includes('connection'))
  assert.ok(!hostMod.inject.includes('connection.authentication'))
})

test('routes use fallback admission before injection and after disposal, and scoped admit while active', async () => {
  let activate
  const routes = new Map()
  let admitResult = { rejection: 503 }
  const available = new Set(['skills', 'tools', 'webServer', 'connection', 'connection.authentication'])

  const makeCtx = (injected) => ({
    get(service) {
      if (service === 'webServer') return { register: ({ path, handler }) => { routes.set(path, handler); return () => {} } }
      if (service === 'connection') {
        return {
          requestRejection: () => 401,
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
      assert.deepEqual(deps, ['connection', 'connection.authentication'])
      assert.ok(deps.every(dep => available.has(dep)))
      activate = () => cb(makeCtx(new Set([...injected, ...deps])))
    },
    on() {},
    skills: { register: () => () => {} },
    tools: { register: () => () => {} },
  })

  const rootCtx = makeCtx(new Set(hostMod.inject))
  assert.throws(() => rootCtx.get('connection').admit({}), /connection\.authentication/)

  hostMod.apply(rootCtx)

  const hit = async (body, route = 'context') => {
    const req = Readable.from([JSON.stringify(body)])
    req.method = 'POST'
    req.url = '/dsh-design-board/' + route
    let status = 0
    let out = ''
    await routes.get(req.url)(req, {
      writeHead(s) { status = s },
      end(c = '') { out += c },
    })
    return { status, out }
  }

  for (const route of ['context', 'binding']) {
    assert.deepEqual(await hit({}, route), { status: 401, out: 'unauthorized' })
  }
  const dispose = activate()
  assert.deepEqual(await hit({}, 'binding'), { status: 503, out: 'authentication unavailable' })
  assert.deepEqual(await hit({ sessionId: 's1', text: 'x' }), { status: 503, out: 'authentication unavailable' })
  admitResult = { peer: { id: 'p1' } }
  assert.deepEqual(await hit({ sessionId: 's1', text: 'ok' }), { status: 204, out: '' })
  // Unknown / malformed admit results must fail closed instead of allowing requests through.
  for (const bad of [undefined, null, {}, 'bad']) {
    admitResult = bad
    assert.deepEqual(await hit({ sessionId: 's1', text: 'nope' }), { status: 401, out: 'unauthorized' })
  }
  admitResult = { rejection: '401' }
  assert.deepEqual(await hit({ sessionId: 's1', text: 'nope' }), { status: 503, out: 'authentication unavailable' })
  dispose()
  assert.deepEqual(await hit({}), { status: 401, out: 'unauthorized' })
})
