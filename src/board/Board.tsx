import { BLANK } from '../annotations/storage.ts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import flowCss from '@xyflow/react/dist/style.css'
import { BoardContext, FrameContext, useFrameStore } from '../canvas/context.ts'
import { buildPreset } from '../shared/feedback.ts'
import { ErrorBoundary } from '../ui/components.tsx'
import { PresetPicker, presetById, loadPreset, savePreset, boardPresetKey, sessionPresetKey, NONE } from '../presets/PresetPicker.tsx'
import { fileAddress, parseFileAddress } from '../shared/paths.ts'
import { resolveSessionDesignPhase } from '../shared/sessionDesign.ts'
import { DOCK, FG2 } from '../ui/theme.ts'
import type { BoardProps, BoardInput } from '../contracts.ts'
import { useBoardViewport } from './useBoardViewport.ts'
import { useFrameBridge } from './useFrameBridge.ts'
import { useBoardSelection, useSelectionState } from './useBoardSelection.ts'
import { useBoardExport } from './useBoardExport.ts'
import { BoardCanvas } from './BoardCanvas.tsx'
import { Header, useControls } from './BoardChrome.tsx'
import { ImmersiveView } from './ImmersiveView.tsx'
import { DirectoryPicker } from './DirectoryPicker.tsx'
import OVERRIDE_CSS from './board.css'

export { OVERRIDE_CSS, loadPreset, savePreset, boardPresetKey, sessionPresetKey, NONE, presetById }
export { DirectoryPickerView } from './DirectoryPicker.tsx'

let styleRefs = 0
function useInjectedStyle() {
  useEffect(() => {
    const css = flowCss + OVERRIDE_CSS
    let el = document.querySelector<HTMLStyleElement>('style[data-dsb]')
    if (!el) {
      el = document.createElement('style')
      el.dataset.dsb = ''
      el.textContent = css
      document.head.appendChild(el)
    } else if (el.textContent !== css) {
      el.textContent = css
    }
    styleRefs++
    return () => { if (--styleRefs === 0) el.remove() }
  }, [])
}

function BoardInner(input: BoardInput) {
  const { sessionId, boardPath, syncPreset } = input
  const selection = useSelectionState(input)
  const view = useBoardViewport(input, selection)
  const bridge = useFrameBridge(view)
  const actions = useBoardSelection(input, selection, view, bridge)
  const output = useBoardExport(input, view, bridge)
  const controls = useControls(view, bridge, selection, output)
  const { state, manifest, frames, frameById, sizeOf } = view
  const { rootRef, immersive, setImmersive, bindFrame, themeInfo, toggleTheme } = bridge
  const { tool, hover, selections, annotations, editing, setEditing } = selection
  const { hoverAt, clearHover, pickAt, pickBox, eraseSelectionsAt, addAnnotation, saveNote, removeAnnotation, moveAnnotation } = actions
  const { download, exportFrame, toast, exportOpen } = output
  const { pickerOpen, setPickerOpen, onKeyDown } = controls
  const [preset, setPreset] = useState(() => loadPreset(sessionId, boardPath, null))
  useEffect(() => { setPreset(loadPreset(sessionId, boardPath, null)) }, [sessionId, boardPath])

  // 清单里若自带体系（如 Agent 生成的 board.json），在用户未显式修改时自动载入并记忆
  useEffect(() => {
    const filePresetId = manifest.preset?.id
    if (!filePresetId || !presetById(filePresetId)) return
    setPreset(current => {
      if (current) return current
      try {
        if (boardPath && localStorage.getItem(boardPresetKey(boardPath)) === NONE) return current
        if (sessionId && localStorage.getItem(sessionPresetKey(sessionId)) === NONE) return current
      } catch { return current }
      savePreset(sessionId, boardPath, filePresetId)
      return filePresetId
    })
  }, [manifest.preset?.id, sessionId, boardPath])

  // 空白画板绑定具体路径后，将此前选用的体系写入该画板存储
  useEffect(() => {
    if (boardPath && preset) {
      try {
        if (!localStorage.getItem(boardPresetKey(boardPath))) {
          localStorage.setItem(boardPresetKey(boardPath), preset)
        }
      } catch { /* 忽略存储写入异常 */ }
    }
  }, [boardPath, preset])

  const currentPreset = preset ? presetById(preset) : null
  const presetBlock = buildPreset(currentPreset)
  // 已记住的设计体系，开板后推给 Agent（宿主重启或换会话后也不丢）
  useEffect(() => { if (preset) syncPreset(presetBlock) }, [preset, presetBlock])

  // 选用/清除设计体系：记住选择并推给 Agent
  const choosePreset = (id: string | null) => {
    setPreset(id)
    savePreset(sessionId, boardPath, id)
    syncPreset(buildPreset(id ? presetById(id) : null))
  }

  const context = useMemo(() => ({
    frames, frameById, sizeOf, tool, hover, selections, annotations, editing, bindFrame, themeInfo, toggleTheme,
    hoverAt, clearHover, pickAt, pickBox, setImmersive, download, exportFrame, eraseSelectionsAt, addAnnotation, saveNote, removeAnnotation, moveAnnotation, setEditing,
  }), [
    frames, frameById, sizeOf, tool, hover, selections, annotations, editing, themeInfo, toggleTheme,
    hoverAt, clearHover, pickAt, pickBox, download, exportFrame, eraseSelectionsAt, addAnnotation, saveNote, removeAnnotation, moveAnnotation,
  ])

  const store = useFrameStore(context)
  if (state.status !== 'ready') return <div style={{ padding: 16, color: FG2 }}>加载中…</div>

  const immersiveFrame = immersive ? frameById.get(immersive) : undefined

  return (
    <BoardContext.Provider value={context}>
      <FrameContext.Provider value={store}>
        <div
          ref={rootRef} className="dsb-root" tabIndex={-1} onKeyDown={onKeyDown}
          onPointerDown={(e) => { if (!['TEXTAREA', 'INPUT'].includes((e.target as Element).tagName)) e.currentTarget.focus({ preventScroll: true }) }}
          style={{ position: 'relative', height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', outline: 'none' }}
        >
          <Header input={input} view={view} controls={controls} output={output} immersiveFrame={immersiveFrame} currentPreset={currentPreset} />
          <BoardCanvas view={view} controls={controls} selection={selection} bridge={bridge} output={output} boxOf={actions.boxOf}>
            {pickerOpen && <ErrorBoundary fallback={null}><PresetPicker value={preset} onChange={choosePreset} onClose={() => setPickerOpen(false)} /></ErrorBoundary>}
          </BoardCanvas>
          {toast && !exportOpen && <div role="status" style={{ ...DOCK, position: 'absolute', top: 60, left: '50%', transform: 'translateX(-50%)', padding: '6px 14px', fontSize: 13, zIndex: 25, pointerEvents: 'none' }}>{toast}</div>}
          {immersiveFrame?.url && <ImmersiveView immersiveFrame={immersiveFrame} bridge={bridge} output={output} />}
        </div>
      </FrameContext.Provider>
    </BoardContext.Provider>
  )
}

/** 右侧栏正文：未绑定会话先展示设计目录（可新建空白画布或打开旧设计续改），返回或关标签均可重选；仅在 Agent 实际产出或已有对话的画布交互后正式绑定隔离。 */
export function Board(props: BoardProps) {
  useInjectedStyle()
  const { tab } = props.useTabInfo()
  const sessionSnap = props.useSession ? props.useSession(s => s) : undefined
  const summaryBlank = props.useSessions ? props.useSessions(s => (props.sessionId ? s.byId?.[props.sessionId]?.blank : undefined)) : undefined
  const phase = resolveSessionDesignPhase({
    session: sessionSnap,
    summaryBlank,
    fallbackBlank: Boolean(props.isBlankSession?.()),
  })
  const { path: requestedPath, hostId } = parseFileAddress(tab.contentId) ?? {}
  const files = useMemo(() => hostId && props.filesForHost?.(hostId), [hostId, props.filesForHost]) || props
  const [boundPath, setBoundPath] = useState(() => props.getDesignPath?.() || null)
  const [browsingPath, setBrowsingPath] = useState<string | null>(null)
  useEffect(() => {
    setBoundPath(props.getDesignPath?.() || null)
    return props.subscribeDesign?.(() => setBoundPath(props.getDesignPath?.() || null))
  }, [props.getDesignPath, props.subscribeDesign, props.sessionId])
  useEffect(() => {
    if (phase === 'blank' && (boundPath || props.getDesignPath?.())) {
      props.clearDesign?.()
      setBoundPath(null)
    }
  }, [phase, boundPath, props.clearDesign, props.getDesignPath, props.sessionId])
  useEffect(() => { setBrowsingPath(null) }, [props.sessionId])
  const effectiveBoundPath = phase === 'blank' ? null : boundPath
  const open = useCallback((path: string) => tab.actions.openResource(fileAddress(props.sessionId, path, hostId || props.executionHostId?.()), { replaceTab: true }), [tab.actions, props.sessionId, hostId, props.executionHostId])
  useEffect(() => {
    if (effectiveBoundPath && requestedPath && requestedPath !== effectiveBoundPath) open(effectiveBoundPath)
  }, [effectiveBoundPath, requestedPath, open])
  const activePath = effectiveBoundPath || browsingPath || requestedPath || null
  const boardPath = activePath === BLANK ? null : activePath
  const isBound = Boolean(effectiveBoundPath)
  const canBind = phase === 'active' && !isBound && Boolean(boardPath)
  const boundRef = useRef(isBound)
  boundRef.current = isBound
  useEffect(() => {
    if (!effectiveBoundPath && activePath === null) {
      props.syncBoard?.('')
      props.syncFeedback?.('')
    }
  }, [effectiveBoundPath, activePath, props.syncBoard, props.syncFeedback])
  useEffect(() => () => {
    if (!boundRef.current) {
      props.syncBoard?.('')
      props.syncFeedback?.('')
    }
  }, [props.syncBoard, props.syncFeedback])
  const commitBind = useCallback(() => {
    if (!boardPath || phase !== 'active') return false
    if (props.bindDesign?.(boardPath) === false) return false
    const next = props.getDesignPath?.() || boardPath
    setBoundPath(next)
    if (requestedPath && requestedPath !== next) open(next)
    return true
  }, [boardPath, phase, props.bindDesign, props.getDesignPath, requestedPath, open])
  const backToDirs = useCallback(() => {
    setBrowsingPath(null)
    if (requestedPath) tab.actions.openTab?.('design-board', { replaceTab: true })
  }, [requestedPath, tab.actions])
  if (activePath === null) {
    return (
      <ErrorBoundary>
        <DirectoryPicker
          list={files.list}
          readBytes={files.readBytes}
          open={setBrowsingPath}
          onSelect={setBrowsingPath}
          onCreateNew={() => setBrowsingPath(BLANK)}
        />
      </ErrorBoundary>
    )
  }
  return (
    <ErrorBoundary>
      <ReactFlowProvider>
        <BoardInner
          key={`${props.sessionId ?? ''}:${boardPath ?? BLANK}`}
          sessionId={props.sessionId}
          boardPath={boardPath}
          isBound={isBound}
          onBack={isBound ? undefined : backToDirs}
          onCommitBind={canBind ? commitBind : undefined}
          readBytes={files.readBytes}
          list={files.list}
          watchDir={files.watchDir}
          syncBoard={props.syncBoard}
          syncFeedback={props.syncFeedback}
          syncPreset={props.syncPreset}
        />
      </ReactFlowProvider>
    </ErrorBoundary>
  )
}
