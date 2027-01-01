const FILE_PREFIX = 'dsh-resource://file/'

/** 资源地址 → 路径；会话地址取会话内相对路径，绝对地址补回开头斜杠。 */
export function pathOfAddress(address: unknown) {
  if (typeof address !== 'string' || !address.startsWith(FILE_PREFIX)) return undefined
  const parts = address.slice(FILE_PREFIX.length).split(/[?#]/)[0]?.split('/') ?? []
  const scope = parts.shift()
  if (scope === 'session') parts.shift()
  let path
  try { path = parts.map(decodeURIComponent).join('/') } catch { return undefined }
  return scope === 'absolute' && !/^[A-Za-z]:/.test(path) ? '/' + path : path
}

export function parseFileAddress(address: unknown) {
  if (typeof address !== 'string') return undefined
  const path = pathOfAddress(address)
  if (!path) return undefined
  try {
    return { path, hostId: new URL(address).searchParams.get('host') }
  } catch {
    return undefined
  }
}

export function dirOf(path: string) {
  const i = path.lastIndexOf('/')
  return i < 0 ? '.' : path.slice(0, i)
}

/** 会话内路径 → 资源地址（pathOfAddress 的反向）。 */
export const fileAddress = (sessionId: string, path: string, hostId?: string | null) => {
  const query = hostId ? `?host=${encodeURIComponent(hostId)}` : ''
  return `${FILE_PREFIX}session/${encodeURIComponent(sessionId)}/${path.split('/').map(encodeURIComponent).join('/')}${query}`
}

export function workspaceLocation(path: string, cwd?: string, hostId?: string | null) {
  const absolute = /^(?:\/|\\\\|[A-Za-z]:[/\\])/
  if (!absolute.test(path)) {
    if (!cwd || !absolute.test(cwd)) throw new Error('会话工作目录尚未就绪')
    path = `${cwd.replace(/[/\\]+$/, '')}/${path.replace(/^(?:\.[/\\])+/, '')}`
  }
  return hostId ? { path, hostId } : { path }
}
