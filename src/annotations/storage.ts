import { useEffect, useState } from 'react'
import { isRecord, type Mark, type Point } from '../shared/model.ts'

export const BLANK = '(blank)'
const storeKey = (path: string | null) => 'dsb:annotations:' + (path ?? BLANK)
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const point = (value: unknown): value is Point => isRecord(value) && finite(value.x) && finite(value.y)

function normalize(value: unknown, index: number): Mark | undefined {
  if (!isRecord(value)) return
  const id = typeof value.id === 'string' && value.id ? value.id : 'legacy-' + index
  const note = typeof value.note === 'string' ? value.note : typeof value.text === 'string' ? value.text : ''
  const frameId = typeof value.frameId === 'string' ? value.frameId : null
  const base = { ...value, id, note, frameId, stale: value.stale === true, covers: undefined }
  if (value.type === 'pen') {
    const points: unknown = value.points
    if (Array.isArray(points) && points.length && points.every(point)) return { ...base, type: 'pen', points }
    return
  }
  if (value.type === 'text' && note) {
    return { ...base, type: 'text', x: finite(value.x) ? value.x : 0, y: finite(value.y) ? value.y : 0 }
  }
  if (value.type === 'rect' && finite(value.x) && finite(value.y) && finite(value.w) && finite(value.h)) {
    return { ...base, type: 'rect', x: value.x, y: value.y, w: value.w, h: value.h }
  }
}

// 未知顶层格式禁止写入。混合数组中的未知条目原样保留，首次挂载不触发迁移。
export function openAnnotations(path: string | null) {
  const key = storeKey(path)
  const initial: Mark[] = []
  const unknown: unknown[] = []
  const ids = new Set<string>()
  let original: string | null
  try {
    original = localStorage.getItem(key)
    const raw: unknown = original === null ? [] : JSON.parse(original)
    if (!Array.isArray(raw)) return { initial }
    raw.forEach((entry, index) => {
      const mark = normalize(entry, index)
      if (!mark || ids.has(mark.id)) unknown.push(entry)
      else {
        ids.add(mark.id)
        initial.push(mark)
      }
    })
  } catch { return { initial } }

  return {
    initial,
    save(list: Mark[]) {
      if (list === initial) return
      try {
        const latest = localStorage.getItem(key)
        let extras = unknown
        if (latest !== original) {
          const parsed: unknown = latest === null ? [] : JSON.parse(latest)
          if (!Array.isArray(parsed)) return
          const localIds = new Set(list.map(m => m.id))
          const prevIds = new Set(ids)
          const mergedExtras: unknown[] = []
          const seenExtra = new Set<string>()
          parsed.forEach((entry, index) => {
            const mark = normalize(entry, index)
            if (!mark) { mergedExtras.push(entry); return }
            if (localIds.has(mark.id)) return
            if (!prevIds.has(mark.id) && !seenExtra.has(mark.id)) {
              seenExtra.add(mark.id)
              mergedExtras.push(entry)
            }
          })
          extras = mergedExtras
        }
        const next = JSON.stringify([...list, ...extras])
        localStorage.setItem(key, next)
        original = next
        unknown.splice(0, unknown.length, ...extras)
        ids.clear()
        for (const m of list) ids.add(m.id)
      } catch { /* 读取失败或存储不可用时保留原值 */ }
    },
  }
}

// BoardInner 以 sessionId 和画板路径为 key，切换时重新读取。
export function useAnnotations(path: string | null) {
  const [store] = useState(() => openAnnotations(path))
  const [annotations, setAnnotations] = useState(store.initial)
  useEffect(() => store.save?.(annotations), [store, annotations])
  return [annotations, setAnnotations] as const
}
