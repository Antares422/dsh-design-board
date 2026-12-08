import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('host injects connection statically and the 0.2.3 authentication service dynamically', async () => {
  const source = await readFile(new URL('../src/host.js', import.meta.url), 'utf8')
  const match = /export const inject = \[([^\]]*)\]/.exec(source)
  assert.ok(match, 'inject export missing')
  assert.match(match[1], /['"]connection['"]/)
  assert.doesNotMatch(match[1], /connection\.authentication/)
  assert.match(source, /ctx\.inject\(\[[^\]]*['"]connection['"][^\]]*['"]connection\.authentication['"]/)
})
