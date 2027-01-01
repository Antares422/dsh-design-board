import { useAnnotations } from '../annotations/storage.ts'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { buildBoardBinding, buildFeedback } from '../shared/feedback.ts'
import { findHitSelection, pickCovered, toggleSelections, hitSelections } from '../annotations/geometry.ts'
import { TITLE_HEIGHT } from '../canvas/layout.ts'
import type { Mark, Point, Rect, Picked, Hover, Reply, Tool } from '../shared/model.ts'
import type { BoardInput } from '../contracts.ts'
import type { View } from './useBoardViewport.ts'
import type { Bridge } from './useFrameBridge.ts'

const SYNC_MS = 500

export type SelectionState = ReturnType<typeof useSelectionState>
export function useSelectionState({boardPath, isBound, onCommitBind}: BoardInput) {
  const [tool, setTool] = useState<Tool>('select')
  const [hover, setHover] = useState<Hover | null>(null)
  const [selections, setSelections] = useState<Picked[]>([])
  const selectionSeq = useRef(0)
  const selectionsRef = useRef(selections)
  selectionsRef.current = selections
  const commitBindRef = useRef<(() => boolean) | null>(null)
  commitBindRef.current = !isBound && onCommitBind ? onCommitBind : null
  const [annotations, setAnnotations] = useAnnotations(boardPath)
  const [editing, setEditing] = useState<string | null>(null)
  return { tool, setTool, hover, setHover, selections, setSelections, selectionSeq, selectionsRef, commitBindRef,
    annotations, setAnnotations, editing, setEditing }
}

export function useBoardSelection({isBound, boardPath, syncFeedback, syncBoard}: BoardInput,
  selection: SelectionState, view: View, bridge: Bridge) {
  const { selections, setSelections, selectionSeq, selectionsRef, commitBindRef, annotations, setAnnotations, setEditing, setHover } = selection
  const { boxes, state, manifest, rejected } = view
  const { ask, probeHover, cancelHover } = bridge
  const hoverAt = useCallback((frameId: string, x: number, y: number) => {
    probeHover(frameId, x, y, reply => {
      const next = reply && reply.el ? { frameId, el: reply.el } : null
      setHover(prev => {
        if (!prev && !next) return prev
        if (prev && next && prev.frameId === next.frameId && prev.el.selector === next.el.selector
          && prev.el.rect.x === next.el.rect.x && prev.el.rect.y === next.el.rect.y
          && prev.el.rect.w === next.el.rect.w && prev.el.rect.h === next.el.rect.h) return prev
        return next
      })
    })
  }, [probeHover])
  const clearHover = useCallback(() => { cancelHover(); setHover(null) }, [cancelHover])
  useLayoutEffect(() => {
    clearHover()
    return () => { selectionSeq.current++; cancelHover() }
  }, [selection.tool, view.shownPage, clearHover, cancelHover])

  const pickAt = useCallback(async (frameId: string, x: number, y: number, options?: {single: boolean} | boolean) => {
    const token = ++selectionSeq.current
    const single = typeof options === 'object' ? options?.single : options === false
    const list = selectionsRef.current
    const hitSelected = findHitSelection(list, frameId, { x, y })

    if (hitSelected) {
      // 点击了已选中的元素（或其标签）：执行反选（取消选中）
      const next = single
        ? (list.length === 1 && list[0]!.key === hitSelected.key ? [] : [hitSelected])
        : list.filter(s => s.key !== hitSelected.key)
      setSelections(next)
      return
    }

    const reply = await ask(frameId, { dsb: 'probe', x, y })
    if (token !== selectionSeq.current) return
    const el = reply && reply.el
    if (!el) return
    const current = selectionsRef.current
    const key = `${frameId}|${el.selector}|${Math.round(el.rect.x)},${Math.round(el.rect.y)}`
    const exists = current.some(s => s.key === key || (s.frameId === frameId && s.selector === el.selector))
    const next = single
      ? (exists && current.length === 1 ? [] : [{ key, frameId, via: 'click', ...el }])
      : (exists ? current.filter(s => s.key !== key && s.selector !== el.selector) : [...current, { key, frameId, via: 'click', ...el }])
    setSelections(next)
    if (next.length > 0 && !exists) commitBindRef.current?.()
  }, [ask])

  const pickBox = useCallback(async (frameId: string, box: Rect, options?: {single: boolean}) => {
    const token = ++selectionSeq.current
    const single = typeof options === 'object' ? options?.single : false
    const reply = await ask(frameId, { dsb: 'list' })
    if (token !== selectionSeq.current || !reply?.els) return
    const covered = pickCovered(reply.els, box, 50)
    const list = selectionsRef.current
    if (!covered.length) {
      if (single && list.some(s => s.frameId === frameId)) {
        setSelections(list.filter(s => s.frameId !== frameId))
      }
      return
    }
    const newItems = covered.map(el => ({
      key: `${frameId}|${el.selector}|${Math.round(el.rect.x)},${Math.round(el.rect.y)}`,
      frameId,
      via: 'box',
      ...el,
    }))
    const keys = new Set(list.map(s => s.key))
    const next = single ? newItems : toggleSelections(list, newItems)
    setSelections(next)
    if (newItems.some(item => !keys.has(item.key))) commitBindRef.current?.()
  }, [ask])

  const boxOf = (frameId: string) => {
    const n = boxes.find(b => b.id === frameId)
    return n && { x: n.x, y: n.y + TITLE_HEIGHT, w: n.width, h: n.height }
  }

  // 橡皮擦也擦选中的元素（选中框是帧内坐标，按帧原点折算）
  const eraseSelectionsAt = useCallback((point: Point, tol: number) => {
    setSelections(list => {
      const keys = new Set(hitSelections(list, boxOf, point, tol))
      return keys.size ? list.filter(s => !keys.has(s.key)) : list
    })
  }, [boxes])

  const addAnnotation = useCallback((shape: Point & ({type: 'text'; w?: number; h?: number} | ({type: 'rect'} & Rect))) => {
    const cx = shape.x + (shape.w || 0) / 2
    const cy = shape.y + (shape.h || 0) / 2
    const host = boxes.find(n => cx >= n.x && cx <= n.x + n.width && cy >= n.y + TITLE_HEIGHT && cy <= n.y + TITLE_HEIGHT + n.height)
    const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    setAnnotations(list => [...list, { id, note: '', frameId: host ? host.id : null, ...shape }])
    if (shape.type === 'text') setEditing(id) // 只有文字工具要输入；矩形/画笔只是标记，意见写在输入框里
    else commitBindRef.current?.()
  }, [boxes])

  const saveNote = useCallback((id: string, note: string) => {
    const trimmed = note.trim()
    setAnnotations(list => {
      const target = list.find(a => a.id === id)
      if (target && target.type === 'text' && !trimmed) return list.filter(a => a.id !== id)
      return list.map(a => (a.id === id ? { ...a, note: trimmed } : a))
    })
    setEditing(null)
    if (trimmed) commitBindRef.current?.()
  }, [])
  const removeAnnotation = useCallback((id: string) => { setAnnotations(list => list.filter(a => a.id !== id)); setEditing(null) }, [])
  const moveAnnotation = useCallback((id: string, x: number, y: number) => {
    const host = boxes.find(n => x >= n.x && x <= n.x + n.width && y >= n.y + TITLE_HEIGHT && y <= n.y + TITLE_HEIGHT + n.height)
    setAnnotations(list => list.map(a => (a.id === id ? { ...a, x, y, frameId: host ? host.id : null } : a)))
  }, [boxes])

  const coversOf = useCallback(async (a: Mark, lists: Map<string, Promise<Reply | null>>) => {
    const box = a.frameId && boxOf(a.frameId)
    if (!box || !a.frameId || a.type === 'pen') return []
    if (a.type === 'text') {
      const reply = await ask(a.frameId, { dsb: 'probe', x: a.x - box.x, y: a.y - box.y })
      return reply && reply.el ? [reply.el] : []
    }
    if (!lists.has(a.frameId)) lists.set(a.frameId, ask(a.frameId, { dsb: 'list' }))
    const reply = await lists.get(a.frameId)
    return reply?.els ? pickCovered(reply.els, { x: a.x - box.x, y: a.y - box.y, w: a.w, h: a.h }) : []
  }, [ask, boxes])

  const collectFeedback = useCallback(async () => {
    const lists = new Map<string, Promise<Reply | null>>()
    const resolved = await Promise.all(annotations.map(async a => ({ ...a, covers: await coversOf(a, lists) })))
    return buildFeedback({ board: manifest.title, frames: manifest.frames, selections, annotations: resolved, rejected })
  }, [annotations, coversOf, manifest.frames, manifest.title, selections, rejected])

  // 选中/标注/校验结果一变就把反馈块推给 Agent（防抖，不进输入框）；未绑定浏览态不推送，避免误污染会话上下文
  const synced = useRef(false)
  const rejectedKey = JSON.stringify(rejected)
  useEffect(() => {
    if ((!isBound && boardPath !== null) || state.status !== 'ready') return undefined
    if (!synced.current) {
      synced.current = true
      if (!selections.length && !annotations.length && !rejected.length) return undefined
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      const text = await collectFeedback()
      if (!cancelled) syncFeedback(text)
    }, SYNC_MS)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [isBound, boardPath, selections, annotations, state.status, rejectedKey])

  useEffect(() => {
    syncBoard?.(isBound && boardPath ? buildBoardBinding(boardPath) : '')
  }, [isBound, boardPath])
  return { boxOf, hoverAt, clearHover, pickAt, pickBox, eraseSelectionsAt, addAnnotation, saveNote, removeAnnotation, moveAnnotation }
}
