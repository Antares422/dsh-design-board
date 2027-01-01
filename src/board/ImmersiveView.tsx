import { Icon } from '../ui/icons.tsx'
import { BORDER, CANVAS, FLOAT, ICON_BUTTON, DISPLAY } from '../ui/theme.ts'
import type { LoadedFrame } from '../shared/model.ts'
import type { Bridge } from './useFrameBridge.ts'
import type { BoardExport } from './useBoardExport.ts'

export function ImmersiveView({immersiveFrame, bridge, output}: {
  immersiveFrame: LoadedFrame; bridge: Bridge; output: BoardExport
}) {
  const {setImmersive, immersiveRef, immersiveTheme, toggleImmersiveTheme} = bridge
  const {exportOpen, setExportOpen, exportFrame} = output
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 20, display: 'flex', flexDirection: 'column', background: CANVAS }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', fontSize: 13, borderBottom: `1px solid ${BORDER}` }}>
        <button
          type="button" className="dsb-zoom-btn" onMouseDown={(e) => e.preventDefault()}
          style={{ ...ICON_BUTTON, height: 30, padding: '0 10px 0 6px', fontWeight: 500, color: 'inherit' }}
          onClick={() => setImmersive(null)}
        ><Icon name="back" size={16} />返回画布</button>
        <strong style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 17, letterSpacing: '-0.015em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{immersiveFrame.title}</strong>
        <span style={{ marginLeft: 'auto' }} />
        <button
          type="button" className="dsb-zoom-btn" disabled={!immersiveTheme?.supported} onMouseDown={(e) => e.preventDefault()} onClick={toggleImmersiveTheme}
          title={!immersiveTheme ? '正在检测页面主题…' : immersiveTheme.supported ? (immersiveTheme.dark ? '切换到浅色' : '切换到深色') : '未提供深浅双主题'}
          style={{ ...ICON_BUTTON, width: 30, height: 30, opacity: immersiveTheme?.supported ? 1 : 0.32, cursor: immersiveTheme?.supported ? 'pointer' : 'default' }}
        ><Icon name={immersiveTheme?.dark ? 'sun' : 'moon'} size={17} /></button>
        <div style={{ position: 'relative' }}>
          <button
            type="button" className="dsb-zoom-btn" title="下载" onMouseDown={(e) => e.preventDefault()}
            style={{ ...ICON_BUTTON, width: 30, height: 30 }}
            onClick={() => setExportOpen(o => !o)}
          ><Icon name="download" size={17} /></button>
          {exportOpen && (
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 20 }} onPointerDown={() => setExportOpen(false)} />
              <div style={{ ...FLOAT, position: 'absolute', right: 0, top: 36, zIndex: 21, width: 112, padding: 6, borderRadius: 14 }}>
                {['html', 'png', 'pdf'].map(type => (
                  <button
                    key={type} type="button" className="dsb-zoom-btn" onMouseDown={(e) => e.preventDefault()}
                    style={{ ...ICON_BUTTON, display: 'flex', width: '100%', justifyContent: 'flex-start', padding: '0 10px', height: 32, borderRadius: 8 }}
                    onClick={() => { setExportOpen(false); exportFrame(immersiveFrame, type, immersiveRef.current) }}
                  >{type.toUpperCase()}</button>
                ))}
              </div>
            </>
          )}
        </div>
        <button
          type="button" className="dsb-zoom-btn" title="退出全屏 Esc" onMouseDown={(e) => e.preventDefault()}
          style={{ ...ICON_BUTTON, width: 30, height: 30 }}
          onClick={() => setImmersive(null)}
        ><Icon name="collapse" size={17} /></button>
      </div>
      <iframe ref={immersiveRef} name="dsb-immersive" src={immersiveFrame.url} sandbox="allow-scripts" title={immersiveFrame.title} style={{ flex: 1, minHeight: 0, width: '100%', border: 'none', background: '#fff' }} />
    </div>
  )
}
