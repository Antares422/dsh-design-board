const test = require('node:test')
const assert = require('node:assert/strict')
const { setup } = require('./host.cjs')

test('209 套预设按类别、展示名和 ysl 检索，选用与清空同步', async t => {
  const { page, enter } = await setup(t)
  await enter()
  await page.getByTitle('选择设计体系').click()
  const rows = page.locator('.dsb-picker-row[data-id]')
  assert.equal(await rows.count(), 209)
  const category = page.getByRole('combobox')
  await category.selectOption({ index: 1 })
  const count = await rows.count()
  assert.ok(count > 0 && count < 209)
  await category.selectOption({ index: 0 })
  const ysl = page.locator('.dsb-picker-row[data-id="ysl"]')
  for (const query of ['Saint Laurent', 'ysl']) {
    await page.getByPlaceholder('搜索设计体系').fill(query)
    assert.match(await ysl.innerText(), /Saint Laurent/)
    assert.ok(await rows.count() < 209)
  }
  await ysl.click()
  await page.locator('.dsb-picker-row[data-id="ysl"][data-active="true"]').waitFor()
  t.diagnostic(`预览选中时 iframe 总数 ${await page.locator('iframe').count()}`)
  const sync = selected => page.waitForRequest(req => req.url().endsWith('/context') &&
    req.postDataJSON().text.includes('<design-preset id="ysl"') === selected)
  await Promise.all([sync(true), ysl.dblclick()])
  await page.getByTitle('设计体系：Saint Laurent').click()
  await Promise.all([sync(false), page.getByText('不指定设计系统').click()])
  await page.getByTitle('选择设计体系').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('dsb:preset:board:design/demo/board.json')), '__none__')
})

for (const width of [420, 1280]) test(`${width}px 预设抽屉完整显示 Star 和选用按钮`, async t => {
  const { page, enter } = await setup(t)
  await page.setViewportSize({ width, height: 800 })
  await enter()
  await page.getByTitle('选择设计体系').click()
  const picker = page.locator('.dsb-picker')
  const listPane = page.locator('.dsb-picker-list')
  assert.ok(await picker.evaluate(el => {
    const list = el.querySelector('.dsb-picker-list')
    const detail = el.querySelector('.dsb-picker-detail')
    const pRect = el.getBoundingClientRect()
    const lRect = list.getBoundingClientRect()
    const dRect = detail.getBoundingClientRect()
    return lRect.bottom <= pRect.bottom + 1 && dRect.bottom <= pRect.bottom + 1
  }), `${width}px picker panes must fit inside drawer height`)
  assert.ok((await listPane.boundingBox()).height <= (await picker.boundingBox()).height + 1)
  await page.locator('.dsb-picker-row[data-id="ysl"]').click()
  const star = page.locator('.dsb-star-link')
  const apply = page.getByRole('button', { name: '选用', exact: true })
  for (const control of [star, apply]) {
    assert.ok(await control.evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth && el.parentElement.scrollWidth <= el.parentElement.clientWidth
    }))
    await control.click({ trial: true })
  }
  await star.evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }))
  await star.click()
  await apply.click()
  await page.getByTitle('设计体系：Saint Laurent').waitFor()
})
