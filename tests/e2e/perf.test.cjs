const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { build } = require('esbuild')
const { setup } = require('./host.cjs')

// Count actual component calls and validation in a test-only build.
async function instrument() {
  const result = await build({
    entryPoints: ['src/index.tsx'], bundle: true, write: false, format: 'cjs', jsx: 'automatic',
    loader: { '.css': 'text' }, external: ['react', 'react-dom', 'react/jsx-runtime'],
    plugins: [{ name: 'counts', setup(builder) {
      builder.onLoad({ filter: /\/(FrameNode\.tsx|validate\.ts)$/ }, ({ path }) => ({
        loader: path.endsWith('tsx') ? 'tsx' : 'ts',
        contents: readFileSync(path, 'utf8')
          .replace(/function FrameNode\(.*\) \{/, '$& window.renders.push(id);')
          .replace(/function validateFrame\(.*\) \{/, '$& window.validations++;'),
      }))
    } }],
  })
  return `window.renders=[];window.validations=0;window.blobs=0;
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=blob=>{window.blobs++;return create(blob)};
    window.__ModuleLoader__.load({factory(require){const module={exports:{}};
    ${result.outputFiles[0].text}
    return module.exports.default}})`
}

test('双帧 hover 和选区仅更新当前帧', async t => {
  const { page, enter } = await setup(t, { clientCode: await instrument() })
  await enter()
  await page.getByTitle('切换到深色').nth(1).waitFor()
  const first = page.locator('iframe[title="方案 0"]')
  await page.waitForTimeout(250)
  const box = await first.boundingBox()
  await page.evaluate(() => {
    window.originals = [...document.querySelectorAll('iframe')]
    window.loads = 0
    originals.forEach(el => el.onload = () => window.loads++)
    window.renders = []
  })
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.waitForFunction(() => window.renders.length)
  const hover = await page.evaluate(() => window.renders.splice(0))
  await page.mouse.click(box.x + 40, box.y + 40)
  await page.locator('.react-flow__node span').getByText(/^button$/i).first().waitFor()
  const clicks = await page.evaluate(() => window.renders.splice(0))
  assert.ok(await page.evaluate(() => !loads && originals.every(el => el.isConnected)))
  t.diagnostic(JSON.stringify({ hover, clicks }))
  assert.deepEqual([...new Set([...hover, ...clicks])], [hover[0]])
  assert.ok(clicks.length)
})
