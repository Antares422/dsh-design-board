import type { Admit, Handler, HostContext, RejectionStatus, ResponseWriter, Session } from './contracts.ts'
import { isRecord } from './shared/model.ts'
import { createPresetRunner, PARTS } from './shared/presetTool.ts'
import { createContextStore, createContextHandler } from './shared/hiddenContext.ts'
import { buildBoardBinding } from './shared/feedback.ts'
import { boardPathOfDesignFile, createBindingHandler, createSessionDesignBindings, extractToolDesignPath, isDesignBoardSkillRead, sessionBoardPath } from './shared/sessionDesign.ts'
import guide from '../skills/design-board.md'
import appleStyle from '../presets/apple/DESIGN.md'

export const name = 'design-board'
export const inject = ['skills', 'tools', 'webServer', 'connection']

const SOURCE_KIND = 'design-board'

const hiddenMessage = (text: string) => Object.freeze({
  id: globalThis.crypto.randomUUID(),
  role: 'user',
  content: Object.freeze([Object.freeze({ type: 'text', text })]),
  source: Object.freeze({ kind: SOURCE_KIND }),
})

const text = (_args: unknown, value: string) => [{ type: 'text' as const, text: value }]

const isRejectionStatus = (value: unknown): value is RejectionStatus =>
  value === 401 || value === 403 || value === 503

const writeRejection = (res: ResponseWriter, status: RejectionStatus) => {
  res.writeHead(status, { 'Cache-Control': 'no-store' })
  res.end(status === 401 ? 'unauthorized' : status === 503 ? 'authentication unavailable' : 'forbidden')
}

export function apply(ctx: HostContext) {
  const runPreset = createPresetRunner(new URL('./presets/', import.meta.url))
  const store = createContextStore()
  const bindings = createSessionDesignBindings(null)
  const onBind = (sessionId: string, boardPath: string) => store.ensure(sessionId, buildBoardBinding(boardPath))
  const isBlankSession = async (sessionId: string) => {
    const sessions = ctx.get('sessions')
    if (!sessions) return false
    const live = sessions.get?.(sessionId)
    if (live) {
      const projections = ctx.get('sessionProjections')
      const meta = (projections?.getProjections?.(live, ['sessionListMetadata'])
        ?? projections?.cachedSnapshot?.(live))?.values?.sessionListMetadata
      if (typeof meta?.blank === 'boolean') return meta.blank
      if (typeof live.snapshotEvents === 'function') {
        return !live.snapshotEvents().some(e => e?.type === 'turn/start' || e?.type === 'user/message')
      }
      return live.seq === 0
    }
    const persistence = ctx.get('sessionPersistence')
    if (!persistence) return false
    const stored: unknown = await persistence.stat?.(sessionId)
    if (stored === undefined) return true
    if (!isRecord(stored) || !isRecord(stored.header)) return false
    const meta = (ctx.get('sessionProjections')?.getProjectionsFromCache?.(stored.header, ['sessionListMetadata'])
      ?? ctx.get('sessionProjectionCache')?.cachedSnapshot?.(stored.header))?.values?.sessionListMetadata
    return meta?.blank === true
  }
  const claimDesign = (sessionId: string, boardPath: string) => {
    if (!sessionId || !boardPath) return
    const before = bindings.get(sessionId)
    if (bindings.bind(sessionId, boardPath) && !before) onBind(sessionId, bindings.get(sessionId) ?? boardPath)
  }
  const sessionCwd = (session: Session) => {
    const directory = ctx.get('workingDirectory')
    return directory?.host?.(session)?.cwd ?? directory?.get?.(session) ?? session.header?.cwd
  }
  const claimPresentedFiles = (session: Session, files: unknown) => {
    if (!session?.id || session.header?.origin === 'subagent' || bindings.get(session.id) || !Array.isArray(files)) return
    for (const file of files as unknown[]) {
      if (!isRecord(file)) continue
      const boardPath = boardPathOfDesignFile(file?.path, sessionCwd(session))
      if (boardPath) { claimDesign(session.id, boardPath); return }
    }
  }
  const restoreFromSession = (session: Session) => {
    if (!session?.id || session.header?.origin === 'subagent' || bindings.get(session.id) || typeof session.snapshotEvents !== 'function') return
    for (const event of session.snapshotEvents()) {
      if (event?.type === 'deliverables/presented') claimPresentedFiles(session, event.data?.files)
      if (bindings.get(session.id)) return
    }
  }
  // DSH 0.2.3 的 connection.admit 会读取嵌套服务 connection.authentication，需通过动态注入子上下文获取 def-site 代理；
  // 0.2.3 路由层默认已做鉴权，旧版或注入未就绪前则回退到 connection.requestRejection。
  let admit: Admit | undefined
  ctx.inject?.(['connection', 'connection.authentication'], (connectionCtx) => {
    const connection = connectionCtx.get('connection')
    if (typeof connection?.admit === 'function') admit = connection.admit.bind(connection)
    return () => { admit = undefined }
  })
  const withAdmission = (handler: Handler): Handler => (req, res) => {
    const deny = (s: unknown): RejectionStatus | undefined =>
      s === undefined ? undefined : isRejectionStatus(s) ? s : 503
    const fb = () => {
      const conn = ctx.get('connection')
      return typeof conn?.requestRejection === 'function' ? deny(conn.requestRejection(req)) : undefined
    }
    if (admit) {
      let a: unknown
      try { a = admit(req) } catch { return writeRejection(res, 503) }
      if (isRecord(a) && 'rejection' in a) return writeRejection(res, deny(a.rejection) ?? 503)
      if (isRecord(a) && 'peer' in a) return handler(req, res)
      return writeRejection(res, fb() ?? 503)
    }
    const s = fb()
    return s ? writeRejection(res, s) : handler(req, res)
  }
  ctx.effect(() => ctx.get('webServer').register({
    kind: 'exact',
    path: '/dsh-design-board/context',
    handler: withAdmission(createContextHandler(store)),
  }), 'dsh-design-board: hidden context route')
  ctx.effect(() => ctx.get('webServer').register({
    kind: 'exact',
    path: '/dsh-design-board/binding',
    handler: withAdmission(createBindingHandler(bindings, onBind, isBlankSession)),
  }), 'dsh-design-board: session binding route')
  ctx.on('session/event', (session, event) => {
    if (event?.type === 'deliverables/presented') claimPresentedFiles(session, event.data?.files)
  })
  const boardFromContext = (sessionId: string) => {
    const text = store.peek?.(sessionId)
    if (typeof text !== 'string') return undefined
    const m = /<design-board\b[^>]*\bboard="([^"]+)"/.exec(text)
    return m ? boardPathOfDesignFile(m[1]) : undefined
  }
  ctx.on('tools/result', (exec, result) => {
    if (result?.isError || !exec?.agent?.session || exec.agent.session.header?.origin === 'subagent') return
    const sid = exec.agent.session.id
    if (isDesignBoardSkillRead(exec)) {
      if (bindings.get(sid)) return
      const chosen = boardFromContext(sid)
      const target = chosen || sessionBoardPath(sid)
      if (target) claimDesign(sid, target)
      return
    }
    const boardPath = extractToolDesignPath(exec, sessionCwd(exec.agent.session))
    if (boardPath) claimDesign(sid, boardPath)
  })
  // 看板的选择/标注/设计体系在下一步前追加成隐藏消息：聊天里不显示，也不进输入框
  ctx.on('agent/pre-step', async ({ agent, step, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted || agent.session.header.origin === 'subagent') return decision
    restoreFromSession(agent.session)
    if (step === 1 && decision.messages.length === 0) return decision
    const pending = store.take(agent.session.id)
    return pending === undefined ? decision : { ...decision, messages: [...decision.messages, hiddenMessage(pending)] }
  })
  ctx.effect(() => ctx.skills.register({
    name: 'design-board',
    description: '做界面/页面/官网/海报等视觉设计，或用户想对比多个设计方案时先读（默认只出一个方案，用户明确要对比才出多个）：先写 board.json 列出方案并立刻 present，再逐个写自包含 HTML 帧，在右侧「设计画布」并排展示；用户选元素、圈标注的反馈会自动附带给你。',
    content: guide,
    source: 'runtime',
  }), 'dsh-design-board: design-board')
  ctx.effect(() => ctx.skills.register({
    name: 'design-board-apple-style',
    description: 'Apple 风格的设计规范（克制留白、黑白交替章节节奏、SF Pro 字体层级、#0071e3 强调色与组件规则）。做设计且用户没指定风格时默认按需加载，并可配合 design_preset 读取 id:"apple" 的 tokens 与 components。',
    content: appleStyle,
    source: 'runtime',
  }), 'dsh-design-board: design-board-apple-style')
  ctx.effect(() => ctx.tools.register({
    name: 'design_preset',
    description: 'Design Board 内置设计体系库（209 套预设，如 Airbnb、Linear、Apple 风格）。list 列出（可按名称/类别筛选），read 读取某套的 DESIGN.md / tokens.css / components.html / components.manifest.json（部分预设不含可选的 manifest）。用户在看板里选了设计体系或要按某品牌风格做设计时用。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'read'], description: 'list 列出内置设计体系，read 读取某套设计体系内容。' },
        id: { type: 'string', description: 'read 时必填：设计体系 id（如 apple、airbnb、linear）。' },
        part: { type: 'string', enum: Object.keys(PARTS), description: 'read 时读哪一份，默认 design。tokens 是要贴进 <style> 的变量表。' },
        query: { type: 'string', description: 'list 时的筛选词。' },
      },
    },
    output: { schema: { type: 'string' }, render: text },
    execute: (args) => runPreset(args),
  }), 'dsh-design-board: design_preset')
}
