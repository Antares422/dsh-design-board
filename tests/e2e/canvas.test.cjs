const test = require('node:test')
const assert = require('node:assert/strict')
const { setup } = require('./host.cjs')

test('双帧主题、交互、选中反馈、文字批注与擦除、沉浸退出', async t => {
  const { page, enter } = await setup(t)
  await enter()
  const first = page.locator('iframe[title="方案 0"]')
  const frame = first.contentFrame()
  await page.getByTitle('切换到深色').first().click()
  await frame.locator('html[data-theme="dark"]').waitFor()
  await page.getByTitle('切换到浅色').click()
  await frame.locator('html[data-theme="light"]').waitFor()
  await page.getByTitle(/^交互 I/).click()
  await page.locator('iframe[title="方案 0"][style*="pointer-events: auto"]').waitFor()
  await frame.getByText('中文按钮 0').press('Enter')
  await frame.getByText('已点击').waitFor()
  const box = await first.boundingBox()
  assert.ok((await page.locator('iframe[title="方案 1"]').boundingBox()).x >= box.x + box.width)
  const feedback = pattern => page.waitForRequest(req => req.url().endsWith('/context') && pattern.test(req.postDataJSON().text))
  await page.getByTitle(/^选择 V/).click()
  await Promise.all([feedback(/<design-feedback[^]*<selected.*已点击/), page.mouse.click(box.x + 45, box.y + 40)])
  await page.keyboard.press('Escape')
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 })
  await Promise.all([feedback(/via="box"/), page.mouse.up()])
  await page.getByTitle('文字 T').click()
  await page.mouse.click(box.x + 95, box.y + 160)
  await page.locator('textarea').fill('改大字号')
  await Promise.all([feedback(/<annotation[^]*改大字号/), page.keyboard.press('Enter')])
  await page.getByTitle('橡皮擦 E').click()
  const note = page.getByText('改大字号', { exact: true })
  const rect = await note.boundingBox()
  await page.mouse.click(rect.x + 5, rect.y + 5)
  await note.waitFor({ state: 'detached' })
  await page.getByTitle(/^选择 V/).click()
  await page.mouse.dblclick(box.x + 100, box.y + 100)
  const immersive = page.locator('iframe[name="dsb-immersive"]')
  await immersive.contentFrame().getByRole('button').press('Escape')
  await immersive.waitFor({ state: 'detached' })
})

test('旧版批注与未知数据混存时保留原文并显示合法文字', async t => {
  const { page, enter } = await setup(t, { directory: true })
  const key = 'dsb:annotations:design/demo/board.json'
  const raw = JSON.stringify([{ type: 'text', x: 20, y: 80, text: '旧批注' },
    { type: 'pen', id: 'bad' }, { type: 'pen', points: {} }, null])
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, raw])
  await enter()
  assert.equal(await page.evaluate(k => localStorage.getItem(k), key), raw)
  await page.getByText('旧批注', { exact: true }).waitFor()
})

async function holdProbes(page) {
  await page.getByTitle('切换到深色').nth(1).waitFor()
  await page.evaluate(() => {
    window.probes = []
    window.deliver = index => {
      const { data, source } = probes[index]
      dispatchEvent(new MessageEvent('message', { data: { ...data, dsb: 'probed' }, source }))
    }
    window.point = (type, index = 0) => {
      const iframe = document.querySelectorAll('.react-flow__node iframe')[index]
      const r = iframe.getBoundingClientRect()
      iframe.parentElement.lastElementChild.dispatchEvent(new PointerEvent(type, {
        bubbles: true, clientX: r.x + 35, clientY: r.y + 25,
      }))
    }
  })
}

test('同一动画帧合并 hover，离开后丢弃迟到的探针', async t => {
  const { page, enter } = await setup(t)
  await enter()
  await holdProbes(page)
  await page.evaluate(() => {
    for (let i = 0; i < 30; i++) point('pointermove')
  })
  await page.waitForFunction(() => probes.length)
  await page.evaluate(() => {
    point('pointermove')
    point('mouseout')
    deliver(0)
  })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await page.evaluate(() => probes.length), 1)
  assert.equal(await page.locator('.react-flow__node iframe + div + div').count(), 0)
})

test('Esc、工具切换和更新的点击使旧选取失效', async t => {
  const { page, enter } = await setup(t, { directory: true })
  await enter()
  await holdProbes(page)
  const selected = page.locator('.react-flow__node span').getByText(/^button$/i)
  for (const [index, key] of ['Escape', 'h'].entries()) {
    await page.evaluate(() => {
      document.querySelector('.dsb-root').focus()
      point('click')
    })
    await page.waitForFunction(i => probes.length > i, index)
    await page.keyboard.press(key)
    await page.evaluate(i => deliver(i), index)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await selected.count(), 0)
    assert.equal(await page.evaluate(() => face('demo').getDesignPath() || null), null)
    await page.keyboard.press('v')
  }
  await page.evaluate(() => { point('click'); point('click', 1) })
  await page.waitForFunction(() => probes.length === 4)
  await page.evaluate(() => {
    probes.sort((a, b) => a.data.id - b.data.id)
    deliver(3)
    deliver(2)
  })
  await page.locator('.react-flow__node').nth(1).getByText(/^button$/i).waitFor()
  assert.equal(await selected.count(), 1)
})
