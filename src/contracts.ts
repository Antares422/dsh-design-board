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
