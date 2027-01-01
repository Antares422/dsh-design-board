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

test('只读预览和选用预设不向 Agent 发送目录绑定', async t => {
  const { page, enter } = await setup(t, { directory: true })
  const posts = []
  page.on('request', req => {
    if (req.url().endsWith('/context')) posts.push(req.postDataJSON().text)
  })
  await enter()
  await page.getByTitle('选择设计体系').click()
  await page.locator('.dsb-picker-row[data-id="ysl"]').click()
  await Promise.all([
    page.waitForRequest(req => req.url().endsWith('/context') && req.postDataJSON().text.includes('<design-preset')),
    page.getByRole('button', { name: '选用', exact: true }).click(),
  ])
  await page.getByLabel('返回设计目录').click()
  await page.getByRole('heading', { name: '设计目录' }).waitFor()
  assert.doesNotMatch(posts.join('\n'), /<design-board/)
})

test('上下文按会话串行，失败可重推，清空目录与反馈只需一次提交', async t => {
  const { page } = await setup(t, { directory: true })
  const result = await page.evaluate(async () => {
    const requests = []
    const original = window.fetch
    window.fetch = (url, opts) => {
      if (!url.endsWith('/context')) return original(url, opts)
      return new Promise(resolve => requests.push({ ...JSON.parse(opts.body), resolve }))
    }
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    const a = face('a'), b = face('b')
    a.syncBoard('board')
    a.syncFeedback('feedback')
    b.syncPreset('preset')
    await tick()
    const initial = requests.map(r => r.sessionId)
    requests.forEach(r => r.resolve({ ok: true }))
    await tick()
    requests.at(-1).resolve({ ok: false })
    await tick()
    a.syncFeedback('feedback')
    await tick()
    requests.at(-1).resolve({ ok: true })
    await tick()
    a.syncFeedback('feedback')
    a.syncBoard('')
    await tick()
    requests.at(-1).resolve({ ok: true })
    await tick()
    return { initial, texts: requests.filter(r => r.sessionId === 'a').map(r => r.text) }
  })
  assert.deepEqual(result.initial, ['a', 'b'])
  assert.deepEqual(result.texts, ['board', 'board\nfeedback', 'board\nfeedback', ''])
})
