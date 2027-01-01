import type { Directory } from '../frames/scan.ts'
import { BLANK } from '../annotations/storage.ts'
import { memo, useEffect, useRef, useState } from 'react'
import { Icon } from '../ui/icons.tsx'
import { scanDesignDirs } from '../frames/scan.ts'
import { FG2, FLOAT, REPO_URL, DISPLAY } from '../ui/theme.ts'
import type { Files } from '../contracts.ts'

type DirectoryState = {status: 'ready' | 'loading' | 'error'; items: Directory[]}
type DirectoryActions = {open(path: string): void; onSelect?(path: string): void; onCreateNew?(): void}

const HtmlPreview = memo(function HtmlPreview({ html, width = 1280, title }: {html?: string; width?: number; title: string}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = useState(260)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const update = () => { if (el.clientWidth > 0) setBoxWidth(el.clientWidth) }
    update()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const designWidth = width > 0 ? Math.max(320, width) : 1280
  const designHeight = Math.ceil(designWidth * 0.625) + 2
  const scale = boxWidth / designWidth
  return (
    <div ref={boxRef} className="dsb-dir-preview" aria-hidden="true">
      {html ? (
        <iframe
          title={title}
          srcDoc={html}
          sandbox="allow-scripts"
          scrolling="no"
          tabIndex={-1}
          style={{
            width: designWidth,
            height: designHeight,
            border: 'none',
            display: 'block',
            transformOrigin: '0 0',
            transform: `scale(${scale})`,
            pointerEvents: 'none',
          }}
        />
      ) : (
        <span className="dsb-dir-preview-empty">暂无页面预览</span>
      )}
    </div>
  )
})

export function DirectoryPickerView({ state, open, onCreateNew }: DirectoryActions & {state: DirectoryState}) {
  const createNew = onCreateNew || (open ? () => open(BLANK) : undefined)
  return (
    <div className="dsb-root dsb-dir-page" style={{ position: 'relative', height: '100%', overflowY: 'auto', padding: 24, boxSizing: 'border-box' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h1 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 26, fontWeight: 600, lineHeight: '32px', letterSpacing: '-0.022em' }}>设计目录</h1>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="在 GitHub 上给个 Star"
            className="dsb-topbar-pill"
            style={{ flex: 'none', textDecoration: 'none' }}
          >
            <Icon name="star" size={14} />
            <span>Star</span>
          </a>
        </div>
        {state.status === 'loading' && (
          <div role="status" style={{ ...FLOAT, marginTop: 18, borderRadius: 16, boxShadow: 'none', padding: '28px 20px', color: FG2, fontSize: 13, lineHeight: '20px' }}>正在读取…</div>
        )}
        {state.status === 'error' && (
          <div role="alert" style={{ ...FLOAT, marginTop: 18, borderRadius: 16, boxShadow: 'none', padding: '28px 20px', color: FG2, fontSize: 13, lineHeight: '20px' }}>读取设计目录失败</div>
        )}
        {state.status === 'ready' && (
          <div className="dsb-dir-grid">
            {createNew && (
              <button type="button" className="dsb-dir-card" title="新建" onMouseDown={(e) => e.preventDefault()} onClick={createNew}>
                <div className="dsb-dir-preview" aria-hidden="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="dsb-dir-new-badge">
                    <Icon name="plus" size={20} />
                  </span>
                </div>
                <span className="dsb-dir-meta">
                  <strong style={{ display: 'block', fontFamily: DISPLAY, fontSize: 15, fontWeight: 600, lineHeight: '20px', letterSpacing: '-0.015em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>新建</strong>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, lineHeight: '18px' }}>
                    <span style={{ color: FG2, fontSize: 12, whiteSpace: 'nowrap' }}>空白画布</span>
                    <span className="dsb-dir-enter">
                      <span>进入</span>
                      <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }} aria-hidden="true"><Icon name="chevron" size={14} /></span>
                    </span>
                  </span>
                </span>
              </button>
            )}
            {state.items.map(item => {
              const label = item.title || item.name
              return (
              <button key={item.path} type="button" className="dsb-dir-card" title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => open(`${item.path}/board.json`)}>
                <HtmlPreview html={item.preview?.html} width={item.preview?.width} title={label} />
                <span className="dsb-dir-meta">
                  <strong style={{ display: 'block', fontFamily: DISPLAY, fontSize: 15, fontWeight: 600, lineHeight: '20px', letterSpacing: '-0.015em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</strong>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, lineHeight: '18px' }}>
                    <span style={{ color: FG2, fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{item.files} 个文件</span>
                    <span className="dsb-dir-enter">
                      <span>进入</span>
                      <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }} aria-hidden="true"><Icon name="chevron" size={14} /></span>
                    </span>
                  </span>
                </span>
              </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function DirectoryPicker({ list, readBytes, open, onSelect, onCreateNew }: DirectoryActions & Pick<Files, "list" | "readBytes">) {
  const [state, setState] = useState<DirectoryState>({ status: 'loading', items: [] })
  useEffect(() => {
    let alive = true
    const load = () => scanDesignDirs(path => list(path), readBytes ? path => readBytes(path) : undefined)
      .then(items => alive && setState({ status: 'ready', items }), () => alive && setState({ status: 'error', items: [] }))
    load()
    const timer = setInterval(load, 2500)
    return () => { alive = false; clearInterval(timer) }
  }, [list, readBytes])
  const targetOpen = onSelect || open
  return (
    <DirectoryPickerView
      state={state}
      open={targetOpen}
      onCreateNew={onCreateNew || (targetOpen ? () => targetOpen(BLANK) : undefined)}
    />
  )
}
