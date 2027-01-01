import type { LoadedFrame } from './shared/model.ts'
import type { Ask } from './canvas/context.ts'
import { PDFDocument } from 'pdf-lib'
import { toJpeg, toPng } from 'html-to-image'

type Frames = Map<string, HTMLIFrameElement>

/** 菜单和执行共用同一份列表。校验未通过的占位帧仍保留在画布里，但没有 url。 */
export function pageExportPlan(frames: LoadedFrame[]) {
  const ready = frames.filter(frame => frame.url)
  const skipped = frames.length - ready.length
  let message = `当前页 · ${ready.length} 个方案`
  if (!frames.length) message = '当前页没有方案，请先添加方案。'
  else if (!ready.length) message = '暂无可导出的方案。请等待生成或优化完成，若一直未就绪请检查页面文件。'
  else if (skipped) message = `当前页 · 可导出 ${ready.length} 个，将跳过 ${skipped} 个未就绪方案`
  return { ready, message }
}

/** 文件名：去掉文件系统不认的字符，空标题用 design；suffix 如 2x。 */
export function exportName(title: string, suffix: string, ext: string) {
  const base = String(title ?? '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'design'
  return `${base}${suffix ? ` ${suffix}` : ''}.${ext}`
}

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

export function buildHtmlGallery(frames: LoadedFrame[], title = 'Design Board', metadata: Record<string, string | undefined> = {}) {
  const items = frames.map(frame => {
    const height = Number.isFinite(frame.height) && frame.height && frame.height > 0 ? frame.height : 800
    const html = escapeHtml(frame.html || '')
    return `<section><h2>${escapeHtml(frame.title)}</h2><iframe title="${escapeHtml(frame.title)}" srcdoc="${html}" style="width:100%;height:${height}px" sandbox="allow-scripts"></iframe></section>`
  }).join('\n')
  const source = new Date().toISOString()
  const meta = { ...metadata, exportedAt: source }
  const metaTags = Object.entries(meta).filter(([, value]) => value !== undefined && value !== null && value !== '').map(([key, value]) => `<meta name="design-board-${escapeHtml(key)}" content="${escapeHtml(value)}">`).join('')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="Design Board">${metaTags}<title>${escapeHtml(title)}</title><style>body{margin:0;padding:24px;background:#f5f5f7;color:#1d1d1f;font:16px system-ui,sans-serif}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,640px),1fr));gap:24px}section{min-width:0}h2{font-size:18px}iframe{display:block;border:0;background:#fff}</style></head><body><main>${items}</main></body></html>`
}

export function downloadText(text: string, filename: string, type = 'text/html') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  downloadUrl(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** data:image/...;base64,xxx → 字节。 */
export function dataUrlBytes(dataUrl: string) {
  const text = String(dataUrl)
  const at = text.indexOf(',')
  const binary = at >= 0 ? atob(text.slice(at + 1)) : ''
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export const MAX_EXPORT_SIDE = 8000
export const MAX_EXPORT_PIXELS = 16_000_000

/** 导出倍率：默认 2×，但不超过总像素预算；非法或超大画板直接报错，避免把宿主内存打爆。 */
export function exportScale(width: number, height: number, maxRatio = 2) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('画板尺寸不合法')
  if (width > MAX_EXPORT_SIDE || height > MAX_EXPORT_SIDE) throw new Error(`画板单边太大（最多 ${MAX_EXPORT_SIDE}px）`)
  if (width * height > MAX_EXPORT_PIXELS) throw new Error('画板面积太大，无法导出')
  return Math.min(maxRatio, Math.sqrt(MAX_EXPORT_PIXELS / (width * height)))
}

/** 每张 JPEG 一页，页面尺寸用 CSS 像素（1px = 1pt）。 */
export async function buildPdf(pages: {jpeg: Uint8Array; width: number; height: number}[]) {
  const pdf = await PDFDocument.create()
  for (const { jpeg, width, height } of pages) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width > 14400 || height > 14400) {
      throw new Error('PDF 页面尺寸超出范围')
    }
    const image = await pdf.embedJpg(jpeg)
    const page = pdf.addPage([width, height])
    page.drawImage(image, { x: 0, y: 0, width, height })
  }
  return pdf.save()
}

const LOAD_TIMEOUT = 8000
const IMAGE_TIMEOUT = 3000

const backgroundOf = (doc: Document) => {
  const style = doc.defaultView?.getComputedStyle
  for (const el of [doc.body, doc.documentElement]) {
    if (!el) continue
    const bg = style?.(el)?.backgroundColor
    if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) return bg
  }
  return '#fff'
}

/** 等页面里的图片加载完（跨域失败也算完成，不让导出一直等）。 */
function waitImages(doc: Document) {
  const wait = Promise.all([...doc.images].map(img => (img.complete ? Promise.resolve() : new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true })
    img.addEventListener('error', resolve, { once: true })
  }))))
  return Promise.race([wait, new Promise(resolve => setTimeout(resolve, IMAGE_TIMEOUT))])
}

/** 把一段 HTML 放进不跑脚本的同源 iframe，栅格化成 PNG/JPEG data URL。 */
export async function renderHtml(html: string, width: number, height: number, { type = 'jpeg', pixelRatio = 2 } = {}) {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${width}px;height:${height}px;border:0;visibility:hidden`
  frame.srcdoc = html
  document.body.appendChild(frame)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('页面加载超时')), LOAD_TIMEOUT)
      frame.addEventListener('load', () => { clearTimeout(timer); resolve() }, { once: true })
    })
    const doc = frame.contentDocument
    if (!doc) throw new Error('导出页面不可读')
    await Promise.race([doc.fonts?.ready ?? Promise.resolve(), new Promise(resolve => setTimeout(resolve, IMAGE_TIMEOUT))])
    await waitImages(doc)
    const options = { width, height, pixelRatio, cacheBust: true, backgroundColor: backgroundOf(doc) }
    return type === 'png' ? await toPng(doc.documentElement, options) : await toJpeg(doc.documentElement, { ...options, quality: 0.95 })
  } finally {
    frame.remove()
  }
}

/** 单独查看与画布的 iframe 即使地址相同，交互后的 DOM 也可能不同。 */
export async function snapshotHtml(ask: Ask, frame: LoadedFrame, iframes: Frames, isolated?: HTMLIFrameElement | null) {
  const iframe = isolated === undefined ? iframes.get(frame.id) : isolated
  if (!frame.url || iframe?.src !== frame.url || !iframe.contentWindow) {
    throw new Error('方案已更新或未就绪，请加载完成后重新导出')
  }
  const reply = await ask(frame.id, { dsb: 'snapshot' }, LOAD_TIMEOUT, iframe.contentWindow)
  if (!reply?.html) throw new Error('没拿到页面内容，等页面加载完再试')
  return reply.html
}

export async function frameImage(ask: Ask, frame: LoadedFrame, width: number, height: number, { type = 'png', pixelRatio = 2, iframes, isolated }: {type?: string; pixelRatio?: number; iframes: Frames; isolated?: HTMLIFrameElement | null}) {
  const ratio = exportScale(width, height, pixelRatio)
  const html = await snapshotHtml(ask, frame, iframes, isolated)
  return renderHtml(html, width, height, { type, pixelRatio: ratio })
}

export function downloadBytes(bytes: Uint8Array, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }))
  downloadUrl(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  downloadUrl(dataUrl, filename)
}

function downloadUrl(url: string, filename: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}
