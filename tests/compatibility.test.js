import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import { fileAddress } from '../src/shared/paths.ts'

const require = createRequire(import.meta.url)
let client
const load = ({ factory }) => {
  client = factory(name => {
    assert.ok(['react', 'react-dom', 'react/jsx-runtime'].includes(name))
    return require(name)
  })
}
Function('window', readFileSync(new URL('../client.js', import.meta.url), 'utf8'))({ __ModuleLoader__: { load } })

function mount(modern, row = {}, session) {
  let host, face
  const calls = []
  const files = Object.fromEntries(['list', 'readBytes', 'changes'].map(method =>
    [method, (...args) => calls.push([method, ...args])]))
  const sessions = {
    list: { getSnapshot: () => ({ byId: { s: row } }) },
    binding: () => ({ session: session ?? { getSnapshot: () => row, projections: { faceOf(key) {
      if (key === 'workingDirectory') return { getSnapshot: () => row.projectionValues?.workingDirectory }
      assert.equal(key, 'workingDirectoryHost')
      return { getSnapshot: () => host }
    } } } }),
  }
  const normalize = key => modern ? key.replaceAll('.', ':') : key
  const services = { sessions, [normalize('remote.workspaceFiles')]: files }
  assert.ok(client.inject.map(normalize).includes(normalize('remote.workspaceFiles')))
  client.apply({
    get: key => services[normalize(key)],
    remote: { workspaceFiles: files },
    effect: fn => fn(),
    sidebarRightTabs: { register: tab => assert.equal(tab.kind, 'design-board') },
    slots: {
      inject: (_, fn) => fn(),
      register: slot => { face = slot.inject('s') },
    },
  })
  return { face, calls, setHost(value) { host = value } }
}

test('0.2/0.3 保留 workspaceFiles 字符串路径与参数顺序', async () => {
  const { face, calls } = mount(false)
  const signal = new AbortController().signal
  await face.list('design', signal)
  await face.readBytes('design/a/board.json', signal)
  face.watchDir('design/a', signal)
  assert.deepEqual(calls, [
    ['list', 's', 'design', signal],
    ['readBytes', 's', 'design/a/board.json', {}, signal],
    ['changes', 's', 'design/a', signal],
  ])
})

test('0.4 文件坐标跟随工作目录和执行主机，远程目录只轮询', async () => {
  const row = { cwd: '/home', projectionValues: { workingDirectory: '/work/' } }
  const { face, calls, setHost } = mount(true, row)
  const signal = new AbortController().signal
  await face.list('design', signal)
  await face.readBytes('/work/design/a/board.json', signal)
  row.projectionValues.workingDirectory = null
  face.watchDir('design/a', signal)
  setHost({ id: 'build/1', cwd: '/srv' })
  const remote = face.filesForHost('build/1')
  await remote.readBytes('design/a/index.html', signal)
  remote.watchDir('design/a', signal)
  assert.deepEqual(calls, [
    ['list', 's', { path: '/work/design' }, signal],
    ['readBytes', 's', { path: '/work/design/a/board.json' }, {}, signal],
    ['changes', 's', { path: '/home/design/a' }, signal],
    ['readBytes', 's', { path: '/srv/design/a/index.html', hostId: 'build/1' }, {}, signal],
  ])
  assert.equal(fileAddress('s', 'design/a/board.json', face.executionHostId()), 'dsh-resource://file/session/s/design/a/board.json?host=build%2F1')
  setHost(undefined)
  await assert.rejects(remote.list('design'), /执行主机/)
  await assert.rejects(mount(true).face.list('design'), /工作目录/)
})

test('0.4 投影缺失时回退到列表目录，目录未就绪或主机不匹配时仅轮询', async () => {
  for (const session of [{}, { projections: { faceOf: () => undefined } }]) {
    const row = {}
    const { face, calls } = mount(true, row, session)
    assert.equal(face.executionHostId(), undefined)
    assert.equal(face.watchDir('design'), undefined)
    row.cwd = '/ready'
    assert.equal(face.filesForHost('other').watchDir('design'), undefined)
    await face.list('design')
    assert.deepEqual(calls, [['list', 's', { path: '/ready/design' }, undefined]])
  }
})

test('新版投影阻止空会话绑定，并按当前执行目录识别写入与交付事件', async () => {
  const live = { id: 'live', header: { cwd: '/old' }, seq: 3 }
  const routes = {}, events = {}
  const blank = new Set(['live', 'cold'])
  const snapshot = (session, keys) => {
    assert.deepEqual(keys, ['sessionListMetadata'])
    return { values: { sessionListMetadata: { blank: blank.has(session.id) } } }
  }
  const services = {
    webServer: { register: route => { routes[route.path] = route.handler } },
    sessions: { get: id => id === 'live' ? live : undefined },
    sessionPersistence: { stat: id => ({ header: { id } }) },
    sessionProjections: { getProjections: snapshot, getProjectionsFromCache: snapshot },
    workingDirectory: { host: () => ({ id: 'remote', cwd: '/srv' }) },
  }
  apply({
    get: key => services[key], effect: fn => fn(), on: (key, fn) => { events[key] = fn },
    skills: { register() {} }, tools: { register() {} },
  })
  const binding = async (sessionId, method = 'GET') => {
    const req = Readable.from([JSON.stringify({ sessionId, boardPath: 'design/a/board.json' })])
    req.method = method
    req.url = '/dsh-design-board/binding?sessionId=' + sessionId
    let result
    await routes['/dsh-design-board/binding'](req, { writeHead() {}, end(body) { result = JSON.parse(body) } })
    return result.boardPath
  }
  for (const id of ['live', 'cold']) assert.equal(await binding(id, 'POST'), null)
  assert.equal(await binding('active', 'POST'), 'design/a/board.json')
  blank.delete('live')
  events['session/event'](live, { type: 'deliverables/presented', data: { files: [{ path: '/srv/design/b/index.html' }] } })
  events['tools/result']({ agent: { session: { id: 'write' } }, name: 'write', arguments: { file_path: '/srv/design/c/board.json' } }, {})
  assert.equal(await binding('live'), 'design/b/board.json')
  assert.equal(await binding('write'), 'design/c/board.json')
})
