// 底色/边框/文字取宿主主题变量；选中、标注、主按钮用 Apple 蓝（变量在 board.css 里定义）
export const SELECT = 'var(--dsb-select)'
export const BRAND = 'var(--dsb-primary)'
export const BRAND_ACTIVE = 'var(--dsb-primary-active)'
export const INK = 'var(--dsb-ink)'
export const CANVAS = 'var(--dsb-canvas)'
export const FG2 = 'var(--dsb-muted)'
export const BORDER = 'var(--dsb-hair)'
export const DISPLAY = 'var(--dsb-display)'
export const REPO_URL = 'https://github.com/Antares422/dsh-design-board'

/** 胶囊：按钮、药丸形控件统一用这个圆角。 */
export const PILL = 980
// 宿主全局给圆角加了 superellipse：胶囊要改回正圆弧，大面板保留连续圆角
export const ROUND = 'round'

/** 画布悬浮玻璃胶囊：Apple 磨砂玻璃，light-dark 仅用于颜色值以保证投影生效。 */
export const DOCK = {
  background: 'light-dark(rgba(255, 255, 255, 0.82), rgba(38, 38, 41, 0.82))',
  backdropFilter: 'blur(24px) saturate(190%)',
  WebkitBackdropFilter: 'blur(24px) saturate(190%)',
  color: 'light-dark(#1d1d1f, #f5f5f7)',
  border: '0.5px solid light-dark(rgba(0, 0, 0, 0.08), rgba(255, 255, 255, 0.14))',
  borderRadius: PILL,
  cornerShape: ROUND,
  boxShadow: '0 6px 24px light-dark(rgba(0, 0, 0, 0.09), rgba(0, 0, 0, 0.42)), 0 1px 3px light-dark(rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.28)), inset 0 0.5px 0 light-dark(rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0.16))',
}

export const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`

/** 浮在画布上的面板：卡片底 + 细边 + 圆角 18 */
export const FLOAT = {
  background: 'var(--dsb-float)',
  color: INK,
  border: `1px solid ${BORDER}`,
  borderRadius: 18,
  boxShadow: '0 12px 32px rgba(0,0,0,.08)',
}

export const ICON_BUTTON: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
  minWidth: 28, height: 28, padding: '0 6px', border: 'none', borderRadius: PILL, cornerShape: ROUND,
  background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', whiteSpace: 'nowrap',
}

/** 面板里的主按钮 / 次按钮：胶囊形，尺寸统一，不参与压缩（文字不竖排）。 */
export const PRIMARY: React.CSSProperties = { flex: 'none', whiteSpace: 'nowrap', height: 36, padding: '0 22px', background: BRAND, color: '#fff', fontWeight: 600, fontSize: 14 }
export const SECONDARY: React.CSSProperties = { flex: 'none', whiteSpace: 'nowrap', height: 36, padding: '0 18px', border: `1px solid ${BRAND}`, color: BRAND_ACTIVE, fontWeight: 600, fontSize: 14 }

const COLOR_KEYS = [
  'bg', 'surface', 'surface-warm', 'fg', 'fg-2', 'muted', 'meta', 'border', 'border-soft',
  'accent', 'accent-on', 'accent-hover', 'accent-active', 'success', 'warn', 'danger',
]
const FONT_KEYS: [string, string][] = [['display', 'font-display'], ['body', 'font-body'], ['mono', 'font-mono']]
const TEXT_STEPS = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl']
const RADIUS_STEPS = ['sm', 'md', 'lg', 'pill']
const SPACE_STEPS = ['1', '2', '3', '4', '5', '6', '8', '12']

/**
 * 把设计体系的 tokens.css 解析成和官方预设预览同构的结构：
 * colors / fonts / text / radius / space / elevRaised。只认「--名: 值;」。
 */
export function parseTokens(css: string) {
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
  const vars = Object.fromEntries(
    [...text.matchAll(/--([\w-]+)\s*:\s*([^;]+);?/g)].map(([, name, value]) => [name!, value!.trim()]),
  )
  const colors: Record<string,string> = {}
  for (const key of COLOR_KEYS) if (vars[key] !== undefined) colors[key] = vars[key]
  const fonts: Record<string,string> = {}
  for (const [key, name] of FONT_KEYS) if (vars[name] !== undefined) fonts[key] = vars[name]
  const steps = (prefix: string, keys: string[]) => {
    const out: Record<string,string> = {}
    for (const key of keys) {
      const value = vars[`${prefix}-${key}`]
      if (value !== undefined) out[key] = value
    }
    return out
  }
  return {
    colors,
    fonts,
    text: steps('text', TEXT_STEPS),
    radius: steps('radius', RADIUS_STEPS),
    space: steps('space', SPACE_STEPS),
    elevRaised: vars['elev-raised'],
  }
}
