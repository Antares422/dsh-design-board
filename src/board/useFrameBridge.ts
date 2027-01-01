import type { Ask } from '../canvas/context.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Theme, Reply } from '../shared/model.ts'
import type { View } from './useBoardViewport.ts'

type FrameEvent =
  | {dsb: 'key'; key: string}
  | ({dsb: 'wheel'} & Pick<WheelEvent, 'ctrlKey' | 'shiftKey' | 'deltaX' | 'deltaY' | 'deltaMode' | 'clientX' | 'clientY'>)
  | {dsb: 'pan'; phase: string; screenX: number; screenY: number}
  | {dsb: 'health' | 'layout'; message: string}
  | ({dsb: 'themeinfo'} & Theme)
  | ({dsb: 'probed' | 'listed' | 'snapshot'} & Reply)

export type Bridge = ReturnType<typeof useFrameBridge>
export function useFrameBridge({rf, framesRef, setRuntime, saveViewportRef}: View) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [immersive, setImmersive] = useState<string | null>(null)
  const iframes = useRef(new Map<string, HTMLIFrameElement>())
  const windows = useRef(new WeakMap<Window, string>())
  const bindFrame = useCallback((id: string, el: HTMLIFrameElement | null) => {
    const old = iframes.current.get(id)?.contentWindow
    if (old) windows.current.delete(old)
    if (!el) { iframes.current.delete(id); return }
    iframes.current.set(id, el)
    if (el.contentWindow) windows.current.set(el.contentWindow, id)
  }, [])
  const [themeInfo, setThemeInfo] = useState<Record<string, Theme>>({}) // 帧 id → { dark, supported }
  const immersiveRef = useRef<HTMLIFrameElement>(null) // 全屏 iframe
  const immersiveIdRef = useRef<string | null>(null)
  const escapeRef = useRef(() => {})
  const [immersiveTheme, setImmersiveTheme] = useState<Theme | null>(null)
  const themeChoice = useRef(new Map<string, string>()) // 帧 id → 用户选的 'light' | 'dark'
  const pending = useRef(new Map<number, {win: Window; frameId: string; kind: string; resolve(reply: Reply | null): void}>())
  const seq = useRef(0)
  // 帧 iframe 发来的消息：只认已登记的 iframe（不透明源，不能比对 origin）。
  useEffect(() => {
    let framePan: {sx: number; sy: number; vx: number; vy: number} | null = null
    let wheelSaveTimer: ReturnType<typeof setTimeout> | undefined
    const onMessage = (event: MessageEvent<FrameEvent>) => {
      const d = event.data
      if (!d || !d.dsb) return
      const fromImmersive = !!immersiveRef.current && immersiveRef.current.contentWindow === event.source
      if (!event.source) return
      const frameId = fromImmersive ? immersiveIdRef.current : windows.current.get(event.source as Window)
      if (!frameId) return
      const iframeEl = iframes.current.get(frameId)
      if (!fromImmersive && iframeEl?.contentWindow !== event.source) return
      if (d.dsb === 'key') { if (d.key === 'Escape') escapeRef.current(); return }
      if (d.dsb === 'wheel' && !fromImmersive) {
        const canvasEl = rootRef.current?.querySelector('.react-flow')
        if (!iframeEl || !canvasEl) return
        const ir = iframeEl.getBoundingClientRect()
        const cr = canvasEl.getBoundingClientRect()
        const { x: curVx, y: curVy, zoom: curZoom } = rf.getViewport()
        if (d.ctrlKey) {
          const k = Math.min(2, Math.max(0.1, curZoom * 2 ** (-d.deltaY * (d.deltaMode === 1 ? 0.05 : 0.002) * 10)))
          const px = ir.left + d.clientX * curZoom - cr.left
          const py = ir.top + d.clientY * curZoom - cr.top
          rf.setViewport({ x: px - (px - curVx) * (k / curZoom), y: py - (py - curVy) * (k / curZoom), zoom: k })
        } else {
          rf.setViewport({ x: curVx - (d.shiftKey ? d.deltaY : d.deltaX), y: curVy - (d.shiftKey ? 0 : d.deltaY), zoom: curZoom })
        }
        clearTimeout(wheelSaveTimer)
        wheelSaveTimer = setTimeout(() => saveViewportRef.current?.(null, rf.getViewport()), 150)
        return
      }
      if (d.dsb === 'pan' && !fromImmersive) {
        if (d.phase === 'start') {
          const { x: curVx, y: curVy } = rf.getViewport()
          framePan = { sx: d.screenX, sy: d.screenY, vx: curVx, vy: curVy }
        } else if (d.phase === 'move' && framePan) {
          const { zoom: curZoom } = rf.getViewport()
          rf.setViewport({ x: framePan.vx + (d.screenX - framePan.sx), y: framePan.vy + (d.screenY - framePan.sy), zoom: curZoom })
        } else if (d.phase === 'end' && framePan) {
          framePan = null
          saveViewportRef.current?.(null, rf.getViewport())
        }
        return
      }
      if (d.dsb === 'health' || d.dsb === 'layout') {
        const url = framesRef.current.find(f => f.id === frameId)?.url
        if (!url) return
        const code = d.dsb === 'layout' ? 'layout-overflow' : 'runtime-error'
        const message = d.dsb === 'layout'
          ? String(d.message)
          : `页面脚本在加载时报错：${String(d.message).replace(/[.。]+$/, '')}。请修好；沙箱里访问 localStorage / sessionStorage / cookie 会抛错，要用就包 try/catch。`
        setRuntime(prev => {
          const old = prev[frameId]?.url === url ? prev[frameId].issues : []
          if (old.length >= 3 || old.some(i => i.code === code && i.message === message)) return prev
          return { ...prev, [frameId]: { url, issues: [...old, { code, message }] } }
        })
        return
      }
      if (d.dsb === 'themeinfo') {
        const info = { dark: d.dark, supported: d.supported }
        if (fromImmersive) setImmersiveTheme(info)
        else setThemeInfo(prev => ({ ...prev, [frameId]: info }))
        // 帧重载或刚打开全屏时页面回到默认主题：把用户选过的主题再发一次
        const choice = themeChoice.current.get(frameId)
        if (choice && d.supported && (choice === 'dark') !== d.dark) (event.source as Window).postMessage({ dsb: 'theme', mode: choice }, '*')
        return
      }
      if (d.dsb !== 'probed' && d.dsb !== 'listed' && d.dsb !== 'snapshot') return
      const request = pending.current.get(d.id)
      if (request && request.win === event.source && request.frameId === frameId && request.kind === d.dsb) {
        pending.current.delete(d.id)
        request.resolve(d)
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      cancelHover()
      clearTimeout(wheelSaveTimer)
      for (const request of pending.current.values()) request.resolve(null)
      pending.current.clear()
      window.removeEventListener('message', onMessage)
    }
  }, [])

  const ask = useCallback<Ask>((frameId, message, timeout = 1500, win = iframes.current.get(frameId)?.contentWindow) => new Promise<Reply | null>((resolve) => {
    if (!win) { resolve(null); return }
    const id = ++seq.current
    const timer = setTimeout(() => { pending.current.delete(id); resolve(null) }, timeout)
    const kind = { probe: 'probed', list: 'listed', snapshot: 'snapshot' }[message.dsb]
    pending.current.set(id, { win, frameId, kind, resolve: (reply) => { clearTimeout(timer); resolve(reply) } })
    win.postMessage({ ...message, id }, '*')
  }), [])

  const hoverFrame = useRef<number | null>(null)
  const hoverSeq = useRef(0)
  const cancelHover = useCallback(() => {
    hoverSeq.current++
    if (hoverFrame.current !== null) cancelAnimationFrame(hoverFrame.current)
    hoverFrame.current = null
  }, [])
  const probeHover = useCallback((frameId: string, x: number, y: number, receive: (reply: Reply | null) => void) => {
    cancelHover()
    const token = hoverSeq.current
    hoverFrame.current = requestAnimationFrame(async () => {
      hoverFrame.current = null
      const reply = await ask(frameId, { dsb: 'probe', x, y })
      if (token === hoverSeq.current) receive(reply)
    })
  }, [ask, cancelHover])

  const toggleTheme = useCallback((frameId: string) => {
    const win = iframes.current.get(frameId)?.contentWindow
    const info = themeInfo[frameId]
    if (!win || !info || !info.supported) return
    const mode = info.dark ? 'light' : 'dark'
    themeChoice.current.set(frameId, mode)
    win.postMessage({ dsb: 'theme', mode }, '*')
  }, [themeInfo])

  immersiveIdRef.current = immersive
  useEffect(() => { setImmersiveTheme(null) }, [immersive])

  // 全屏页和画布里的同一帧一起切换，两边保持一致
  const toggleImmersiveTheme = () => {
    if (!immersive || !immersiveTheme || !immersiveTheme.supported) return
    const mode = immersiveTheme.dark ? 'light' : 'dark'
    themeChoice.current.set(immersive, mode)
    immersiveRef.current?.contentWindow?.postMessage({ dsb: 'theme', mode }, '*')
    iframes.current.get(immersive)?.contentWindow?.postMessage({ dsb: 'theme', mode }, '*')
  }

  return { rootRef, immersive, setImmersive, iframes, bindFrame, probeHover, cancelHover, themeInfo, toggleTheme, immersiveRef,
    escapeRef, immersiveTheme, toggleImmersiveTheme, ask }
}
