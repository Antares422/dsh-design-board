import { isRecord } from './model.ts'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

interface PresetEntry { id: string; name: string; category: string; description: string }
function isPresetEntry(value: unknown): value is PresetEntry {
  return isRecord(value) && typeof value.id === 'string' && /^[\w-]+$/.test(value.id)
    && typeof value.name === 'string' && typeof value.category === 'string' && typeof value.description === 'string'
}

export const PARTS = { design: 'DESIGN.md', tokens: 'tokens.css', components: 'components.html', manifest: 'components.manifest.json' }

/** 返回 design_preset 工具的执行函数；dirUrl 指向内置 presets/ 目录（以 / 结尾）。 */
export function createPresetRunner(dirUrl: URL) {
  let index: PresetEntry[] | undefined
  const loadIndex = async () => {
    if (index) return index
    const data: unknown = JSON.parse(await readFile(new URL('index.json', dirUrl), 'utf8'))
    if (!Array.isArray(data) || !data.every(isPresetEntry)) throw new Error('预设索引格式无效')
    return (index = data)
  }

  return async function run(rawArgs: unknown) {
    if (!isRecord(rawArgs)) throw new Error('参数格式无效')
    const { action, id, part = 'design', query } = rawArgs
    const all = await loadIndex()
    if (action === 'list') {
      const q = String(query || '').trim().toLowerCase()
      const rows = all.filter(e => !q || `${e.id} ${e.name} ${e.category} ${e.description}`.toLowerCase().includes(q))
      if (!rows.length) return `没有匹配「${query}」的设计体系`
      return rows.map(e => `${e.id} | ${e.name} | ${e.category} | ${e.description.slice(0, 80)}`).join('\n')
    }
    if (action !== 'read') throw new Error('action 只能是 list 或 read')
    // id 必须出自索引，防止用 ../ 读到目录外的文件
    const entry = all.find(e => e.id === id)
    if (!entry) throw new Error(`没有设计体系「${id}」，先用 action:"list" 查看`)
    if (typeof part !== 'string' || !Object.hasOwn(PARTS, part)) throw new Error(`part 只能是 ${Object.keys(PARTS).join(' / ')}`)
    const file = PARTS[part as keyof typeof PARTS]
    try {
      return await readFile(fileURLToPath(new URL(`${entry.id}/${file}`, dirUrl)), 'utf8')
    } catch (error) {
      if (!isRecord(error) || error.code !== 'ENOENT') throw error
      throw new Error(`「${entry.name}」没有 ${file}（官方源里就缺），改读 design 或 tokens`)
    }
  }
}
