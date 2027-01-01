const test = require('node:test')
const assert = require('node:assert/strict')
const { setup } = require('./host.cjs')

test('目录首帧预览、静态 Star 外链和进入画布', async t => {
  const { page, enter } = await setup(t, { directory: true, binary: 'Blob' })
  await page.getByRole('heading', { name: '设计目录' }).waitFor()
  const star = page.getByRole('link', { name: 'Star' })
  assert.equal(await star.getAttribute('href'), 'https://github.com/Antares422/dsh-design-board')
  await page.frameLocator('.dsb-dir-preview iframe').getByText('中文按钮 0').waitFor()
  await enter()
  await page.locator('iframe[title="方案 1"]').waitFor()
})
