import type { Files, Entry } from '../contracts.ts'
import { readText } from './readText.ts'
import { metaOfHtml, normalizeManifest } from './manifest.ts'

export interface Directory {
  path: string; name: string; files: number; updatedAt?: number; title?: string
  preview?: { html: string; width: number; file: string } | null
}

const ROOT = 'design'

const HTML_FILE = /\.html?$/i

async function decodeFile(readBytes: Files['readBytes'], filePath: string) {
  try {
    return await readText(readBytes, filePath)
  } catch { return undefined }
}

async function readBoardMeta(dirPath: string, entries: Entry[], readBytes: Files['readBytes']) {
  let title
  const hasManifest = entries.some(e => e.type === 'file' && e.name === 'board.json')
  if (hasManifest) {
    const raw = await decodeFile(readBytes, `${dirPath}/board.json`)
    if (raw) {
      try {
        const manifest = normalizeManifest(JSON.parse(raw))
        if (manifest.title && manifest.title !== '设计画布') title = manifest.title
        for (const frame of manifest.frames) {
          if (frame.file.startsWith('/')) continue
          if (frame.file.split('/').includes('..')) continue
          const html = await decodeFile(readBytes, `${dirPath}/${frame.file}`)
          if (html !== undefined) {
            return { title, preview: { html, width: frame.width ?? metaOfHtml(html).width ?? 1280, file: frame.file } }
          }
        }
      } catch { /* 清单不可用时回退按目录内 html 顺序读取 */ }
    }
  }
  const htmlFiles = entries
    .filter(e => e.type === 'file' && HTML_FILE.test(e.name))
    .map(e => e.name)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  for (const name of htmlFiles) {
    const html = await decodeFile(readBytes, `${dirPath}/${name}`)
    if (html !== undefined) {
      return { title, preview: { html, width: metaOfHtml(html).width ?? 1280, file: name } }
    }
  }
  return { title, preview: null }
}

/**
 * 扫描 design/<任务名>/：有 board.json 或有 html 的目录都算一块看板（后者没有清单，路径照记为 board.json）。list 是 workspaceFiles.list 绑定了会话后的函数，返回 { ok, value: { entries } }。
 * 目录不存在、某个子目录读失败都视为没有，不抛错。
 */
export async function scanBoards(list: Files['list']) {
  const top = await list(ROOT)
  if (!top.ok) return []
  const dirs = top.value.entries.filter(e => e.type === 'directory').map(e => e.name)
  const found = await Promise.all(dirs.map(async (name) => {
    const sub = await list(`${ROOT}/${name}`)
    return sub.ok && sub.value.entries.some(e => e.type === 'file' && (e.name === 'board.json' || HTML_FILE.test(e.name))) ? `${ROOT}/${name}/board.json` : undefined
  }))
  return found.filter(item => item !== undefined).sort()
}

/** 返回设计目录，入口页用它让用户先选目录再进入画布；传入 readBytes 时附带首个 HTML 预览。 */
export async function scanDesignDirs(list: Files['list'], readBytes?: Files['readBytes']) {
  const top = await list(ROOT)
  if (!top.ok) return []
  const rows = await Promise.all(top.value.entries
    .filter(e => e.type === 'directory')
    .map(async (entry): Promise<Directory | undefined> => {
      const path = `${ROOT}/${entry.name}`
      const sub = await list(path)
      if (!sub.ok || !sub.value.entries.some(e => e.type === 'file' && (e.name === 'board.json' || HTML_FILE.test(e.name)))) return undefined
      const manifest = sub.value.entries.find(e => e.type === 'file' && e.name === 'board.json')
      const base = { path, name: entry.name, files: sub.value.entries.filter(e => e.type === 'file').length, updatedAt: manifest?.modifiedAt ?? manifest?.updatedAt }
      if (!readBytes) return base
      const meta = await readBoardMeta(path, sub.value.entries, readBytes)
      return meta.title ? { ...base, title: meta.title, preview: meta.preview } : { ...base, preview: meta.preview }
    }))
  return rows.filter(item => item !== undefined).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

/** 基线之后新出现的第一个看板路径。 */
export const newBoard = (baseline: string[], current: string[]) => current.find(p => !baseline.includes(p))

/** 自动打开的一步：没有基线就只建基线；之后新出现的看板打开一次，并和当前扫到的一起记入基线。 */
export function autoOpenStep(baseline: string[] | undefined, current: string[]) {
  if (baseline === undefined) return { baseline: current, open: undefined }
  return { baseline: [...new Set([...baseline, ...current])], open: newBoard(baseline, current) }
}
