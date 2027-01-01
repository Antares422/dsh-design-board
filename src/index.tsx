import type { ClientContext, Face, LiveSession, Files } from './contracts.ts'
import { isRecord } from './shared/model.ts'
import { Board } from './board/Board.tsx'
import { Icon } from './ui/icons.tsx'
import { buildBoardBinding } from './shared/feedback.ts'
import { composeContext } from './shared/hiddenContext.ts'
import { fileAddress, pathOfAddress, workspaceLocation } from './shared/paths.ts'
import { createSessionDesignBindings } from './shared/sessionDesign.ts'

type Part = 'board' | 'feedback' | 'preset'
/**
 * Design Board（浏览器半）：右侧栏按文件名 board.json 接管，画布见 Board.tsx。
 * 每个会话只建一次绑定：函数引用要稳定，否则正文的 effect 每次渲染都重跑。
 */

const TAB_ID = 'dsh-design-board'
const TAB_ID_KIND = 'design-board'
const BINDING_POLL_MS = 1500

export default {
  inject: ['slots', 'sidebarRight', 'sidebarRightTabs', 'remote', 'remote.workspaceFiles'],
  apply(ctx: ClientContext) {
    const bound = new Map<string, Face>()
    const designBindings = createSessionDesignBindings()
    // 选择/标注/设计体系/绑定目录推给宿主，由宿主作为隐藏上下文注入；不碰输入框
    type Queue = { parts: Partial<Record<Part, string>>; confirmed: string; dirty: boolean; tail: Promise<void> }
    const queues = new Map<string, Queue>()
    const pushContext = (sessionId: string, key: Part, block: string) => {
      const queue: Queue = queues.get(sessionId) ?? { parts: {}, confirmed: '', dirty: false, tail: Promise.resolve() }
      queues.set(sessionId, queue)
      queue.parts[key] = block
      // A detached board must never leave feedback from the previous directory.
      if (key === 'board' && !block) queue.parts.feedback = ''
      const text = composeContext(queue.parts)
      queue.tail = queue.tail.then(async () => {
        if (!queue.dirty && queue.confirmed === text) return
        queue.dirty = true
        try {
          const res = await fetch('/dsh-design-board/context', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, text }),
          })
          if (res.ok) {
            queue.confirmed = text
            queue.dirty = false
          }
        } catch { /* Keep dirty so the next identical update retries. */ }
      })
      return queue.tail
    }
    const syncBindingToServer = (sessionId: string, boardPath: string) => fetch('/dsh-design-board/binding', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, boardPath }),
    }).catch(() => {})
    const getSessions = () => {
      try { return ctx.get?.('sessions') ?? ctx.sessions } catch { return undefined }
    }
    const sessionState = (sessionId: string) => {
      const list = getSessions()?.list?.getSnapshot?.()
      if (!list) return 'active'
      const row = list.byId?.[sessionId]
      if (row) return row.blank ? 'blank' : 'active'
      return list.phase === 'ready' ? 'active' : 'settling'
    }
    const isKnownBlank = (sessionId: string) => sessionState(sessionId) === 'blank'
    const canBindSession = (sessionId: string) => sessionState(sessionId) === 'active'
    const clearSessionDesign = (sessionId: string) => {
      const had = designBindings.clear(sessionId)
      if (had) pushContext(sessionId, 'board', '')
      return had
    }
    const commitSessionDesign = (sessionId: string, path: string) => {
      if (!canBindSession(sessionId)) return false
      const accepted = designBindings.bind(sessionId, path)
      const current = designBindings.get(sessionId)
      if (current) {
        pushContext(sessionId, 'board', buildBoardBinding(current))
        syncBindingToServer(sessionId, current)
      }
      return accepted
    }
    // 0.4 的 Cordis 会将 inject 中的旧点号键规范化。0.2/0.3 只提供点号键。
    const usesLocations = !!ctx.get?.('remote:workspaceFiles')
    const openSession = (sessionId: string) => usesLocations ? getSessions()?.binding?.(sessionId)?.session : undefined
    const projection = <K extends "workingDirectory" | "workingDirectoryHost",>(session: LiveSession | undefined, key: K) => session?.projections?.faceOf?.(key)?.getSnapshot?.()
    const executionHost = (sessionId: string) => projection(openSession(sessionId), 'workingDirectoryHost')
    const bindSession = (sessionId: string) => {
      let face = bound.get(sessionId)
      if (!face) {
        const filesForHost = (hostId?: string): Files => {
          const location = (path: string) => {
            if (!usesLocations) return path
            const session = openSession(sessionId)
            const host = projection(session, 'workingDirectoryHost')
            const row = getSessions()?.list?.getSnapshot?.()?.byId?.[sessionId]
            const cwd = host?.cwd ?? projection(session, 'workingDirectory')
              ?? row?.projectionValues?.workingDirectory ?? session?.getSnapshot?.()?.cwd ?? row?.cwd
            if (hostId && hostId !== host?.id) throw new Error('设计文件不在当前执行主机')
            return workspaceLocation(path, cwd, host?.id)
          }
          return {
            list: async (path, signal) => ctx.remote.workspaceFiles.list(sessionId, location(path), signal),
            readBytes: async (path, signal) => ctx.remote.workspaceFiles.readBytes(sessionId, location(path), {}, signal),
            watchDir: (path, signal) => {
              let target
              try { target = location(path) } catch { return }
              // 远程执行主机不支持 changes，沿用 useFrames 的轮询。
              if (typeof target === "string" || !target.hostId) return ctx.remote.workspaceFiles.changes(sessionId, target, signal)
            },
          }
        }
        face = {
          sessionId,
          filesForHost,
          ...filesForHost(),
          executionHostId: () => executionHost(sessionId)?.id,
          syncBoard: (block) => pushContext(sessionId, 'board', block),
          syncFeedback: (block) => pushContext(sessionId, 'feedback', block),
          syncPreset: (block) => pushContext(sessionId, 'preset', block),
          getDesignPath: () => designBindings.get(sessionId),
          bindDesign: path => commitSessionDesign(sessionId, path),
          clearDesign: () => clearSessionDesign(sessionId),
          isBlankSession: () => isKnownBlank(sessionId),
          subscribeDesign: listener => designBindings.subscribe(sessionId, listener),
        }
        bound.set(sessionId, face)
      }
      return face
    }

    // 同步当前屏幕会话的权威绑定：若 Agent 在本会话产出/present 了设计目录，自动锁定并展开看板；新会话不执行锁定
    ctx.effect(() => {
      const mounted = ctx.sidebarRight?.mounted
      if (!mounted) return undefined
      let stop: (() => void) | undefined
      let watchedState: string | undefined
      const watch = () => {
        stop?.()
        const sessionId = mounted.getSnapshot()
        watchedState = sessionId ? sessionState(sessionId) : undefined
        if (!sessionId || watchedState === 'settling') { stop = undefined; return }
        if (watchedState === 'blank') {
          clearSessionDesign(sessionId)
          stop = undefined
          return
        }
        const existing = designBindings.get(sessionId)
        if (existing) {
          pushContext(sessionId, 'board', buildBoardBinding(existing))
          syncBindingToServer(sessionId, existing)
          stop = undefined
          return
        }
        const controller = new AbortController()
        let timer: ReturnType<typeof setInterval>
        let unsub: (() => void) | undefined
        const cleanup = () => {
          controller.abort()
          clearInterval(timer)
          unsub?.()
        }
        unsub = designBindings.subscribe(sessionId, () => cleanup())
        let polling = false
        const tick = async () => {
          if (polling || controller.signal.aborted || designBindings.get(sessionId)) return
          if (isKnownBlank(sessionId)) { clearSessionDesign(sessionId); cleanup(); return }
          polling = true
          try {
            const res = await fetch(`/dsh-design-board/binding?sessionId=${encodeURIComponent(sessionId)}`, {
              credentials: 'same-origin',
              signal: controller.signal,
            })
            if (!res.ok || controller.signal.aborted) return
            const data: unknown = await res.json()
            if (!isRecord(data) || typeof data.boardPath !== "string" || !data.boardPath || controller.signal.aborted || isKnownBlank(sessionId)) return
            if (!designBindings.bind(sessionId, data.boardPath)) return
            pushContext(sessionId, 'board', buildBoardBinding(data.boardPath))
            const hasDesignTab = (ctx.sidebarRight.tabsIn?.(sessionId) || []).some(t => t.kind === TAB_ID_KIND)
            if (!hasDesignTab) {
              ctx.sidebarRight.openResource(fileAddress(sessionId, data.boardPath, executionHost(sessionId)?.id), { kind: TAB_ID_KIND })
            }
            cleanup()
          } catch { /* 下一轮重试 */ } finally { polling = false }
        }
        tick()
        timer = setInterval(tick, BINDING_POLL_MS)
        stop = cleanup
      }
      watch()
      const unsubscribe = mounted.subscribe(watch)
      const unsubscribeSessions = getSessions()?.list?.subscribe?.(() => {
        const sessionId = mounted.getSnapshot()
        if (sessionId && sessionState(sessionId) !== watchedState) watch()
      })
      return () => { unsubscribe(); unsubscribeSessions?.(); stop?.() }
    }, 'dsh-design-board: sync session design binding')

    ctx.effect(() => ctx.sidebarRightTabs.register({
      id: TAB_ID,
      kind: 'design-board',
      patterns: ['board.json'],
      priority: 'extension',
      canOpen: (address) => pathOfAddress(address) !== undefined,
      title: () => '设计画布',
      guide: [{
        id: 'board',
        order: 120,
        title: () => '设计画布',
        description: () => '预览、对比与标注设计稿',
        icon: (props) => <Icon name="palette" size={props.size || 16} />,
      }],
    }), 'dsh-design-board: tab type')

    ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: TAB_ID,
      inject: (sessionId: string) => bindSession(sessionId),
    }, Board)), 'dsh-design-board: tab content')
  },
}
