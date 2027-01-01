import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { gzipSync } from 'node:zlib'

const read = name => readFileSync(new URL('../' + name, import.meta.url))
const bytes = read('client.js')
const client = bytes.toString()

test('bundle sizes stay within 3% of main 3c38265 (Node 26)', () => {
  for (const [name, size, baseline] of [
    ['client.js', bytes.length, 2200958],
    ['gzip 1', gzipSync(bytes, { level: 1 }).length, 515706],
    ['gzip 9', gzipSync(bytes, { level: 9 }).length, 403971],
    ['index.js', read('index.js').length, 63842],
  ]) assert.ok(size <= baseline * 1.03, `${name}: ${size} exceeded 103% of ${baseline}`)
})

test('client requires host React, ReactDOM and JSX runtime', () => {
  for (const id of ['react', 'react-dom', 'react/jsx-runtime']) {
    assert.ok(client.includes(`require("${id}")`), id)
  }
  assert.ok(!client.includes('Minified React error #'))
})

test('minified frame scripts run outside the client closure', () => {
  const scripts = [...client.matchAll(/"<script>\("\+(function\(\)\{.*?\})\.toString\(\)\+"\)\(\)<\\\/script>"/gs)]
  assert.equal(scripts.length, 2)
  const events = [], messages = []
  for (const [, fn] of scripts) {
    runInNewContext(`(${fn})()`, {
      window: {}, document: { documentElement: { getAttribute: () => 'light' }, styleSheets: [] },
      addEventListener: name => events.push(name),
      parent: { postMessage: msg => messages.push(msg.dsb) },
    })
  }
  assert.deepEqual(messages, ['ready', 'themeinfo'])
  for (const name of ['message', 'error', 'unhandledrejection']) assert.ok(events.includes(name))
})

test('DSH engine, public exports and persisted identifiers are stable', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.engines.dsh, '>=0.2.0-0 <0.4.0-0 || >=0.4.0-alpha.2 <0.5.0-0')
  assert.deepEqual(pkg.exports, {
    '.': './index.js', './client': './client.js', './package.json': './package.json',
    './locale/*.json': './locale/*.json', './icon': './icon.svg',
  })
  for (const key of ['dsb:annotations:', 'dsb:preset:board:', 'dsb:preset:session:', 'dsb:viewport:',
    'design-board:session:', '(blank)', '__none__']) assert.ok(client.includes(key), key)
})

test('npm pack excludes source, fixtures and build tools', () => {
  const [pack] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: new URL('../', import.meta.url) }))
  for (const file of pack.files) assert.doesNotMatch(file.path, /^(src|tests|sample|scripts|presets-extra)\//)
})
