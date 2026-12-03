import { tagText, type TagDesign, type TagLayer } from '@/lib/auto-tag'

export const DESIGN_WIDTH = 1000
export const designHeight = (design: TagDesign) => DESIGN_WIDTH * design.heightMm / design.widthMm
export const fontAlias = (font: string) => font.startsWith('font:') ? `autotag-${font.slice(5)}` : font
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const glyphs = (text: string) => [...segmenter.segment(text)].map(s => s.segment)
function measure(ctx: CanvasRenderingContext2D, text: string, spacing: number) { return ctx.measureText(text).width + (spacing === 0 ? 0 : Math.max(0, glyphs(text).length - 1) * spacing) }
export function wrapTagText(ctx: CanvasRenderingContext2D, text: string, width: number, spacing: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    let line = ''
    for (const word of paragraph.split(/(\s+)/u)) {
      if (!word) continue
      if (measure(ctx, line + word, spacing) <= width) { line += word; continue }
      if (line.trim()) { lines.push(line.trimEnd()); line = '' }
      if (!word.trim()) continue
      for (const char of glyphs(word)) { if (line && measure(ctx, line + char, spacing) > width) { lines.push(line); line = '' } line += char }
    }
    lines.push(line.trimEnd())
  }
  return lines
}
function layout(ctx: CanvasRenderingContext2D, layer: TagLayer, design: TagDesign, text: string, points: number) {
  const point = 25.4 / 72 * DESIGN_WIDTH / design.widthMm, px = points * point, padding = layer.padding * point, spacing = layer.spacing * point
  ctx.font = `${layer.italic ? 'italic ' : ''}${layer.weight} ${px}px ${JSON.stringify(fontAlias(layer.font))}`
  const width = Math.max(1, layer.width * DESIGN_WIDTH - padding * 2), height = Math.max(1, layer.height * designHeight(design) - padding * 2)
  const lines = wrapTagText(ctx, text, width, spacing), m = ctx.measureText('ÅÉgj'), ascent = m.actualBoundingBoxAscent || px * .8, descent = m.actualBoundingBoxDescent || px * .2
  const contentHeight = ascent + descent + Math.max(0, lines.length - 1) * px * layer.lineHeight
  return { lines, width, height, padding, spacing, px, ascent, contentHeight, fits: contentHeight <= height && lines.every(l => measure(ctx, l, spacing) <= width + .1) }
}
export function paintTag(ctx: CanvasRenderingContext2D, design: TagDesign, image: HTMLImageElement | null, row?: string[]): string[] {
  const height = designHeight(design), warnings: string[] = []
  ctx.clearRect(0, 0, DESIGN_WIDTH, height); ctx.fillStyle = design.background; ctx.fillRect(0, 0, DESIGN_WIDTH, height)
  if (image) {
    const ratio = design.fit === 'contain' ? Math.min(DESIGN_WIDTH / image.naturalWidth, height / image.naturalHeight) : Math.max(DESIGN_WIDTH / image.naturalWidth, height / image.naturalHeight)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, DESIGN_WIDTH, height); ctx.clip(); ctx.drawImage(image, (DESIGN_WIDTH - image.naturalWidth * ratio) / 2, (height - image.naturalHeight * ratio) / 2, image.naturalWidth * ratio, image.naturalHeight * ratio); ctx.restore()
  }
  for (const l of design.layers) {
    const text = tagText(l, design, row)
    ctx.save(); ctx.translate(l.x * DESIGN_WIDTH, l.y * height); ctx.rotate(l.rotation * Math.PI / 180); ctx.globalAlpha = l.opacity
    ctx.beginPath(); ctx.rect(0, 0, l.width * DESIGN_WIDTH, l.height * height); ctx.clip()
    if (l.fillEnabled) { ctx.fillStyle = l.fill; ctx.fillRect(0, 0, l.width * DESIGN_WIDTH, l.height * height) }
    let fit = layout(ctx, l, design, text, l.size)
    if (l.autoFit && !fit.fits) { let low = 5, high = l.size; for (let i = 0; i < 10; i++) { const mid = (low + high) / 2; if (layout(ctx, l, design, text, mid).fits) low = mid; else high = mid } fit = layout(ctx, l, design, text, low) }
    if (!fit.fits && text) warnings.push(l.kind === 'variable' ? l.field || 'Unbound text box' : l.text.slice(0, 24) || 'Fixed text')
    const top = fit.padding + (l.vertical === 'middle' ? (fit.height - fit.contentHeight) / 2 : l.vertical === 'bottom' ? fit.height - fit.contentHeight : 0)
    ctx.fillStyle = l.color; ctx.strokeStyle = l.color; ctx.lineWidth = Math.max(.6, fit.px * .045); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
    fit.lines.forEach((line, i) => {
      const width = measure(ctx, line, fit.spacing), x = fit.padding + (l.align === 'center' ? (fit.width - width) / 2 : l.align === 'right' ? fit.width - width : 0), y = top + fit.ascent + i * fit.px * l.lineHeight
      if (fit.spacing === 0) ctx.fillText(line, x, y)
      else { let offset = x; for (const char of glyphs(line)) { ctx.fillText(char, offset, y); offset += ctx.measureText(char).width + fit.spacing } }
      for (const lineY of [...(l.underline ? [y + fit.px * .12] : []), ...(l.strike ? [y - fit.ascent * .35] : [])]) { ctx.beginPath(); ctx.moveTo(x, lineY); ctx.lineTo(x + width, lineY); ctx.stroke() }
    })
    ctx.restore()
  }
  return warnings
}
export function layerPoint(l: TagLayer, height: number, x: number, y: number) {
  const angle = -l.rotation * Math.PI / 180, dx = x - l.x * DESIGN_WIDTH, dy = y - l.y * height
  return { x: dx * Math.cos(angle) - dy * Math.sin(angle), y: dx * Math.sin(angle) + dy * Math.cos(angle) }
}
export function loadTagImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => { const image = new Image(); image.crossOrigin = 'anonymous'; image.onload = () => resolve(image); image.onerror = () => reject(new Error('The design image could not be loaded.')); image.src = url })
}
