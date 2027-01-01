import { Icon } from '../ui/icons.tsx'
import { useBoard } from '../canvas/context.ts'
import type { Mark, Point } from '../shared/model.ts'
import { useRef, useState } from 'react'
import { FLOAT, INK, FG2, BORDER } from '../ui/theme.ts'

const NOTE_MAX_WIDTH = 360
const NOTE_PADDING = '5px 8px'
const NOTE_RADIUS = 8
const NOTE_FONT_SIZE = 13
const NOTE_LINE_HEIGHT = 1.5

export function NoteEditor({ annotation, onSave, onDelete, onClose, onMove, anchorScreen, scale, zoom }: {
  annotation: Mark; anchorScreen: Point; scale: number; zoom: number
  onSave(note: string): void; onDelete(): void; onClose(): void; onMove(x: number, y: number): void
}) {
  const [value, setValue] = useState(annotation.note || '')
  const dragRef = useRef<{startX: number; startY: number; origX: number; origY: number} | null>(null)
  const handleSave = () => {
    const trimmed = value.trim()
    if (!trimmed) onDelete()
    else onSave(trimmed)
  }

  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800

  const placeLeft = Math.min(winW - 40, Math.max(8, anchorScreen.x))
  const placeTop = Math.min(winH - 40, Math.max(8, anchorScreen.y))

  return (
    <>
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 10, cursor: 'default' }}
        onPointerDown={(e) => {
          e.stopPropagation()
          handleSave()
        }}
      />

      <div
        onPointerDown={(e) => {
          e.stopPropagation()
          if (e.button !== 0 || (e.target as Element).tagName === 'TEXTAREA') return
          e.currentTarget.setPointerCapture(e.pointerId)
          if (annotation.type === 'pen') return
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: annotation.x, origY: annotation.y }
        }}
        onPointerMove={(e) => {
          const d = dragRef.current
          if (!d) return
          e.stopPropagation()
          onMove?.(d.origX + (e.clientX - d.startX) / (zoom || 1), d.origY + (e.clientY - d.startY) / (zoom || 1))
        }}
        onPointerUp={() => { dragRef.current = null }}
        onPointerCancel={() => { dragRef.current = null }}
        style={{
          ...FLOAT,
          position: 'absolute',
          left: placeLeft,
          top: placeTop,
          transform: `scale(${scale})`,
          transformOrigin: '0 0',
          minWidth: 28,
          maxWidth: NOTE_MAX_WIDTH,
          borderRadius: NOTE_RADIUS,
          padding: NOTE_PADDING,
          fontSize: NOTE_FONT_SIZE,
          lineHeight: NOTE_LINE_HEIGHT,
          boxSizing: 'border-box',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          zIndex: 11,
          cursor: 'grab',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            visibility: 'hidden',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            font: 'inherit',
            fontSize: NOTE_FONT_SIZE,
            lineHeight: NOTE_LINE_HEIGHT,
            minHeight: 20,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          {value ? (value.endsWith('\n') ? `${value} ` : value) : '字'}
        </div>

        <textarea
          autoFocus
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              handleSave()
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              if (!annotation.note) onDelete()
              else onClose()
            }
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            font: 'inherit',
            fontSize: NOTE_FONT_SIZE,
            lineHeight: NOTE_LINE_HEIGHT,
            color: INK,
            background: 'transparent',
            border: 'none',
            borderRadius: NOTE_RADIUS,
            padding: NOTE_PADDING,
            margin: 0,
            outline: 'none',
            resize: 'none',
            overflow: 'hidden',
            cursor: 'text',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        />
      </div>
    </>
  )
}

export function NoteCard({a, s, cardScale, zoom, erasing}: {
  a: Extract<Mark, {type: 'text'}>; s: Point; cardScale: number; zoom: number; erasing: boolean
}) {
  const b = useBoard()
  const [hoveredNote, setHoveredNote] = useState<string | null>(null)
  const noteDrag = useRef<{id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean} | null>(null)
  return (
    <div
      onMouseEnter={() => setHoveredNote(a.id)}
      onMouseLeave={() => setHoveredNote(null)}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.button !== 0 || (e.target as Element).closest('button')) return
        e.currentTarget.setPointerCapture(e.pointerId)
        noteDrag.current = { id: a.id, startX: e.clientX, startY: e.clientY, origX: a.x, origY: a.y, moved: false }
      }}
      onPointerMove={(e) => {
        const d = noteDrag.current
        if (!d || d.id !== a.id) return
        e.stopPropagation()
        const dx = e.clientX - d.startX
        const dy = e.clientY - d.startY
        if (!d.moved && Math.hypot(dx, dy) > 4) d.moved = true
        if (d.moved) b.moveAnnotation(a.id, d.origX + dx / zoom, d.origY + dy / zoom)
      }}
      onPointerUp={(e) => {
        const d = noteDrag.current
        if (!d || d.id !== a.id) return
        e.stopPropagation()
        noteDrag.current = null
        if (!d.moved) b.setEditing(a.id)
      }}
      onPointerCancel={() => { noteDrag.current = null }}
      title={a.stale ? '该帧已更新，这条标注可能已过期' : undefined}
      style={{
        ...FLOAT,
        position: 'absolute',
        left: s.x,
        top: s.y,
        transform: `scale(${cardScale})`,
        transformOrigin: '0 0',
        pointerEvents: erasing ? 'none' : 'auto',
        minWidth: 28,
        maxWidth: NOTE_MAX_WIDTH,
        padding: NOTE_PADDING,
        borderRadius: NOTE_RADIUS,
        fontSize: NOTE_FONT_SIZE,
        lineHeight: NOTE_LINE_HEIGHT,
        boxSizing: 'border-box',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        cursor: 'grab',
        userSelect: 'none',
        opacity: a.stale ? 0.6 : 1,
        zIndex: 2,
      }}
    >
      <div style={{ color: INK, minHeight: 20 }}>{a.note}</div>
      {hoveredNote === a.id && (
        <button
          type="button"
          title="删除"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            b.removeAnnotation(a.id)
          }}
          style={{
            position: 'absolute',
            top: -6,
            right: -6,
            width: 16,
            height: 16,
            minWidth: 16,
            minHeight: 16,
            maxWidth: 16,
            maxHeight: 16,
            padding: 0,
            margin: 0,
            boxSizing: 'border-box',
            borderRadius: '50%',
            background: 'var(--dsb-float)',
            border: `1px solid ${BORDER}`,
            boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
            color: FG2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            zIndex: 3,
            outline: 'none',
          }}
        >
          <Icon name="close" size={10} />
        </button>
      )}
    </div>
  )
}
