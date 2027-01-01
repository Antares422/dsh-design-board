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
