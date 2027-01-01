import test from 'node:test'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { withFrameScripts, FRAME_SCRIPT, PRE_SCRIPT } from '../src/canvas/frameScript.ts'

test('报错探针插在 <head> 之后，看板脚本接在末尾', () => {
  const out = withFrameScripts('<!doctype html><html><head><title>x</title></head><body>b</body></html>')
  assert.ok(out.startsWith('<!doctype html><html><head>' + PRE_SCRIPT + '<title>'))
  assert.ok(out.endsWith(FRAME_SCRIPT))
})

test('没有 <head> 就插在 <html> 之后；都没有则放文档类型之后', () => {
  assert.ok(withFrameScripts('<html lang="zh"><body>b</body></html>').startsWith('<html lang="zh">' + PRE_SCRIPT))
  assert.ok(withFrameScripts('<!doctype html><p>b</p>').startsWith('<!doctype html>' + PRE_SCRIPT))
  assert.ok(withFrameScripts('<p>b</p>').startsWith(PRE_SCRIPT + '<p>'))
})

test('<header> 不会被当成 <head>', () => {
  const out = withFrameScripts('<html><body><header>h</header></body></html>')
  assert.ok(out.startsWith('<html>' + PRE_SCRIPT))
})

function runFrame({ name = '', document = {} } = {}) {
  const events = {}, messages = []
  const context = {
    window: { name }, parent: { postMessage: message => messages.push(message) },
    document: { documentElement: { getAttribute: () => 'light' }, styleSheets: [], ...document },
    addEventListener: (name, fn) => { events[name] = fn },
    setTimeout: fn => fn(),
  }
  for (const script of [PRE_SCRIPT, FRAME_SCRIPT]) {
    runInNewContext(script.slice('<script>'.length, -'</script>'.length), context)
  }
  return { events, messages }
}

test('独立脚本把渲染后的 DOM 和请求 id 交回宿主', () => {
  const { events, messages } = runFrame({ document: {
    documentElement: { getAttribute: () => 'light', cloneNode: () => ({ outerHTML: '<html>live</html>', querySelectorAll: () => [] }) },
    querySelectorAll: () => [],
  } })
  events.message({ data: { dsb: 'snapshot', id: 42 } })
  assert.deepEqual({ ...messages.at(-1) }, { dsb: 'snapshot', id: 42, html: '<html>live</html>' })
})

test('snapshot 会带上表单当前值和 canvas 像素，避免导出空白', () => {
  const input = {}, textarea = {}, image = {}
  const copy = { querySelectorAll: selector => selector === 'canvas'
    ? [{ parentNode: { replaceChild: img => Object.assign(image, img) } }]
    : [{ setAttribute: (key, value) => { input[key] = value } }, textarea] }
  const { events } = runFrame({ document: {
    documentElement: { getAttribute: () => 'light', cloneNode: () => copy },
    querySelectorAll: selector => selector === 'canvas'
      ? [{ toDataURL: () => 'data:image/png;base64,abc', getAttribute: () => null }]
      : [{ tagName: 'INPUT', value: 'edited' }, { tagName: 'TEXTAREA', value: 'memo' }],
    createElement: () => ({ setAttribute(key, value) { this[key] = value } }),
  } })
  events.message({ data: { dsb: 'snapshot' } })
  assert.equal(input.value, 'edited')
  assert.equal(textarea.textContent, 'memo')
  assert.equal(image.src, 'data:image/png;base64,abc')
})

test('看板脚本在加载后检测渲染视口横向溢出并上报 layout 事件', () => {
  const { events, messages } = runFrame({ document: {
    documentElement: { getAttribute: () => 'light', clientWidth: 420, scrollWidth: 512 },
  } })
  events.load()
  assert.equal(messages.at(-1).dsb, 'layout')
  assert.match(messages.at(-1).message, /92px/)
})

test('画布帧转发 wheel 和 pan，沉浸帧不拦截', () => {
  const { events, messages } = runFrame()
  events.wheel({ preventDefault() {}, deltaY: 10 })
  assert.equal(messages.at(-1).dsb, 'wheel')
  assert.equal(messages.at(-1).deltaY, 10)
  events.pointerdown({ button: 1, preventDefault() {} })
  assert.equal(messages.at(-1).dsb, 'pan')
  assert.equal(messages.at(-1).phase, 'start')
  const immersive = runFrame({ name: 'dsb-immersive' })
  assert.equal(immersive.events.wheel, undefined)
  assert.equal(immersive.events.pointerdown, undefined)
})
