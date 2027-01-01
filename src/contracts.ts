export interface StorageAdapter {
  getItem(key: string): unknown
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

export type Binding =
  | { kind: 'missing' }
  | { kind: 'unknown' }
  | { kind: 'cleared' }
  | { kind: 'bound'; boardPath: string }

export interface RequestStream extends AsyncIterable<unknown> {
  method?: string
  url?: string
}
export interface ResponseWriter {
  writeHead(status: number, headers?: Record<string, string>): void
  end(body?: string): void
}
export type Handler = (req: RequestStream, res: ResponseWriter) => void | Promise<void>
export type RejectionStatus = 401 | 403 | 503
export type Admit = (request: RequestStream) => { rejection: RejectionStatus } | { peer: unknown }

interface SessionEvent {
  type: string
  data?: { files?: unknown }
}
export interface Session {
  id: string
  header: { cwd?: string; origin?: string }
  snapshotEvents?(): SessionEvent[]
  seq?: number
}
export interface ToolExecution {
  name: string
  arguments: unknown
  agent?: { session?: Session }
}
export interface PresetArgs {
  action: 'list' | 'read'
  id?: string
  part?: string
  query?: string
}
interface Snapshot {
  values?: { sessionListMetadata?: { blank?: boolean } }
}
type Dispose = () => void
interface Services {
  connection?: {
    admit?: Admit
    requestRejection?(request: RequestStream): number | undefined
  }
  webServer: { register(route: { kind: 'exact'; path: string; handler: Handler }): Dispose }
  sessions?: { get?(id: string): Session | undefined }
  workingDirectory?: {
    host?(session: Session): { cwd?: string } | undefined
    get?(session: Session): string | undefined
  }
  sessionProjections?: {
    getProjections?(session: Session, keys: string[]): Snapshot | undefined
    cachedSnapshot?(session: Session): Snapshot | undefined
    getProjectionsFromCache?(header: unknown, keys: string[]): Snapshot | undefined
  }
  sessionPersistence?: { stat?(id: string): Promise<{ header: unknown } | undefined> }
  sessionProjectionCache?: { cachedSnapshot?(header: unknown): Snapshot | undefined }
}

interface Step {
  agent: { session: Session }
  step: number
  signal: { aborted: boolean }
}
type Decision = { kind: 'reject' } | { kind: 'enter'; messages: readonly unknown[] }
export interface HostContext {
  get<K extends keyof Services>(key: K): Services[K]
  inject?(names: string[], setup: (ctx: Pick<HostContext, 'get'>) => Dispose): Dispose
  effect(setup: () => Dispose, label: string): void
  on(event: 'session/event', listener: (session: Session, event: SessionEvent) => void): void
  on(event: 'tools/result', listener: (exec: ToolExecution, result?: { isError?: boolean }) => void): void
  on(event: 'agent/pre-step', listener: (step: Step, next: () => Promise<Decision>) => Promise<Decision>): void
  skills: { register(skill: { name: string; description: string; content: string; source: 'runtime' }): Dispose }
  tools: {
    register(tool: {
      name: string
      description: string
      parameters: Record<string, unknown>
      output: { schema: { type: 'string' }; render(args: unknown, value: string): { type: 'text'; text: string }[] }
      execute(args: unknown): Promise<string>
    }): Dispose
  }
}

export interface Entry { name: string; type: string; modifiedAt?: number; updatedAt?: number }
type Result<T> = Promise<{ok: true; value: T} | {ok: false; error: {message?: string; code?: string}}>
type Listing = Result<{entries: Entry[]}>
type Bytes = Result<{data: Blob | Uint8Array}>
type Changes = AsyncIterable<{kind: string}> | undefined
export interface Files {
  list(path: string, signal?: AbortSignal): Listing
  readBytes(path: string, signal?: AbortSignal): Bytes
  watchDir(path: string, signal: AbortSignal): Changes
}
interface Sync {
  sessionId: string
  syncBoard(text: string): void
  syncFeedback(text: string): void
  syncPreset(text: string): void
}
export interface BoardInput extends Files, Sync {
  boardPath: string | null
  isBound: boolean
  onBack?: () => void
  onCommitBind?: () => boolean
}
export interface Face extends Files, Sync {
  filesForHost(host?: string): Files
  executionHostId(): string | undefined
  getDesignPath(): string | undefined
  bindDesign(path: string): boolean
  clearDesign(): void
  isBlankSession(): boolean
  subscribeDesign(listener: () => void): Dispose
}
type Row = { blank?: boolean; cwd?: string; openState?: string; projectionValues?: {workingDirectory?: string} }
type Rows = { phase?: string; byId?: Record<string, Row> }
export interface BoardProps extends Face {
  useSession?<T>(select: (session: Row) => T): T
  useSessions?<T>(select: (list: Rows) => T): T
  useTabInfo(): {tab: {contentId?: string; actions: {
    openResource(url: string, options: {replaceTab: boolean}): void
    openTab?(kind: string, options: {replaceTab: boolean}): void
  }}}
}
type Location = string | {path: string; hostId?: string}
type Store<T> = { getSnapshot(): T; subscribe(listener: () => void): Dispose }
interface Projections { workingDirectory: string; workingDirectoryHost: {cwd?: string; id?: string} }
export interface LiveSession {
  getSnapshot?(): Row
  projections?: {faceOf<K extends keyof Projections>(key: K): Store<Projections[K]> | undefined}
}
interface Sessions { list?: Store<Rows>; binding?(id: string): {session?: LiveSession} }
export interface ClientContext {
  get?(key: 'sessions'): Sessions | undefined
  get?(key: 'remote:workspaceFiles'): unknown
  sessions?: Sessions
  remote: {workspaceFiles: {
    list(id: string, path: Location, signal?: AbortSignal): Listing
    readBytes(id: string, path: Location, options: object, signal?: AbortSignal): Bytes
    changes(id: string, path: Location, signal: AbortSignal): Changes
  }}
  effect(setup: () => Dispose | undefined, label: string): void
  sidebarRight: {
    mounted?: Store<string | undefined>
    tabsIn?(id: string): {kind: string}[]
    openResource(url: string, options: {kind: string}): void
  }
  sidebarRightTabs: {register(tab: {
    id: string; kind: string; patterns: string[]; priority: string; canOpen(address: string): boolean
    title(): string; guide: {id: string; order: number; title(): string; description(): string; icon(props: {size?: number}): unknown}[]
  }): Dispose}
  slots: {
    inject(name: string, setup: () => Dispose): Dispose
    register(slot: {name: string; key: string; inject(id: string): Face}, component: (props: BoardProps) => unknown): Dispose
  }
}
