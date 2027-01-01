import test from 'node:test'
import assert from 'node:assert/strict'
import { openAnnotations } from '../src/annotations/storage.ts'

function fixture(t, raw) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = { getItem: () => raw, setItem(key, value) {
    assert.equal(key, 'dsb:annotations:old')
    raw = value
  } }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  })
  return storage
}

test('非数组、损坏 JSON 或读取异常时禁止覆盖', t => {
  for (const raw of ['{}', 'null', '0', '{', '']) {
    const storage = fixture(t, raw)
    assert.equal(openAnnotations('old').save, undefined)
    assert.equal(storage.getItem(), raw)
    storage.getItem = () => { throw Error('denied') }
    assert.equal(openAnnotations('old').save, undefined)
  }
})

test('旧文字缺字段仍可显示，非法画笔和未知条目不渲染也不丢失', t => {
  const invalid = [null, 1, {}, { type: 'pen' }, { type: 'pen', points: {} }, { type: 'pen', points: [null] }]
  const raw = JSON.stringify([{ type: 'text', text: '旧文字' }, ...invalid])
  const storage = fixture(t, raw)
  const { initial, save } = openAnnotations('old')
  assert.deepEqual(initial.map(a => a.note), ['旧文字'])
  save(initial)
  assert.equal(storage.getItem(), raw)
  save([])
  assert.deepEqual(JSON.parse(storage.getItem()), invalid)
})
