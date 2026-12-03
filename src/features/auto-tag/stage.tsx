import { useEffect, useRef, type PointerEvent } from 'react'
import { clamp, type TagDesign, type TagLayer } from '@/lib/auto-tag'
import { DESIGN_WIDTH, designHeight, layerPoint, paintTag } from './render'

export function TagStage({ design, image, row, selected, onSelect, onChange, onCommit, fontsReady, disabled, zoom }: { design: TagDesign, image: HTMLImageElement | null, row?: string[], selected: string | null, onSelect: (id: string | null) => void, onChange: (layer: TagLayer) => void, onCommit: () => void, fontsReady: number, disabled: boolean, zoom: number }) {
  const canvas = useRef<HTMLCanvasElement>(null), drag = useRef<{ id: number, layer: TagLayer, x: number, y: number, resize: boolean } | null>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    function draw() {
      if (!element) return
      const scale = Math.min(window.devicePixelRatio || 1, 2) * element.clientWidth / DESIGN_WIDTH
      element.width = Math.max(1, Math.round(DESIGN_WIDTH * scale)); element.height = Math.max(1, Math.round(designHeight(design) * scale))
      const ctx = element.getContext('2d')!; ctx.setTransform(scale, 0, 0, scale, 0, 0); paintTag(ctx, design, image, row)
      const l = design.layers.find(l => l.id === selected)
      if (l) { ctx.save(); ctx.translate(l.x * DESIGN_WIDTH, l.y * designHeight(design)); ctx.rotate(l.rotation * Math.PI / 180); ctx.strokeStyle = l.locked ? '#94a3b8' : '#4f7df3'; ctx.lineWidth = 2 / scale; ctx.setLineDash([6 / scale, 3 / scale]); ctx.strokeRect(0, 0, l.width * DESIGN_WIDTH, l.height * designHeight(design)); ctx.setLineDash([]); if (!l.locked) { ctx.fillStyle = '#4f7df3'; const size = 10 / scale; ctx.fillRect(l.width * DESIGN_WIDTH - size / 2, l.height * designHeight(design) - size / 2, size, size) } ctx.restore() }
    }
    const observer = new ResizeObserver(draw); observer.observe(element); draw()
    return () => observer.disconnect()
  }, [design, image, row, selected, fontsReady])
  function point(event: PointerEvent<HTMLCanvasElement>) { const r = event.currentTarget.getBoundingClientRect(); return { x: (event.clientX - r.left) / r.width * DESIGN_WIDTH, y: (event.clientY - r.top) / r.height * designHeight(design) } }
  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || !event.isPrimary) return
    const p = point(event), height = designHeight(design), current = design.layers.find(l => l.id === selected)
    let picked: TagLayer | undefined, resize = false
    if (current && !current.locked) { const local = layerPoint(current, height, p.x, p.y), radius = 18 * DESIGN_WIDTH / event.currentTarget.clientWidth; if (Math.hypot(local.x - current.width * DESIGN_WIDTH, local.y - current.height * height) < radius) { picked = current; resize = true } }
    picked ??= [...design.layers].reverse().find(l => { const local = layerPoint(l, height, p.x, p.y); return local.x >= 0 && local.y >= 0 && local.x <= l.width * DESIGN_WIDTH && local.y <= l.height * height })
    onSelect(picked?.id ?? null)
    if (!picked || picked.locked) return
    event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, layer: { ...picked }, ...p, resize }
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const initial = drag.current
    if (!initial || initial.id !== event.pointerId) return
    event.preventDefault(); const p = point(event), height = designHeight(design), l = initial.layer
    if (initial.resize) { const local = layerPoint(l, height, p.x, p.y); onChange({ ...l, width: clamp(local.x / DESIGN_WIDTH, .01, 1 - l.x), height: clamp(local.y / height, .01, 1 - l.y) }) }
    else {
      let x = clamp(l.x + (p.x - initial.x) / DESIGN_WIDTH, 0, 1 - l.width), y = clamp(l.y + (p.y - initial.y) / height, 0, 1 - l.height)
      if (!event.altKey) { if (Math.abs(x + l.width / 2 - .5) < .008) x = .5 - l.width / 2; if (Math.abs(y + l.height / 2 - .5) < .008) y = .5 - l.height / 2 }
      onChange({ ...l, x, y })
    }
  }
  function finish(event: PointerEvent<HTMLCanvasElement>, cancel = false) { const initial = drag.current; if (!initial || initial.id !== event.pointerId) return; drag.current = null; if (cancel) onChange(initial.layer); else onCommit(); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }
  return <div className="w-full overflow-auto rounded-xl border bg-muted/50 p-5 sm:p-8" style={{ backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)', backgroundSize: '16px 16px' }}><div className="mx-auto" style={{ width: `${zoom}%`, minWidth: zoom > 100 ? `${zoom}%` : undefined }}><canvas ref={canvas} tabIndex={0} aria-label="Name tag canvas. Drag a text box to move it; drag its bottom-right handle to resize it. Use arrow keys to nudge a selected box." className="block h-auto w-full touch-none bg-white shadow-xl outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ aspectRatio: `${design.widthMm} / ${design.heightMm}` }} onPointerDown={down} onPointerMove={move} onPointerUp={e => finish(e)} onPointerCancel={e => finish(e, true)} onLostPointerCapture={e => finish(e)} onKeyDown={event => { const l = design.layers.find(l => l.id === selected); if (!l || l.locked || disabled || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return; event.preventDefault(); const n = event.shiftKey ? .01 : .001; onChange({ ...l, x: clamp(l.x + (event.key === 'ArrowLeft' ? -n : event.key === 'ArrowRight' ? n : 0), 0, 1 - l.width), y: clamp(l.y + (event.key === 'ArrowUp' ? -n : event.key === 'ArrowDown' ? n : 0), 0, 1 - l.height) }); onCommit() }} /></div></div>
}
