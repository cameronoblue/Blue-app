import { jsPDF } from 'jspdf'
import { zipSync } from 'fflate'
import { sheetLayout, tagIssues, type TagDesign } from '@/lib/auto-tag'
import { DESIGN_WIDTH, designHeight, paintTag } from './render'
import { canvasBlob } from './files'

export type TagExportOptions = { format: 'tags' | 'letter' | 'a4' | 'png', dpi: number, landscape: boolean, margin: number, gap: number, crop: boolean }
export async function exportTags(design: TagDesign, image: HTMLImageElement | null, options: TagExportOptions, progress: (value: number) => void, signal: AbortSignal): Promise<{ blob: Blob, name: string, clipped: number }> {
  const issues = tagIssues(design)
  if (issues.length) throw new Error(issues[0])
  const records = design.rows.length ? design.rows : [[]], canvas = document.createElement('canvas')
  canvas.width = Math.round(design.widthMm / 25.4 * options.dpi); canvas.height = Math.round(design.heightMm / 25.4 * options.dpi)
  if (canvas.width > 4096 || canvas.height > 4096) throw new Error('This size exceeds 4,096 pixels at the selected resolution. Lower the DPI or tag size.')
  const ctx = canvas.getContext('2d')!
  let sheetWidth = options.format === 'a4' ? 210 : 215.9, sheetHeight = options.format === 'a4' ? 297 : 279.4
  if (options.landscape) [sheetWidth, sheetHeight] = [sheetHeight, sheetWidth]
  const sheet = sheetLayout(design.widthMm, design.heightMm, sheetWidth, sheetHeight, options.margin, options.gap)
  if (options.format !== 'png' && options.format !== 'tags' && !sheet.perPage) throw new Error('The tag does not fit on this sheet. Try landscape, smaller margins, or a smaller tag.')
  const orientation = design.widthMm > design.heightMm ? 'landscape' : 'portrait'
  const format = options.format === 'tags' ? [design.widthMm, design.heightMm] : [sheetWidth, sheetHeight]
  const pdf = options.format === 'png' ? null : new jsPDF({ unit: 'mm', format, orientation: options.format === 'tags' ? orientation : options.landscape ? 'landscape' : 'portrait', compress: true })
  const files: Record<string, Uint8Array> = {}, base = design.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'name-tags'
  let clipped = 0
  for (let i = 0; i < records.length; i++) {
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
    ctx.setTransform(canvas.width / DESIGN_WIDTH, 0, 0, canvas.height / designHeight(design), 0, 0)
    if (paintTag(ctx, design, image, records[i]).length) clipped++
    if (options.format === 'png') files[`${String(i + 1).padStart(3, '0')}-${base}.png`] = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer())
    else if (pdf) {
      if (options.format === 'tags') { if (i) pdf.addPage(format, orientation); pdf.addImage(canvas, 'PNG', 0, 0, design.widthMm, design.heightMm) }
      else {
        const cell = i % sheet.perPage
        if (i && !cell) pdf.addPage(format, options.landscape ? 'landscape' : 'portrait')
        const x = options.margin + cell % sheet.columns * (design.widthMm + options.gap), y = options.margin + Math.floor(cell / sheet.columns) * (design.heightMm + options.gap)
        pdf.addImage(canvas, 'PNG', x, y, design.widthMm, design.heightMm)
        if (options.crop) {
          pdf.setDrawColor(140); pdf.setLineWidth(.1)
          for (const [cx, cy, dx, dy] of [[x, y, -1, -1], [x + design.widthMm, y, 1, -1], [x, y + design.heightMm, -1, 1], [x + design.widthMm, y + design.heightMm, 1, 1]]) {
            pdf.line(cx + dx * .5, cy, cx + dx * 1.8, cy); pdf.line(cx, cy + dy * .5, cx, cy + dy * 1.8)
          }
        }
      }
    }
    progress(Math.round((i + 1) / records.length * 100))
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  }
  if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
  return { blob: pdf ? pdf.output('blob') : new Blob([zipSync(files, { level: 0 })]), name: `${base}.${pdf ? 'pdf' : 'zip'}`, clipped }
}
