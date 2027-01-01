import { createContext, useContext } from 'react'
import type { useBoardSelection, SelectionState } from '../board/useBoardSelection.ts'
import type { View } from '../board/useBoardViewport.ts'
import type { Bridge } from '../board/useFrameBridge.ts'
import type { BoardExport } from '../board/useBoardExport.ts'
import type { Point, Reply } from '../shared/model.ts'

type Message = {dsb: 'list' | 'snapshot'} | ({dsb: 'probe'} & Point)
export type Ask = (id: string, message: Message, timeout?: number, win?: Window | null) => Promise<Reply | null>
type Context = Pick<View, 'frames' | 'frameById' | 'sizeOf'>
  & Pick<Bridge, 'iframes' | 'themeInfo' | 'toggleTheme' | 'setImmersive'>
  & Pick<BoardExport, 'download' | 'exportFrame'>
  & Pick<SelectionState, 'tool' | 'hover' | 'selections' | 'annotations' | 'editing' | 'setEditing'>
  & Omit<ReturnType<typeof useBoardSelection>, 'boxOf'>

export const BoardContext = createContext<Context | null>(null)
export function useBoard() {
  const board = useContext(BoardContext)
  if (!board) throw new Error('Missing BoardContext')
  return board
}
