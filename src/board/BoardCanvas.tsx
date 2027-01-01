import { useRef, useState } from 'react'
import { Background, ReactFlow, useViewport } from '@xyflow/react'
import { FrameNode } from '../canvas/FrameNode.tsx'
import { NoteNode } from '../canvas/NoteNode.tsx'
import { AnnotationLayer } from '../annotations/AnnotationLayer.tsx'
import { ErrorBoundary } from '../ui/components.tsx'
import { intersectFramesWithMarquee, pickCovered, toggleSelections } from '../annotations/geometry.ts'
import { SELECT, tint } from '../ui/theme.ts'
import type { Point, Rect } from '../shared/model.ts'
import type { View } from './useBoardViewport.ts'
import type { Bridge } from './useFrameBridge.ts'
import type { useBoardSelection, SelectionState } from './useBoardSelection.ts'
import type { BoardExport } from './useBoardExport.ts'
import { Toolbar, type Controls } from './BoardChrome.tsx'

const nodeTypes = { frame: FrameNode, note: NoteNode }
const edges: never[] = []
const proOptions = { hideAttribution: true }
const panButtons = [1, 2]
const noop = () => {}
function CanvasMarqueeLayer({ marquee }: {marquee: Rect | null}) {
  const { x: vx, y: vy, zoom } = useViewport()
  if (!marquee) return null
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, zIndex: 25, cursor: 'crosshair' }} />
      <div
        style={{
          position: 'absolute',
          left: marquee.x * zoom + vx,
          top: marquee.y * zoom + vy,
          width: marquee.w * zoom,
          height: marquee.h * zoom,
          border: `1.5px dashed ${SELECT}`,
          background: tint(SELECT, 12),
          borderRadius: 4,
          pointerEvents: 'none',
          zIndex: 30,
          boxSizing: 'border-box',
        }}
      />
    </>
  )
}

export function BoardCanvas({view, controls, selection, bridge, output, boxOf, children}: {
  view: View; controls: Controls; selection: SelectionState; bridge: Bridge; output: BoardExport
  boxOf: ReturnType<typeof useBoardSelection>['boxOf']; children: React.ReactNode
}) {
  const {rf, pageFrames, nodes, saveViewport} = view
  const {tool, selectionSeq, selectionsRef, setSelections, commitBindRef} = selection
  const {ask, immersive} = bridge
  const {exportOpen} = output
  const {pickerOpen, menuOpen} = controls
  const [canvasMarquee, setCanvasMarquee] = useState<Rect | null>(null)
  const canvasDrag = useRef<{clientX: number; clientY: number; startFlow: Point; single: boolean; token: number} | null>(null)
  const hasCanvasDragged = useRef(false)
  const onCanvasPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool !== 'select') return
    if (e.button !== 0) return
    if (pickerOpen || menuOpen || exportOpen || immersive) return
    if (!(e.target instanceof Element)) return
    if (e.target.closest?.('.react-flow__node') || e.target.closest?.('button, input, textarea, select, a, [role="button"], .nodrag, .nopan')) {
      return
    }
    const startFlow = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    canvasDrag.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startFlow,
      single: e.altKey,
      token: selectionSeq.current,
    }
    hasCanvasDragged.current = false
  }

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canvasDrag.current) return
    const { clientX, clientY, startFlow } = canvasDrag.current
    const dx = e.clientX - clientX
    const dy = e.clientY - clientY
    if (!hasCanvasDragged.current && Math.hypot(dx, dy) >= 4) {
      hasCanvasDragged.current = true
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* 忽略不支持 */ }
    }
    if (hasCanvasDragged.current) {
      const curFlow = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      setCanvasMarquee({
        x: Math.min(startFlow.x, curFlow.x),
        y: Math.min(startFlow.y, curFlow.y),
        w: Math.abs(curFlow.x - startFlow.x),
        h: Math.abs(curFlow.y - startFlow.y),
      })
    }
  }

  const onCanvasPointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canvasDrag.current) return
    const { single, token: dragToken } = canvasDrag.current
    const wasDragged = hasCanvasDragged.current
    const currentMarquee = canvasMarquee
    canvasDrag.current = null
    hasCanvasDragged.current = false
    setCanvasMarquee(null)
    if (wasDragged) {
      try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* 忽略不支持 */ }
    }
    if (dragToken !== selectionSeq.current) return

    if (wasDragged && currentMarquee && currentMarquee.w > 2 && currentMarquee.h > 2) {
      const token = ++selectionSeq.current
      const hits = intersectFramesWithMarquee(currentMarquee, pageFrames, boxOf)
      if (!hits.length) {
        if (single) setSelections([])
        return
      }
      const frameResults = await Promise.all(hits.map(async ({ frameId, localBox }) => {
        const reply = await ask(frameId, { dsb: 'list' })
        if (!reply || !reply.els) return []
        const covered = pickCovered(reply.els, localBox, 50)
        return covered.map(el => ({
          key: `${frameId}|${el.selector}|${Math.round(el.rect.x)},${Math.round(el.rect.y)}`,
          frameId,
          via: 'box',
          ...el,
        }))
      }))
      if (token !== selectionSeq.current) return
      const newItems = frameResults.flat()
      if (!newItems.length) {
        if (single) setSelections([])
        return
      }
      const list = selectionsRef.current
      const keys = new Set(list.map(s => s.key))
      const next = single ? newItems : toggleSelections(list, newItems)
      setSelections(next)
      if (newItems.some(item => !keys.has(item.key))) commitBindRef.current?.()
    }
  }

  const onCanvasPointerCancel = () => {
    canvasDrag.current = null
    hasCanvasDragged.current = false
    setCanvasMarquee(null)
  }

  return (
    <div
      style={{ position: 'relative', flex: 1, minHeight: 0, cursor: tool === 'hand' || tool === 'play' ? 'grab' : undefined }}
      onPointerDownCapture={onCanvasPointerDownCapture}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={onCanvasPointerUp}
      onPointerCancel={onCanvasPointerCancel}
    >
      {children}
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} selectNodesOnDrag={false} onMoveEnd={saveViewport}
        // 不可拖/不可选的节点默认 pointer-events:none，帧上的选取覆盖层会收不到鼠标；挂个空回调让它恢复
        onNodeClick={noop}
        panOnDrag={tool === 'hand' || tool === 'play' ? true : panButtons} panOnScroll zoomOnScroll={false} zoomOnPinch zoomOnDoubleClick={false}
        minZoom={0.1} maxZoom={2} proOptions={proOptions}
      >
        <Background gap={24} size={1.5} />
      </ReactFlow>
      <ErrorBoundary fallback={null}><AnnotationLayer /></ErrorBoundary>

      <CanvasMarqueeLayer marquee={canvasMarquee} />

      <Toolbar view={view} controls={controls} selection={selection} />
    </div>
  )
}
