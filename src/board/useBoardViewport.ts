import { isRecord } from '../shared/model.ts'
import type { Viewport } from '@xyflow/react'
import { BLANK } from '../annotations/storage.ts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { DEFAULT_SIZE, TITLE_HEIGHT, layoutFrames, currentPageId, framesOnPage, notesOnPage } from '../canvas/layout.ts'
import { useFrames } from '../frames/useFrames.ts'
import { splitFrames } from '../frames/validate.ts'
import type { LoadedFrame, Manifest, Runtime } from '../shared/model.ts'
import type { BoardInput } from '../contracts.ts'
import type { SelectionState } from './useBoardSelection.ts'

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const viewportKey = (sessionId: string, boardPath: string | null, pageId: string | null) => `dsb:viewport:${sessionId}:${boardPath || BLANK}:${pageId || 'default'}`

export type View = ReturnType<typeof useBoardViewport>
export function useBoardViewport({sessionId, boardPath, readBytes, list, watchDir}: BoardInput, selection: SelectionState) {
  const { setAnnotations, setSelections, setHover, selectionSeq } = selection
  const rf = useReactFlow()
  const [pageId, setPageId] = useState<string | null>(null)
  const viewportReadyKey = useRef('')
  const onChanged = useCallback((ids: string[]) => {
    const changed = new Set(ids)
    if (changed.size) selectionSeq.current++
    setAnnotations(list => list.map(a => (a.frameId && changed.has(a.frameId) ? { ...a, stale: true } : a)))
    setSelections(list => list.filter(s => !changed.has(s.frameId)))
    setHover(null)
  }, [])

  const state = useFrames({ boardPath, readBytes, list, watchDir, onChanged })
  // 校验：静态问题来自 useFrames，运行时报错来自帧里的探针；没通过的不上画板，只回传给 Agent
  const [runtime, setRuntime] = useState<Runtime>({}) // 帧 id → { url, issues }
  const { shown: frames, rejected } = useMemo(() => splitFrames(state.frames || [], runtime), [state.frames, runtime])
  // 未通过自动校验的帧保留在原位展示「正在优化」占位，不再从画布突然消失；通过校验的帧按原顺序展示
  const rejectedIds = useMemo(() => new Set(rejected.map(r => r.id)), [rejected])
  const displayFrames = useMemo(
    () => (state.frames || []).map(f => (rejectedIds.has(f.id) ? { ...f, url: undefined, pendingReason: 'refining' } : f)),
    [state.frames, rejectedIds],
  )
  const framesRef = useRef(frames)
  framesRef.current = frames
  const manifest: Manifest = state.manifest ?? { title: '设计画布', frames: [], pages: [], notes: [] }
  const frameById = useMemo(() => new Map(displayFrames.map(f => [f.id, f])), [displayFrames])
  useEffect(() => {
    if (!boardPath || state.status !== 'ready') return
    setAnnotations(list => (list.some(a => a.frameId && !a.stale && !frameById.has(a.frameId)) ? list.map(a => (a.frameId && !frameById.has(a.frameId) ? { ...a, stale: true } : a)) : list))
  }, [frameById])
  const sizeOf = useCallback((f: LoadedFrame) => ({ width: f.width || DEFAULT_SIZE.width, height: f.height || DEFAULT_SIZE.height }), [])

  const pages = manifest.pages || []
  const shownPage = currentPageId(pageId, pages)
  const pageFrames = useMemo(() => framesOnPage(displayFrames, shownPage, pages), [displayFrames, shownPage, pages])
  const pageNotes = useMemo(() => notesOnPage(manifest.notes || [], shownPage, pages), [manifest.notes, shownPage, pages])
  useEffect(() => { selectionSeq.current++; setSelections([]); setHover(null) }, [shownPage])

  const layoutKey = pageFrames.map(f => `${f.id}:${f.width}:${f.height}`).join('|')
  const notesKey = pageNotes.map(n => `${n.id}:${n.x}:${n.y}`).join('|')
  const viewKey = `${shownPage ?? ''}|${layoutKey}|${notesKey}`
  const boxes = useMemo(() => layoutFrames(pageFrames.map(({ id, width, height }) => ({ id, width, height }))), [layoutKey])
  const nodes = useMemo(() => [
    ...boxes.map(n => ({
      id: n.id, type: 'frame', position: { x: n.x, y: n.y + TITLE_HEIGHT }, data: {},
      width: n.width, height: n.height, draggable: false, selectable: false, focusable: false,
    })),
    ...pageNotes.map(n => ({
      id: `note:${n.id}`, type: 'note', position: { x: n.x, y: n.y }, data: { note: n },
      width: n.kind === 'title' ? 720 : 320, height: n.kind === 'title' ? 80 : 100,
      draggable: false, selectable: false, focusable: false,
    })),
  ], [boxes, pageNotes])

  useEffect(() => {
    viewportReadyKey.current = ''
    let alive = true
    const timer = setTimeout(async () => {
      try {
        let saved: unknown
        try { saved = JSON.parse(localStorage.getItem(viewportKey(sessionId, boardPath, shownPage)) || 'null') } catch { /* storage unavailable */ }
        if (isRecord(saved) && finite(saved.x) && finite(saved.y) && finite(saved.zoom)) {
          await rf.setViewport({x: saved.x, y: saved.y, zoom: saved.zoom}, { duration: 0 })
        } else if (nodes.length) {
          await rf.fitView({ padding: 0.12, duration: 0 })
        }
      } finally {
        requestAnimationFrame(() => { if (alive) viewportReadyKey.current = viewKey })
      }
    }, 80)
    return () => { alive = false; clearTimeout(timer) }
  }, [viewKey])

  const saveViewport = useCallback((_: unknown, viewport: Viewport) => {
    if (viewportReadyKey.current !== viewKey) return
    try { localStorage.setItem(viewportKey(sessionId, boardPath, shownPage), JSON.stringify(viewport)) } catch { /* storage unavailable */ }
  }, [boardPath, sessionId, shownPage, viewKey])
  const saveViewportRef = useRef(saveViewport)
  saveViewportRef.current = saveViewport

  return { rf, state, frames, framesRef, setRuntime, frameById, manifest, rejected, sizeOf,
    pages, shownPage, setPageId, pageFrames, boxes, nodes, saveViewport, saveViewportRef }
}
