import { createContext, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { useBoardSelection, SelectionState } from '../board/useBoardSelection.ts'
import type { View } from '../board/useBoardViewport.ts'
import type { Bridge } from '../board/useFrameBridge.ts'
import type { BoardExport } from '../board/useBoardExport.ts'
import type { Point, Reply } from '../shared/model.ts'

type Message = {dsb: 'list' | 'snapshot'} | ({dsb: 'probe'} & Point)
export type Ask = (id: string, message: Message, timeout?: number, win?: Window | null) => Promise<Reply | null>
type Context = Pick<View, 'frames' | 'frameById' | 'sizeOf'>
  & Pick<Bridge, 'bindFrame' | 'themeInfo' | 'toggleTheme' | 'setImmersive'>
  & Pick<BoardExport, 'download' | 'exportFrame'>
  & Pick<SelectionState, 'tool' | 'hover' | 'selections' | 'selectionSeq' | 'annotations' | 'editing' | 'setEditing'>
  & Omit<ReturnType<typeof useBoardSelection>, 'boxOf'>

export const BoardContext = createContext<Context | null>(null)
export function useBoard() {
  const board = useContext(BoardContext)
  if (!board) throw new Error('Missing BoardContext')
  return board
}

// Publish committed board state only. Each mounted node owns one cached snapshot.
function createFrameStore(initial: Context) {
  let current = initial
  let revision = 0
  const listeners = new Map<string, Set<() => void>>()
  return {
    get actions() { return current },
    update(next: Context) {
      const prev = current
      current = next
      revision++
      if (prev.frameById !== next.frameById || prev.tool !== next.tool || prev.themeInfo !== next.themeInfo) {
        listeners.forEach(group => group.forEach(notify => notify()))
        return
      }
      const ids = new Set<string>()
      if (prev.hover !== next.hover) {
        if (prev.hover) ids.add(prev.hover.frameId)
        if (next.hover) ids.add(next.hover.frameId)
      }
      if (prev.selections !== next.selections) {
        for (const item of prev.selections) ids.add(item.frameId)
        for (const item of next.selections) ids.add(item.frameId)
      }
      ids.forEach(id => listeners.get(id)?.forEach(notify => notify()))
    },
    forFrame(id: string) {
      const read = () => ({
        frame: current.frameById.get(id), tool: current.tool, theme: current.themeInfo[id],
        hover: current.hover?.frameId === id ? current.hover.el : null,
        selected: current.selections.filter(s => s.frameId === id),
      })
      let cached = read()
      let version = revision
      return {
        subscribe(notify: () => void) {
          const group = listeners.get(id) ?? new Set()
          listeners.set(id, group)
          group.add(notify)
          return () => {
            group.delete(notify)
            if (!group.size) listeners.delete(id)
          }
        },
        snapshot() {
          if (version === revision) return cached
          version = revision
          const next = read()
          if (next.frame !== cached.frame || next.tool !== cached.tool || next.theme !== cached.theme ||
            next.hover !== cached.hover || next.selected.length !== cached.selected.length ||
            next.selected.some((s, i) => s !== cached.selected[i])) cached = next
          return cached
        },
      }
    },
  }
}

export const FrameContext = createContext<ReturnType<typeof createFrameStore> | null>(null)

export function useFrameStore(context: Context) {
  const [store] = useState(() => createFrameStore(context))
  useLayoutEffect(() => store.update(context), [store, context])
  return store
}

export function useFrame(id: string) {
  const store = useContext(FrameContext)
  if (!store) throw new Error('Missing FrameContext')
  const { subscribe, snapshot } = useMemo(() => store.forFrame(id), [store, id])
  return { store, ...useSyncExternalStore(subscribe, snapshot) }
}
