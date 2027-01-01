export interface Frame {
  id: string
  title: string
  file: string
  width?: number
  height?: number
  page?: string
  auto?: boolean
}

export interface Page { id: string; name: string }
export interface Preset { id?: string; name?: string; version?: string }
export interface Manifest {
  title: string
  source?: string
  version?: string
  status?: string
  updatedAt?: string
  preset?: Preset
  previous?: { version?: string; source?: string }
  frames: Frame[]
  pages: Page[]
  notes: { id: string; text: string; kind: 'sticky' | 'title'; page?: string; x: number; y: number }[]
}

export interface Selection {
  frameId: string
  failed?: boolean
  selector?: string
  tag?: string
  text?: string
  via?: string
}

export interface Annotation {
  frameId?: string | null
  type: string
  covers?: { selector: string; text?: string }[]
  stale?: boolean
  note?: string
}

export interface RejectedFrame extends Frame {
  issues: { code: string; message: string }[]
}

export interface Feedback {
  board?: string | null
  frames?: Frame[]
  selections?: Selection[]
  annotations?: Annotation[]
  note?: string
  rejected?: RejectedFrame[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export type Mark = Annotation & { id: string } & (
  | ({ type: 'text' } & Point)
  | ({ type: 'rect' } & Rect)
  | { type: 'pen'; points: Point[] }
)

export type Issue = RejectedFrame['issues'][number]
export interface LoadedFrame extends Frame {
  html?: string
  url?: string
  error?: string
  issues?: Issue[]
  pendingReason?: string
}
export type Runtime = Record<string, {url: string; issues: Issue[]}>
export type Theme = {dark: boolean; supported: boolean}
export type Tool = 'select' | 'hand' | 'text' | 'eraser' | 'play'
export type ElementInfo = {selector: string; tag: string; text: string; rect: Rect}
export type Listed = ElementInfo & {id: string; parent: string | null}
export type Picked = Selection & ElementInfo & {key: string}
export type Hover = {frameId: string; el: ElementInfo}
export type Reply = {id: number; el?: ElementInfo; els?: Listed[]; html?: string}
