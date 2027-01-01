import { useEffect, useRef, useState } from 'react'
import { useViewport } from '@xyflow/react'
import { Icon } from '../ui/icons.tsx'
import { BORDER, DOCK, FG2, FLOAT, ICON_BUTTON, DISPLAY } from '../ui/theme.ts'
import type { LoadedFrame, Tool } from '../shared/model.ts'
import type { BoardInput } from '../contracts.ts'
import type { View } from './useBoardViewport.ts'
import type { Bridge } from './useFrameBridge.ts'
import type { SelectionState } from './useBoardSelection.ts'
import type { BoardExport } from './useBoardExport.ts'

const TOOLS = [
  ['select', '选择 V · 点击或框选，Esc 清空'], ['hand', '抓手 H'], ['text', '文字 T'], ['eraser', '橡皮擦 E'],
  ['play', '交互 I · 直接操作方案页面'],
] as const
const SHORTCUTS: Record<string, Tool> = { v: 'select', h: 'hand', t: 'text', e: 'eraser', i: 'play' }
function ToolButton({ active, title, onClick, className = 'dsb-dock-btn', children }: {active: boolean; title: string; onClick(): void; className?: string; children: React.ReactNode}) {
  return (
    <button
      type="button"
      title={title}
      data-active={active ? 'true' : 'false'}
      aria-pressed={active}
      className={className}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: 'none',
        background: 'transparent',
        padding: 0,
        cursor: 'pointer',
        fontFamily: 'inherit',
        flex: 'none',
      }}
    >{children}</button>
  )
}

function ZoomControls({ rf }: Pick<View, 'rf'>) {
  const { zoom } = useViewport()
  const percent = Math.max(10, Math.min(200, Math.round(zoom * 100)))
  const progress = ((percent - 10) / 190) * 100
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()
  return (
    <div style={{ ...DOCK, position: 'absolute', left: 12, top: 12, zIndex: 10, display: 'flex', alignItems: 'center', gap: 2, padding: '4px 6px' }}>
      <button type="button" title="缩小 ←" className="dsb-zoom-btn" onMouseDown={keepFocus} style={{ ...ICON_BUTTON, minWidth: 26, width: 26, height: 26, padding: 0 }} onClick={() => rf.zoomOut({ duration: 120 })}><Icon name="minus" size={14} /></button>
      <input
        type="range"
        min={10}
        max={200}
        step={1}
        value={percent}
        aria-label="缩放比例"
        title={`缩放 ${percent}%`}
        className="dsb-zoom-slider"
        style={{ '--dsb-zoom-pct': `${progress}%` } as React.CSSProperties}
        onChange={(e) => rf.zoomTo(Number(e.target.value) / 100, { duration: 0 })}
      />
      <button type="button" title="放大 →" className="dsb-zoom-btn" onMouseDown={keepFocus} style={{ ...ICON_BUTTON, minWidth: 26, width: 26, height: 26, padding: 0 }} onClick={() => rf.zoomIn({ duration: 120 })}><Icon name="plus" size={14} /></button>
      <button
        type="button"
        title="重置为 100%"
        className="dsb-zoom-btn"
        onMouseDown={keepFocus}
        style={{ ...ICON_BUTTON, minWidth: 42, height: 26, padding: '0 4px', fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'inherit' }}
        onClick={() => rf.zoomTo(1, { duration: 140 })}
      >{percent}%</button>
      <span className="dsb-dock-divider" aria-hidden="true" style={{ height: 14, margin: '0 2px' }} />
      <button type="button" title="适应窗口" className="dsb-zoom-btn" onMouseDown={keepFocus} style={{ ...ICON_BUTTON, minWidth: 26, width: 26, height: 26, padding: 0 }} onClick={() => rf.fitView({ padding: 0.12, duration: 160 })}><Icon name="fit" size={15} /></button>
    </div>
  )
}

export type Controls = ReturnType<typeof useControls>
export function useControls({rf}: View, {rootRef, immersive, setImmersive, escapeRef}: Bridge,
  {editing, setEditing, setTool, setSelections, selectionSeq}: SelectionState, {exportOpen, setExportOpen}: BoardExport) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // 备注输入框卸载后焦点会掉到 body，快捷键和 Esc 就收不到了：把焦点还给看板
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !editing && document.activeElement === document.body) rootRef.current?.focus({ preventScroll: true })
    wasEditing.current = !!editing
  }, [editing])

  const exitOrCancel = () => {
    selectionSeq.current++
    if (exportOpen) setExportOpen(false)
    else if (immersive) setImmersive(null)
    else if (pickerOpen) setPickerOpen(false)
    else if (menuOpen) setMenuOpen(false)
    else if (editing) setEditing(null)
    else { setTool('select'); setSelections([]) }
  }
  escapeRef.current = exitOrCancel
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!(event.target instanceof HTMLElement)) return
    const tag = event.target.tagName
    const isRangeInput = event.target instanceof HTMLInputElement && event.target.type === 'range'
    if (tag === 'TEXTAREA' || tag === 'SELECT' || event.target.isContentEditable || (tag === 'INPUT' && !isRangeInput)) return
    if (event.key === 'Escape') { exitOrCancel(); return }
    if (!event.metaKey && !event.ctrlKey && !event.altKey) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (immersive || pickerOpen) return
        event.preventDefault()
        const delta = event.key === 'ArrowRight' ? 0.1 : -0.1
        const next = Math.max(0.1, Math.min(2, Math.round((rf.getZoom() + delta) * 100) / 100))
        rf.zoomTo(next, { duration: 100 })
        return
      }
      if (!isRangeInput && SHORTCUTS[event.key.toLowerCase()]) setTool(SHORTCUTS[event.key.toLowerCase()]!)
    }
  }

  return { pickerOpen, setPickerOpen, menuOpen, setMenuOpen, onKeyDown, selectionSeq }
}

export function Header({input, view, controls, output, immersiveFrame, currentPreset}: {
  input: BoardInput; view: View; controls: Controls; output: BoardExport
  immersiveFrame?: LoadedFrame; currentPreset?: {name: string} | null
}) {
  const {isBound, onBack, boardPath} = input
  const {manifest, pageFrames, pages, shownPage, setPageId} = view
  const {exportOpen, setExportOpen, exporting, pageExport, exportImages} = output
  const {pickerOpen, setPickerOpen} = controls
  const pageName = pages.find(p => p.id === shownPage)?.name ?? ''
  return <>
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', fontSize: 13, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
      {!isBound && onBack && (
        <button type="button" title="返回设计目录" aria-label="返回设计目录" style={{ ...ICON_BUTTON, flex: 'none' }} onClick={() => { controls.selectionSeq.current++; onBack() }}>
          <Icon name="back" size={16} />
        </button>
      )}
      <strong style={{ flex: '1 1 0', minWidth: 0, fontFamily: DISPLAY, fontWeight: 600, fontSize: 19, letterSpacing: '-0.015em', overflow: 'hidden', textOverflow: 'ellipsis' }} title={manifest.title}>{manifest.title}</strong>
      {(boardPath || pageFrames.length > 0) && (
        <div style={{ flex: 'none' }}>
          <button
            type="button" title="导出当前页" disabled={exporting} className="dsb-topbar-pill" data-open={exportOpen ? 'true' : 'false'}
            onMouseDown={(e) => e.preventDefault()} onClick={() => setExportOpen(o => !o)}
            style={{ opacity: exporting ? 0.5 : 1 }}
          ><Icon name="download" size={15} />导出</button>
          {exportOpen && !immersiveFrame?.url && (
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 19 }} onPointerDown={() => setExportOpen(false)} />
              <div style={{ ...FLOAT, position: 'absolute', right: 12, top: '100%', zIndex: 20, boxSizing: 'border-box', width: 120, maxWidth: 'calc(100% - 24px)', padding: 6 }}>
                {['html', 'png', 'pdf'].map(type => (
                  <button key={type} type="button" disabled={!pageExport.ready.length} style={{ ...ICON_BUTTON, display: 'flex', boxSizing: 'border-box', width: '100%', minHeight: 36, height: 'auto', padding: '8px', justifyContent: 'flex-start', whiteSpace: 'normal', textAlign: 'left', lineHeight: 1.35, opacity: pageExport.ready.length ? 1 : 0.45, cursor: pageExport.ready.length ? 'pointer' : 'not-allowed' }}
                    onClick={() => { setExportOpen(false); exportImages(type, pageName) }}>{type.toUpperCase()}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <button
        type="button" title={currentPreset ? `设计体系：${currentPreset.name}` : '选择设计体系'}
        className="dsb-topbar-pill" data-open={pickerOpen ? 'true' : 'false'}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setPickerOpen(o => !o)}
        style={{ flex: '0 1 auto', minWidth: 28, maxWidth: 180 }}
      >
        <Icon name="palette" size={15} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentPreset ? currentPreset.name : '设计体系'}</span>
      </button>
    </div>

    {pages.length > 1 && (
      <div style={{ display: 'flex', gap: 4, padding: '6px 12px', borderBottom: `1px solid ${BORDER}`, overflowX: 'auto', whiteSpace: 'nowrap' }}>
        {pages.map(p => (
          <button
            key={p.id} type="button" className="dsb-topbar-pill" data-open={p.id === shownPage ? 'true' : 'false'}
            onMouseDown={(e) => e.preventDefault()} onClick={() => { controls.selectionSeq.current++; setPageId(p.id) }}
            style={{ flex: 'none', height: 28, padding: '0 12px', fontSize: 12 }}
          >{p.name}</button>
        ))}
      </div>
    )}
  </>
}

export function Toolbar({view, controls, selection}: {view: View; controls: Controls; selection: SelectionState}) {
  const {rf, pageFrames} = view
  const {tool, setTool} = selection
  const {menuOpen, setMenuOpen} = controls
  return <>
    <ZoomControls rf={rf} />

    <div className="dsb-dock-shell" style={{ position: 'absolute', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 10, display: 'flex', alignItems: 'center', padding: 4 }}>
      <div className="dsb-dock-track" role="toolbar" aria-label="画布工具">
        <span
          className="dsb-dock-thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${Math.max(0, TOOLS.findIndex(([name]) => name === tool)) * 46}px)` }}
        />
        {TOOLS.map(([name, title]) => (
          <ToolButton key={name} active={tool === name} title={title} onClick={() => setTool(name)}><Icon name={name} /></ToolButton>
        ))}
      </div>
      {pageFrames.length > 0 && (
        <>
          <span className="dsb-dock-divider" aria-hidden="true" />
          <ToolButton active={menuOpen} title="方案列表" className="dsb-dock-action" onClick={() => setMenuOpen(o => !o)}><Icon name="chevron" size={14} /></ToolButton>
        </>
      )}
    </div>
    {menuOpen && (
      <>
        <div style={{ position: 'absolute', inset: 0, zIndex: 9 }} onPointerDown={() => setMenuOpen(false)} />
        <div style={{ ...FLOAT, position: 'absolute', left: '50%', bottom: 78, transform: 'translateX(-50%)', zIndex: 11, padding: 6, minWidth: 220, maxWidth: 'calc(100% - 24px)' }}>
          <div style={{ fontSize: 12, color: FG2, padding: '4px 8px' }}>方案</div>
          {pageFrames.map((f, i) => (
            <button
              key={f.id} type="button" title={f.title}
              onClick={() => { rf.fitView({ nodes: [{ id: f.id }], padding: 0.12, duration: 200 }); setMenuOpen(false) }}
              style={{ ...ICON_BUTTON, width: '100%', justifyContent: 'flex-start', gap: 8, padding: '0 8px', height: 32, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              <span style={{ color: FG2, flex: 'none' }}>{i + 1}</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.title}</span>
            </button>
          ))}
        </div>
      </>
    )}
  </>
}
