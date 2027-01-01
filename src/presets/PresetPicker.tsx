import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../ui/icons.tsx'
import presets from '../presets.json'
import { BRAND, FG2, ICON_BUTTON, DISPLAY, REPO_URL, ROUND } from '../ui/theme.ts'
import { Preview, Thumb } from './PresetPreview.tsx'
import { BLANK } from '../annotations/storage.ts'

const ALL = '全部'
const byId = new Map(presets.map(p => [p.id, p]))
export const presetById = (id?: string | null) => id ? byId.get(id) : undefined

const categories = (() => {
  const counts = new Map<string, number>()
  for (const p of presets) counts.set(p.category, (counts.get(p.category) || 0) + 1)
  return [ALL, ...[...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name)]
})()

const CLOSE_BTN: React.CSSProperties = { ...ICON_BUTTON, position: 'absolute', top: 12, right: 14, zIndex: 10, width: 28, height: 28, padding: 0, color: FG2 }
// 设计体系双重持久化：以画板路径（boardPath）为主，会话（sessionId）兜底（空白画板被接管后自动迁移至 boardPath）
export const NONE = '__none__'
export const boardPresetKey = (boardPath: string | null) => 'dsb:preset:board:' + (boardPath ?? BLANK)
export const sessionPresetKey = (sessionId: string) => 'dsb:preset:session:' + (sessionId || 'default')

export const loadPreset = (sessionId: string, boardPath: string | null, manifestPresetId?: string | null) => {
  if (boardPath) {
    try {
      const stored = localStorage.getItem(boardPresetKey(boardPath))
      if (stored === NONE) return null
      if (stored && presetById(stored)) return stored
    } catch { /* 忽略存储不可用 */ }
  }
  if (manifestPresetId && presetById(manifestPresetId)) return manifestPresetId
  if (sessionId) {
    try {
      const stored = localStorage.getItem(sessionPresetKey(sessionId))
      if (stored === NONE) return null
      if (stored && presetById(stored)) return stored
    } catch { /* 忽略存储不可用 */ }
  }
  return null
}

export const savePreset = (sessionId: string, boardPath: string | null, id: string | null) => {
  const val = id || NONE
  try {
    if (boardPath) localStorage.setItem(boardPresetKey(boardPath), val)
    else localStorage.setItem(boardPresetKey(BLANK), val)
    if (sessionId) localStorage.setItem(sessionPresetKey(sessionId), val)
  } catch { /* 存储不可用就不持久化 */ }
}
/** 设计体系选择器：左侧搜索/分类/列表，右侧预览；选用后由调用方推给 Agent。 */
export function PresetPicker({ value, onChange, onClose }: {value: string | null; onChange(id: string | null): void; onClose(): void}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(ALL)
  const [focusId, setFocusId] = useState(value || null)
  const listRef = useRef<HTMLDivElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const scrolledRef = useRef(false)
  useEffect(() => {
    if (scrolledRef.current || !value) return
    const list = listRef.current
    const el = list?.querySelector<HTMLElement>(`[data-id="${value}"]`)
    if (el && list) {
      list.scrollTop += el.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - el.offsetHeight) / 2
      scrolledRef.current = true
    }
  }, [value])
  useEffect(() => {
    if (previewRef.current) previewRef.current.scrollTop = 0
  }, [focusId])

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return presets.filter(p => (category === ALL || p.category === category) && (!q || `${p.id} ${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q)))
  }, [query, category])
  const focus = focusId ? byId.get(focusId) ?? null : null
  const apply = (id: string | null) => { onChange(id); onClose() }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 19 }} onClick={onClose} />
      <div
        className="dsb-picker"
        onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
        style={{
          position: 'absolute', zIndex: 20, top: 8, bottom: 12, right: 12, left: 12,
          display: 'flex', overflow: 'hidden',
          borderRadius: 20,
          background: 'light-dark(#ffffff, #222225)',
          color: 'light-dark(#1d1d1f, #f5f5f7)',
          border: '0.5px solid light-dark(rgba(0, 0, 0, 0.10), rgba(255, 255, 255, 0.14))',
          boxShadow: '0 20px 60px light-dark(rgba(0, 0, 0, 0.16), rgba(0, 0, 0, 0.52)), 0 2px 8px light-dark(rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.3))',
        }}
      >
        <div className="dsb-picker-body">
        <div className="dsb-picker-list" style={{
          display: 'flex', flexDirection: 'column', minHeight: 0,
          background: 'light-dark(#f5f5f7, #1a1a1d)',
          borderRight: '0.5px solid light-dark(rgba(0, 0, 0, 0.08), rgba(255, 255, 255, 0.1))',
        }}>
          <div style={{ padding: '12px 10px 8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', borderRadius: 10, background: 'light-dark(rgba(0,0,0,.048), rgba(255,255,255,.08))', border: '0.5px solid light-dark(rgba(0,0,0,.06), rgba(255,255,255,.10))' }}>
              <span style={{ display: 'inline-flex', color: FG2, flex: 'none' }}><Icon name="search" size={14} /></span>
              <input
                autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索设计体系"
                style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 13 }}
              />
              {query && (
                <button
                  type="button" title="清除搜索" onMouseDown={(e) => e.preventDefault()} onClick={() => setQuery('')}
                  style={{ ...ICON_BUTTON, minWidth: 18, width: 18, height: 18, padding: 0, color: FG2, flex: 'none' }}
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
          </div>
          <div ref={listRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 8px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <button
              type="button"
              className="dsb-picker-row"
              data-active={!focusId && !value ? 'true' : 'false'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(null)}
            >
              <span className="dsb-picker-thumb" style={{
                flex: 'none', borderRadius: 6,
                background: 'light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.07))',
                border: '0.5px solid light-dark(rgba(0,0,0,0.08), rgba(255,255,255,0.12))',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: FG2,
              }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
                  <circle cx="8" cy="8" r="5.5" />
                  <path d="M4.3 11.7 11.7 4.3" />
                </svg>
              </span>
              <span style={{ flex: 1, minWidth: 0, fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <span className="dsb-none-full">不指定设计系统</span>
                <span className="dsb-none-short">不指定</span>
              </span>
              {!value && <span style={{ color: BRAND, display: 'inline-flex', flex: 'none' }}><Icon name="check" size={15} /></span>}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, fontSize: 11, fontWeight: 500, color: FG2, padding: '10px 6px 4px', letterSpacing: '0.01em' }}>
              <span style={{ whiteSpace: 'nowrap' }}>内置预设 {list.length}</span>
              <span style={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', color: category === ALL ? FG2 : 'light-dark(#1d1d1f, #f5f5f7)' }}>
                <select
                  value={category} onChange={(e) => setCategory(e.target.value)}
                  style={{ appearance: 'none', fieldSizing: 'content', border: 'none', outline: 'none', background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 11, fontWeight: 500, padding: '0 13px 0 0', cursor: 'pointer', maxWidth: 68 }}
                >
                  {categories.map(c => <option key={c} value={c}>{c === ALL ? '全部' : c}</option>)}
                </select>
                <span style={{ position: 'absolute', right: 0, pointerEvents: 'none', display: 'flex' }}><Icon name="chevron" size={12} /></span>
              </span>
            </div>
            {list.map(p => (
              <button
                key={p.id} data-id={p.id} type="button"
                className="dsb-picker-row" data-active={p.id === focusId ? 'true' : 'false'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setFocusId(p.id)} onDoubleClick={() => apply(p.id)}
              >
                <Thumb preset={p} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  <span style={{ display: 'block', fontSize: 11, color: FG2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.category}</span>
                </span>
                {p.id === value && <span style={{ color: BRAND, display: 'inline-flex', flex: 'none' }}><Icon name="check" size={15} /></span>}
              </button>
            ))}
            {!list.length && <div style={{ padding: 16, fontSize: 13, color: FG2 }}>没有匹配的设计体系</div>}
          </div>
        </div>

        <div className="dsb-picker-detail" style={{ position: 'relative', minWidth: 0, display: 'flex', flexDirection: 'column', background: 'light-dark(#ffffff, #222225)' }}>
          <button type="button" className="dsb-close-btn" title="关闭" onMouseDown={(e) => e.preventDefault()} onClick={onClose} style={CLOSE_BTN}>
            <Icon name="close" size={16} />
          </button>
          {focus ? (
            <>
              <div className="dsb-picker-head">
                <div style={{ minWidth: 0 }}>
                  <div className="dsb-picker-title" style={{ fontFamily: DISPLAY, fontWeight: 600, letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{focus.name}</div>
                  <div style={{ fontSize: 12, color: FG2, marginTop: 2 }}>{focus.category}</div>
                </div>
              </div>
              <div ref={previewRef} className="dsb-picker-scroll">
                <Preview key={focus.id} preset={focus} showHeader={false} />
              </div>
              <div className="dsb-picker-foot">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dsb-star-link"
                >
                  <Icon name="star" size={13} />
                  <span className="dsb-star-full">觉得好用？GitHub 给个 Star</span>
                  <span className="dsb-star-short">GitHub Star</span>
                </a>
                <button
                  type="button" disabled={focus.id === value}
                  onMouseDown={(e) => e.preventDefault()}
                  style={{
                    ...ICON_BUTTON,
                    flex: 'none',
                    height: 32,
                    padding: '0 18px',
                    fontSize: 13,
                    fontWeight: 500,
                    background: focus.id === value
                      ? 'light-dark(rgba(0, 0, 0, 0.06), rgba(255, 255, 255, 0.1))'
                      : BRAND,
                    color: focus.id === value
                      ? FG2
                      : '#ffffff',
                    cursor: focus.id === value ? 'default' : 'pointer',
                  }}
                  onClick={() => apply(focus.id)}
                >{focus.id === value ? '已选用' : '选用'}</button>
              </div>
            </>
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
              <span style={{
                width: 48, height: 48, borderRadius: 980, cornerShape: ROUND,
                background: 'light-dark(rgba(0, 0, 0, 0.04), rgba(255, 255, 255, 0.07))',
                color: FG2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Icon name="palette" size={20} />
              </span>
              <div style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: 500, color: FG2, letterSpacing: '-0.01em' }}>未指定设计体系</div>
            </div>
          )}
        </div>
        </div>
      </div>
    </>
  )
}
