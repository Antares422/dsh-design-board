// DSH 0.4.1-alpha.1 起 readBytes 也可能返回 Blob。
export async function decodeText(data, signal) {
  signal?.throwIfAborted()
  const text = data instanceof Blob ? await data.text() : new TextDecoder().decode(data)
  signal?.throwIfAborted()
  return text
}
