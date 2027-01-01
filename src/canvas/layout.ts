import type { Page, Frame, LoadedFrame, Manifest } from '../shared/model.ts'

export const DEFAULT_SIZE = { width: 480, height: 360 }

export const TITLE_HEIGHT = 44
const DEFAULT_GAP = 120
const MAX_AUTO_COLUMNS = 3

/** 按行排布各帧：返回带 x/y/width/height 的新数组；行高 = 该行最高帧 + 标题高度。 */
export function layoutFrames(frames: Pick<Frame, 'id' | 'width' | 'height'>[], options: {gap?: number; titleHeight?: number; columns?: number} = {}) {
  const gap = options.gap ?? DEFAULT_GAP
  const titleHeight = options.titleHeight ?? TITLE_HEIGHT
  const columns = Number.isInteger(options.columns) && options.columns && options.columns > 0
    ? options.columns
    : Math.min(frames.length, MAX_AUTO_COLUMNS) || 1

  const sized = frames.map(f => ({
    ...f,
    width: f.width && f.width > 0 ? f.width : DEFAULT_SIZE.width,
    height: f.height && f.height > 0 ? f.height : DEFAULT_SIZE.height,
  }))

  const out = []
  let top = 0
  for (let start = 0; start < sized.length; start += columns) {
    const row = sized.slice(start, start + columns)
    let left = 0
    for (const f of row) {
      out.push({ ...f, x: left, y: top })
      left += f.width + gap
    }
    top += Math.max(...row.map(f => f.height)) + titleHeight + gap
  }
  return out
}

const firstPage = (pages: Page[]) => (pages?.length ? pages[0]!.id : null)

/** 当前页：请求的页不存在时回落到第一页；没有 pages 时返回 null（单页模式）。 */
export function currentPageId(pageId: string | null, pages: Page[]) {
  if (!pages?.length) return null
  return pages.some(p => p.id === pageId) ? pageId : firstPage(pages)
}

/** 某一页的帧；没有 pages 时返回全部。未标 page 的帧归第一页。 */
export function framesOnPage(frames: LoadedFrame[], pageId: string | null, pages: Page[]) {
  if (!pages?.length) return frames
  const id = currentPageId(pageId, pages)
  return frames.filter(f => (f.page ?? firstPage(pages)) === id)
}

/** 某一页的便签；没有 pages 时返回全部。未标 page 的便签归第一页。 */
export function notesOnPage(notes: Manifest['notes'], pageId: string | null, pages: Page[]) {
  if (!pages?.length) return notes
  const id = currentPageId(pageId, pages)
  return notes.filter(n => (n.page ?? firstPage(pages)) === id)
}
