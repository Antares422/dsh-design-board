import data from '../presetPages.json'
import { renderPage } from './presetPage.ts'

export const ARTIFACTS: [string, string][] = [
  ['landing', '落地页'], ['deck', '演示文稿'], ['email', '邮件'], ['form', '表单'], ['newsletter', '简报'], ['poster', '海报'],
]

/** 渲染某套预设自带的整页（kit / kitDark / 各素材）；没有这一页返回 undefined。 */
export function pageHtml(preset: {id: string; name: string; categoryEn: string; description: string}, key: string) {
  const pages: Record<string, Record<string, (number | null)[]>> = data.pages
  const entry = pages[preset.id]?.[key]
  if (!entry) return undefined
  const [template, root, od] = entry
  if (template == null) return
  const html = data.templates[template]
  if (html === undefined) return
  const part = (i?: number | null) => (i == null ? undefined : data.blobs[i])
  return renderPage(html, { root: part(root), od: part(od) }, { name: preset.name, category: preset.categoryEn, description: preset.description })
}
