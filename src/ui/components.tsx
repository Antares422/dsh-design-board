import { Component, Fragment, useEffect, useRef, useState } from 'react'
import { BORDER } from './theme.ts'

type BoundaryProps = {children: React.ReactNode; fallback?: React.ReactNode}

/** 看板或子组件异常时自动静默重挂载恢复，不中断画布正常展示。 */
export class ErrorBoundary extends Component<BoundaryProps, {error: unknown; retryKey: number; retried: boolean}> {
  state = { error: null, retryKey: 0, retried: false }

  static getDerivedStateFromError(error: unknown) { return { error } }

  componentDidCatch() {
    if (!this.state.retried) {
      this.setState(s => ({ error: null, retryKey: s.retryKey + 1, retried: true }))
    }
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (this.state.error && prevProps.children !== this.props.children) {
      this.setState({ error: null, retried: false })
    }
  }

  render() {
    if (!this.state.error) {
      return <Fragment key={this.state.retryKey}>{this.props.children}</Fragment>
    }
    return this.props.fallback ?? null
  }
}

/** 按设计宽度渲染整页 HTML 再缩放到容器宽度；ratio 给定时只截取页面顶部（缩略图），否则按页面内容高度。无脚本，只看不交互。 */
export function ScaledFrame({ html, designWidth = 1280, ratio, title }: {html: string; designWidth?: number; ratio?: number; title: string}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [natural, setNatural] = useState(0)
  const [pageBg, setPageBg] = useState('#fff')
  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    setWidth(el.clientWidth)
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // 先用很矮的高度加载再量内容高度，否则页面会被撑到初始高度
  useEffect(() => { setNatural(0); setPageBg('#fff') }, [html])
  const height = ratio ? designWidth * ratio : natural || 100
  const scale = width / designWidth
  return (
    <div ref={box} style={{ position: 'relative', boxSizing: 'border-box', width: '100%', height: height * scale, overflow: 'hidden', borderRadius: 8, border: `1px solid ${BORDER}`, background: pageBg }}>
      {width > 0 && (
        <iframe
          title={title} srcDoc={html} sandbox="allow-same-origin" scrolling="no"
          onLoad={(e) => {
            const doc = e.currentTarget.contentDocument
            if (!ratio) setNatural(doc?.documentElement.scrollHeight || 0)
            // 缩放后的取整缝隙会露出容器底色：取页面自己的底色，深色页就不会有白边
            if (!doc) return
            const css = doc.defaultView?.getComputedStyle.bind(doc.defaultView)
            const bg = css?.(doc.body).backgroundColor
            const root = css?.(doc.documentElement).backgroundColor
            const opaque = (v?: string): v is string => !!v && v !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(v)
            setPageBg(opaque(bg) ? bg : opaque(root) ? root : '#fff')
          }}
          style={{ width: designWidth, height, border: 'none', transformOrigin: '0 0', transform: `scale(${scale})`, pointerEvents: 'none' }}
        />
      )}
    </div>
  )
}
