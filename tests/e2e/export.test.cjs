const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { setup } = require('./host.cjs')

async function download(page, name) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name, exact: true }).press('Enter'),
  ])
  return fs.readFile(await file.path())
}

test('混合页跳过未就绪项，HTML 转义内嵌页面', async t => {
  const { page, enter } = await setup(t, { ready: [true, false] })
  await enter()
  await page.getByTitle('导出当前页').click()
  const html = (await download(page, 'HTML')).toString()
  assert.match(html, /&lt;button[^]*中文按钮 0/)
  assert.doesNotMatch(html, /方案 1|<button/)
})

test('全部未就绪时禁用所有格式', async t => {
  const { page, enter } = await setup(t, { ready: [false] })
  await enter()
  await page.getByTitle('导出当前页').click()
  for (const name of ['HTML', 'PNG', 'PDF']) assert.ok(await page.getByRole('button', { name, exact: true }).isDisabled())
})

test('沉浸导出拒绝同 id 画布回复，PNG 和 PDF 使用实时 DOM', async t => {
  const { page, enter } = await setup(t, { ready: [true] })
  await enter()
  await page.getByTitle('单独查看').click()
  const immersive = page.frameLocator('iframe[name="dsb-immersive"]')
  await immersive.getByText('中文按钮 0').press('Enter')
  await immersive.getByText('已点击').waitFor()
  await page.evaluate(() => {
    window.snapshots = []
    const canvas = document.querySelector('iframe:not([name="dsb-immersive"])')
    const immersive = document.querySelector('iframe[name="dsb-immersive"]')
    // Deliver a matching request id from the other registered WindowProxy first.
    addEventListener('message', event => {
      if (event.source !== immersive.contentWindow || event.data?.dsb !== 'snapshot') return
      dispatchEvent(new MessageEvent('message', {
        source: canvas.contentWindow, data: { ...event.data, html: '<p>错误页面</p>' },
      }))
    }, true)
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node.matches?.('iframe[srcdoc]')) window.snapshots.push(node.srcdoc)
      }
    }).observe(document.body, { childList: true })
  })
  for (const [type, magic] of [['PNG', '89504e470d0a1a0a'], ['PDF', '255044462d']]) {
    await page.getByTitle('下载', { exact: true }).last().press('Enter')
    const bytes = await download(page, type)
    assert.equal(bytes.subarray(0, magic.length / 2).toString('hex'), magic)
    assert.match(await page.evaluate(() => window.snapshots.shift()), /已点击/)
  }
})

test('同步连点只启动一次导出，失败释放锁后可重试', async t => {
  const { page, enter } = await setup(t, { ready: [true] })
  await enter()
  await page.getByTitle('切换到深色').waitFor()
  await page.evaluate(() => { window.failedSnapshots = [] })
  await page.getByTitle('导出当前页').click()
  await page.getByRole('button', { name: 'PNG', exact: true }).evaluate(button => {
    button.click()
    button.click()
  })
  await page.getByText(/^导出失败/).waitFor()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.equal(await page.evaluate(() => window.failedSnapshots.length), 1)
  await page.evaluate(() => { window.failedSnapshots = null })
  await page.getByTitle('导出当前页').click()
  const png = await download(page, 'PNG')
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
})
