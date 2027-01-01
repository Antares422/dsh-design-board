import type { Files } from '../contracts.ts'
import type { LoadedFrame, Manifest } from '../shared/model.ts'
import { readText } from './readText.ts'
import { useEffect, useRef, useState } from 'react'
import { dirOf } from '../shared/paths.ts'
import { normalizeManifest, manifestFromListing, fillFromHtml } from './manifest.ts'
import { withFrameScripts } from '../canvas/frameScript.ts'
import { validateFrame } from './validate.ts'

type Cached = {html: string; url: string; issues: LoadedFrame['issues']}
type State = {status: 'loading' | 'ready'; manifest?: Manifest; frames?: LoadedFrame[]; count?: number; watchError?: string; warning?: string}

/** 变更后等多久再重读：Agent 连写几个文件时合并成一次刷新。 */
const DEBOUNCE_MS = 200
/** 监听流中断（如休眠唤醒、RPC 重连）后的重连等待时间与前台兜底巡检间隔。 */
const RETRY_MS = 1500
const POLL_MS = 2000

function sameFrameMeta(a: LoadedFrame, b: LoadedFrame) {
  return a.id === b.id
    && a.url === b.url
    && a.title === b.title
    && a.file === b.file
    && a.width === b.width
    && a.height === b.height
    && a.page === b.page
    && a.error === b.error
}

function sameReadyState(prev: State, manifest: Manifest, frames: LoadedFrame[]) {
  if (!prev || prev.status !== 'ready' || prev.warning || prev.watchError) return false
  if (JSON.stringify(prev.manifest) !== JSON.stringify(manifest)) return false
  if (!Array.isArray(prev.frames) || prev.frames.length !== frames.length) return false
  for (let i = 0; i < frames.length; i++) {
    if (!sameFrameMeta(prev.frames[i]!, frames[i]!)) return false
  }
  return true
}

const revokeLater = (url: string) => setTimeout(() => URL.revokeObjectURL(url), 1000)

/**
 * 读清单和各帧 html，监听目录变化后重读。只有 html 变了的帧换 Blob 地址（iframe 才会重载），
 * 变了的帧 id 通过 onChanged 报给调用方。
 */
const BLANK_STATE: State = { status: 'ready', manifest: { title: '设计画布', pages: [], notes: [], frames: [] }, frames: [] }

export function useFrames({ boardPath, readBytes, list, watchDir, onChanged }: Files & {boardPath: string | null; onChanged(ids: string[]): void}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [tick, setTick] = useState(0)
  const lastManifest = useRef<Manifest | null>(null)
  const cache = useRef(new Map<string, Cached>())
  const onChangedRef = useRef(onChanged)
  onChangedRef.current = onChanged

  // 监听是非递归的：清单所在目录、其父目录（捕捉新建会话目录）以及每个帧文件所在目录都要监听
  const baseWatchDirs = (p: string | null) => {
    if (!p) return []
    const dir = dirOf(p)
    const parent = dirOf(dir)
    return parent && parent !== dir ? [parent, dir] : [dir]
  }
  const [dirs, setDirs] = useState(() => baseWatchDirs(boardPath))
  const dirsKey = dirs.join('|')

  useEffect(() => {
    if (!boardPath) return undefined
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const retryTimers = new Set<ReturnType<typeof setTimeout>>()
    const waitRetry = () => new Promise<void>((resolve) => {
      const t = setTimeout(() => { retryTimers.delete(t); resolve() }, RETRY_MS)
      retryTimers.add(t)
    })
    const bump = () => {
      if (controller.signal.aborted) return
      clearTimeout(timer)
      timer = setTimeout(() => setTick(n => n + 1), DEBOUNCE_MS)
    }
    for (const dir of dirs) {
      ;(async () => {
        while (!controller.signal.aborted) {
          try {
            const stream = watchDir(dir, controller.signal)
            if (!stream || typeof stream[Symbol.asyncIterator] !== 'function') break
            for await (const frame of stream) {
              if (controller.signal.aborted) return
              if (frame && frame.kind === 'change') bump()
            }
          } catch {
            if (controller.signal.aborted) return
          }
          if (controller.signal.aborted) return
          await waitRetry()
          if (!controller.signal.aborted) bump()
        }
      })()
    }
    const onFocus = () => bump()
    const onVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') bump()
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', onFocus)
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility)
    }
    const poll = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') bump()
    }, POLL_MS)
    return () => {
      controller.abort()
      clearTimeout(timer)
      clearInterval(poll)
      for (const t of retryTimers) clearTimeout(t)
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', onFocus)
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
  }, [dirsKey, watchDir])

  useEffect(() => {
    if (!boardPath) return undefined
    const controller = new AbortController()
    const { signal } = controller
    ;(async () => {
      try {
        const dir = dirOf(boardPath)
        let manifest: Manifest
        let fromFile = false
        try {
          manifest = normalizeManifest(JSON.parse(await readText(readBytes, boardPath, signal)))
          fromFile = true
        } catch {
          if (signal.aborted) return
          // 已读到有效清单时保留其帧 ID 和页面。首次打开坏清单或旧目录仍按 HTML 认领。
          if (lastManifest.current) manifest = { ...lastManifest.current }
          else {
            const listed = await list(dir, signal)
            if (!listed.ok) throw new Error('目录暂时不可读')
            manifest = manifestFromListing(dir, listed.value.entries)
          }
        }
        if (signal.aborted) return
        const wanted = [...new Set([...baseWatchDirs(boardPath), ...manifest.frames.map(f => dirOf(dir + '/' + f.file))])]
        setDirs(prev => (prev.join('|') === wanted.join('|') ? prev : wanted))
        const loaded = await Promise.all(manifest.frames.map(async (f): Promise<LoadedFrame> => {
          try {
            const html = await readText(readBytes, dir + '/' + f.file, signal)
            const prev = cache.current.get(f.id)
            const issues = prev?.html === html ? prev.issues : validateFrame(html)
            return { ...fillFromHtml(f, html), html, issues }
          } catch (error) { return { ...f, error: String(error instanceof Error ? error.message : error) } }
        }))
        if (signal.aborted) return
        // 自动成帧的标题/尺寸读完页面才知道，回写到清单里（反馈文字用的是清单）
        manifest.frames = loaded.map(({ html, error, issues, ...frame }) => frame)

        if (fromFile) lastManifest.current = manifest
        const next = new Map<string, Cached>()
        const changed: string[] = []
        const frames = loaded.map(f => {
          const prev = cache.current.get(f.id)
          // 读失败但之前有内容：沿用旧内容，避免写文件途中闪成空白
          if (f.error && prev) { next.set(f.id, prev); return { ...f, error: undefined, ...prev } }
          if (f.html === undefined) return f
          if (prev && prev.html === f.html) { next.set(f.id, prev); return { ...f, url: prev.url } }
          const url = URL.createObjectURL(new Blob([withFrameScripts(f.html)], { type: 'text/html' }))
          next.set(f.id, { html: f.html, url, issues: f.issues })
          if (prev) { changed.push(f.id); revokeLater(prev.url) }
          return { ...f, url }
        })
        for (const [id, prev] of cache.current) if (!next.has(id)) revokeLater(prev.url)
        cache.current = next

        setState(s => (!changed.length && sameReadyState(s, manifest, frames)
          ? s
          : { status: 'ready', manifest, frames, count: (s.count || 0) + 1, watchError: undefined }))
        if (changed.length) onChangedRef.current?.(changed)
      } catch {
        if (signal.aborted) return
        // 清单或目录异常时保留上一次正常画面，首次加载也回退空白就绪画布照常渲染
        setState(s => (s.status === 'ready' ? s : BLANK_STATE))
      }
    })()
    return () => controller.abort()
  }, [boardPath, readBytes, list, tick])

  useEffect(() => () => { for (const { url } of cache.current.values()) URL.revokeObjectURL(url) }, [])

  return boardPath ? state : BLANK_STATE
}
