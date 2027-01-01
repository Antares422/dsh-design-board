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
  const [themeInfo, setThemeInfo] = useState<Record<string, Theme>>({}) // 帧 id → { dark, supported }
  const immersiveRef = useRef<HTMLIFrameElement>(null) // 全屏 iframe
  const immersiveIdRef = useRef<string | null>(null)
  const escapeRef = useRef(() => {})
  const [immersiveTheme, setImmersiveTheme] = useState<Theme | null>(null)
  const themeChoice = useRef(new Map<string, string>()) // 帧 id → 用户选的 'light' | 'dark'
  const pending = useRef(new Map<number, {win: Window; resolve(reply: Reply): void}>())
  const seq = useRef(0)
  // 帧 iframe 发来的消息：只认已登记的 iframe（不透明源，不能比对 origin）。
  useEffect(() => {
    let framePan: {sx: number; sy: number; vx: number; vy: number} | null = null
    let wheelSaveTimer: ReturnType<typeof setTimeout> | undefined
    const onMessage = (event: MessageEvent<FrameEvent>) => {
      const d = event.data
      if (!d || !d.dsb) return
      const fromImmersive = !!immersiveRef.current && immersiveRef.current.contentWindow === event.source
      const known = fromImmersive ? undefined : [...iframes.current.entries()].find(([, el]) => el.contentWindow === event.source)
      if (!event.source || (!known && !fromImmersive)) return
      const frameId = fromImmersive ? immersiveIdRef.current : known?.[0]
      if (!frameId) return
      if (d.dsb === 'key') { if (d.key === 'Escape') escapeRef.current(); return }
      if (d.dsb === 'wheel' && !fromImmersive) {
        const iframeEl = known?.[1]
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
      if (request && request.win === event.source) {
        pending.current.delete(d.id)
        request.resolve(d)
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      clearTimeout(wheelSaveTimer)
      window.removeEventListener('message', onMessage)
    }
  }, [])

  const ask = useCallback<Ask>((frameId, message, timeout = 1500, win = iframes.current.get(frameId)?.contentWindow) => new Promise<Reply | null>((resolve) => {
    if (!win) { resolve(null); return }
    const id = ++seq.current
    const timer = setTimeout(() => { pending.current.delete(id); resolve(null) }, timeout)
    pending.current.set(id, { win, resolve: (reply) => { clearTimeout(timer); resolve(reply) } })
    win.postMessage({ ...message, id }, '*')
  }), [])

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

  return { rootRef, immersive, setImmersive, iframes, themeInfo, toggleTheme, immersiveRef,
    escapeRef, immersiveTheme, toggleImmersiveTheme, ask }
}
