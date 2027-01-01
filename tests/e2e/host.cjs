const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildSync } = require('esbuild')
const { chromium } = require('playwright')

const client = fs.readFileSync(process.env.DSB_CLIENT || path.join(__dirname, '../../client.js'))
const host = buildSync({
  stdin: { contents: `
    const React = require('react')
    const modules = { react: React, 'react-dom': require('react-dom'), 'react/jsx-runtime': require('react/jsx-runtime') }
    window.__ModuleLoader__ = { load: ({ factory }) => { window.plugin = factory(id => modules[id]) } }
    const root = require('react-dom/client').createRoot(document.getElementById('root'))
    window.mount = (Board, props) => root.render(React.createElement(Board, props))
    window.unmount = () => root.unmount()
  `, resolveDir: __dirname },
  jsx: 'automatic', loader: { '.css': 'text' }, bundle: true, write: false, define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text

async function launch() {
  const executablePath = process.env.CHROMIUM_PATH
  try {
    return await chromium.launch({ executablePath })
  } catch (err) {
    if (executablePath || !err.message.includes("Executable doesn't exist")) throw err
    const local = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/chromium', '/usr/bin/google-chrome'].find(file => fs.existsSync(file))
    if (!local) throw new Error('Run npx playwright install chromium or set CHROMIUM_PATH', { cause: err })
    return chromium.launch({ executablePath: local })
  }
}

async function setup(t, { binary = 'Uint8Array', clientCode = client, directory = false, ready = [true, true] } = {}) {
  const browser = await launch()
  let page
  const errors = [], external = []
  t.after(async () => {
    try {
      if (page && process.env.E2E_ARTIFACT_DIR && (!t.passed || errors.length)) {
        fs.mkdirSync(process.env.E2E_ARTIFACT_DIR, { recursive: true })
        await page.screenshot({ path: path.join(process.env.E2E_ARTIFACT_DIR, t.name + '.png') })
      }
    } finally { await browser.close() }
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  })
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    // Export deliberately renders srcdoc without allow-scripts.
    if (msg.type() === 'error' && !msg.text().startsWith("Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed")) {
      errors.push(msg.text())
    }
  })
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === 'https://board.test') {
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
        body: '<!doctype html><body style="margin:0"><div id="root" style="height:100vh"></div><script src="/host.js"></script><script src="/client.js"></script>' })
      if (['/host.js', '/client.js'].includes(url.pathname)) return route.fulfill({
        contentType: 'application/javascript', body: url.pathname === '/host.js' ? host : clientCode,
      })
      if (!['/dsh-design-board/context', '/dsh-design-board/binding'].includes(url.pathname)) external.push(url.href)
      return route.fulfill({ json: {} })
    }
    external.push(url.href)
    return route.abort()
  })
  await page.goto('https://board.test')
  await page.evaluate(({ binary, ready, directory }) => {
    const frames = ready.map((_, i) => ({ file: i + '.html', title: '方案 ' + i, width: 400, height: 320 }))
    const files = { 'board.json': JSON.stringify({ title: '中文画板', frames }) }
    frames.forEach(({ file }, i) => {
      files[file] = ready[i] ? `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><style>
        [data-theme="dark"]{background:#222;color:white}button{width:160px;height:90px}
        </style></head><body><button onclick="this.textContent='已点击'">中文按钮 ${i}</button></body></html>` : '<p>尚未生成</p>'
    })
    window.boardFiles = files
    const workspaceFiles = window.workspaceFiles = {
      list: async (_, { path }) => ({ ok: true, value: { entries: path === '/work/design'
        ? [{ name: 'demo', type: 'directory' }] : Object.keys(files).map(name => ({ name, type: 'file' })) } }),
      readBytes: async (_, { path }) => {
        const text = files[path.split('/').pop()]
        if (text === undefined) return { ok: false, error: { code: 'missing' } }
        return { ok: true, value: { data: binary === 'Blob' ? new Blob([text]) : new TextEncoder().encode(text) } }
      },
      changes: () => undefined,
    }
    addEventListener('message', event => {
      if (window.failedSnapshots && event.data?.dsb === 'snapshot' && event.isTrusted) {
        event.stopImmediatePropagation()
        window.failedSnapshots.push(event.data.id)
        dispatchEvent(new MessageEvent('message', { source: event.source, data: { ...event.data, html: '' } }))
      }
      if (window.probes && event.data?.dsb === 'probed' && event.isTrusted) {
        event.stopImmediatePropagation()
        window.probes.push(event)
      }
    })
    window.plugin.apply({
      get: key => key === 'remote:workspaceFiles' ? workspaceFiles : undefined,
      sessions: { list: { getSnapshot: () => ({ byId: { demo: { cwd: '/work' }, other: { cwd: '/work' } } }) } },
      remote: { workspaceFiles }, effect: fn => fn(), sidebarRightTabs: { register() {} },
      slots: { inject: (_, fn) => fn(), register: (slot, Board) => {
        window.face = slot.inject
        let props = slot.inject('demo')
        const mountAt = contentId => window.mount(Board, {
          ...props,
          useTabInfo: () => ({ tab: { contentId, actions: { openResource: url => mountAt(url), openTab: () => mountAt('sidebar://design-board') } } }),
        })
        window.switchSession = id => { props = slot.inject(id); mountAt('dsh-resource://file/session/' + id + '/design/demo/board.json') }
        mountAt(directory ? undefined : 'dsh-resource://file/session/demo/design/demo/board.json')
      } },
    })
  }, { binary, ready, directory })
  const enter = async () => {
    if (directory) await page.getByText('中文画板', { exact: true }).click()
    await page.locator('strong[title="中文画板"]').waitFor()
    await page.getByTitle('导出当前页').waitFor()
  }
  return { page, enter }
}

module.exports = { setup }
