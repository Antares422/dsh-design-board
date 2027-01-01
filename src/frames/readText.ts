import type { Files } from '../contracts.ts'

// DSH 0.4.1-alpha.1 起 readBytes 也可能返回 Blob。
export async function decodeText(data: Blob | Uint8Array, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const text = data instanceof Blob ? await data.text() : new TextDecoder().decode(data)
  signal?.throwIfAborted()
  return text
}

export async function readText(readBytes: Files['readBytes'], path: string, signal?: AbortSignal) {
  const result = await readBytes(path, signal)
  if (!result.ok) throw new Error(result.error.message || String(result.error.code))
  return decodeText(result.value.data, signal)
}
