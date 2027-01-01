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
