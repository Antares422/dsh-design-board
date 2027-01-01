const assert = require('node:assert/strict')
const test = require('node:test')
const { setup } = require('./host.cjs')

for (const binary of ['Uint8Array', 'Blob']) {
  test(`DSH ${binary} 清单和 HTML`, async t => {
    const { page, enter } = await setup(t, { binary })
    await enter()
    await page.frameLocator('iframe[title="方案 0"]').getByText('中文按钮 0').waitFor()
    await page.evaluate(() => window.unmount())
  })
}

test('HTML 暂时不可读和清单损坏时保留已有校验与画板', async t => {
  const { page, enter } = await setup(t, { ready: [true, false] })
  await enter()
  await page.evaluate(() => {
    delete window.boardFiles['1.html']
    const manifest = JSON.parse(window.boardFiles['board.json'])
    manifest.title = '第二版'
    window.boardFiles['board.json'] = JSON.stringify(manifest)
    window.dispatchEvent(new Event('focus'))
  })
  await page.locator('strong[title="第二版"]').waitFor()
  await page.getByText('正在优化', { exact: false }).waitFor({ timeout: 1500 })
  await page.evaluate(() => {
    window.boardFiles['board.json'] = '{'
    window.boardFiles['0.html'] = window.boardFiles['0.html'].replace('中文按钮 0', '更新后的按钮')
    window.dispatchEvent(new Event('focus'))
  })
  await page.frameLocator('iframe[title="方案 0"]').getByText('更新后的按钮').waitFor()
  await page.locator('strong[title="第二版"]').waitFor()
})

test('切换会话后迟到的旧 HTML 不覆盖新帧', async t => {
  const { page, enter } = await setup(t, { binary: 'Blob' })
  await enter()
  await page.evaluate(() => {
    const read = workspaceFiles.readBytes
    workspaceFiles.readBytes = async (id, location) => {
      const result = await read(id, location)
      if (id === 'demo' && location.path.endsWith('0.html')) {
        await new Promise(resolve => { window.release = resolve })
      }
      return result
    }
    dispatchEvent(new Event('focus'))
  })
  await page.waitForFunction(() => !!window.release)
  await page.evaluate(() => {
    boardFiles['0.html'] = boardFiles['0.html'].replace('中文按钮 0', '新会话')
    switchSession('other')
  })
  const button = page.frameLocator('iframe[title="方案 0"]').getByText('新会话')
  await button.waitFor()
  await page.evaluate(() => window.release())
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.ok(await button.isVisible())
})
