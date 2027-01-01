import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildHtmlGallery, buildPdf, dataUrlBytes, downloadBytes, downloadDataUrl, downloadText, exportName, frameImage, pageExportPlan } from '../export.ts'
import type { LoadedFrame } from '../shared/model.ts'
import type { BoardInput } from '../contracts.ts'
import type { View } from './useBoardViewport.ts'
import type { Bridge } from './useFrameBridge.ts'

const TOAST_MS = 2600

export type BoardExport = ReturnType<typeof useBoardExport>
export function useBoardExport({boardPath}: BoardInput, {sizeOf, manifest, pageFrames}: View, {iframes, ask}: Bridge) {
  const [toast, setToast] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const busy = useRef(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const showToast = useCallback((text: string) => {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), TOAST_MS)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const pageExport = useMemo(() => pageExportPlan(pageFrames), [pageFrames])
  const download = useCallback((frame: LoadedFrame) => {
    const url = URL.createObjectURL(new Blob([frame.html || ''], { type: 'text/html' }))
    const a = document.createElement('a')
    a.href = url
    a.download = frame.title.replace(/[\\/:*?"<>|]/g, '-') + '.html'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [])

  const exportFrame = useCallback(async (frame: LoadedFrame, type: string, isolated?: HTMLIFrameElement | null) => {
    if (busy.current) return showToast('正在导出，请稍后再试')
    if (type === 'html') {
      download(frame)
      return
    }
    busy.current = true
    setExporting(true)
    try {
      const { width, height } = sizeOf(frame)
      const dataUrl = await frameImage(ask, frame, width, height, { type: type === 'pdf' ? 'jpeg' : 'png', iframes: iframes.current, isolated })
      if (type === 'png') downloadDataUrl(dataUrl, exportName(frame.title, '', 'png'))
      else downloadBytes(await buildPdf([{ jpeg: dataUrlBytes(dataUrl), width, height }]), exportName(frame.title, '', 'pdf'), 'application/pdf')
      showToast(`${type.toUpperCase()} 已导出`)
    } catch (error) {
      showToast(`导出失败：${String(error instanceof Error ? error.message : error)}`)
    } finally {
      busy.current = false
      setExporting(false)
    }
  }, [ask, download, showToast, sizeOf])

  const exportImages = async (type: string, suffix: string) => {
    const { ready: readyList, message } = pageExport
    if (busy.current) return showToast('正在导出，请稍后再试')
    if (!readyList.length) return showToast(message)
    busy.current = true
    setExporting(true)
    try {
      if (type === 'html') {
        downloadText(buildHtmlGallery(readyList, manifest.title, {
          source: manifest.source || boardPath || 'design',
          version: manifest.version,
          status: manifest.status,
          preset: manifest.preset?.name,
        }), exportName(manifest.title, suffix, 'html'))
        showToast('HTML 已导出')
        return
      }
      const pagesData = []
      for (let i = 0; i < readyList.length; i++) {
        const frame = readyList[i]!
        showToast(`正在导出 ${i + 1}/${readyList.length}…`)
        const { width, height } = sizeOf(frame)
        const dataUrl = await frameImage(ask, frame, width, height, { type: type === 'png' ? 'png' : 'jpeg', iframes: iframes.current })
        if (type === 'png') downloadDataUrl(dataUrl, exportName(frame.title, '', 'png'))
        else pagesData.push({ jpeg: dataUrlBytes(dataUrl), width, height })
      }
      if (type === 'pdf') {
        const bytes = await buildPdf(pagesData)
        downloadBytes(bytes, exportName(readyList.length === 1 ? readyList[0]!.title : manifest.title, readyList.length === 1 ? '' : suffix, 'pdf'), 'application/pdf')
      }
      showToast(`${type.toUpperCase()} 已导出`)
    } catch (error) {
      showToast(`导出失败：${String(error instanceof Error ? error.message : error)}`)
    } finally {
      busy.current = false
      setExporting(false)
    }
  }

  return { exportOpen, setExportOpen, exporting, toast, pageExport, exportImages, exportFrame, download }
}
