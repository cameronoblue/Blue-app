import type { Infer } from 'convex/values'
import type { tagLayer } from '../../convex/autoTagModel'
import type { Id } from '../../convex/_generated/dataModel'

export type TagLayer = Infer<typeof tagLayer>
export type TagDesign = { name: string, widthMm: number, heightMm: number, background: string, backgroundAssetId?: Id<'autoTagAssets'>, fit: 'contain' | 'cover', layers: TagLayer[], headers: string[], rows: string[][] }
export const tagFonts = ['Geist Variable', 'Arial', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact']
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export function newTagLayer(kind: TagLayer['kind'], field = ''): TagLayer {
  return { id: crypto.randomUUID(), kind, text: kind === 'fixed' ? 'Your text' : '', field, x: .1, y: .35, width: .8, height: .3, font: 'Geist Variable', size: 28, weight: 700, italic: false, underline: false, strike: false, align: 'center', vertical: 'middle', color: '#17243a', fill: '#ffffff', fillEnabled: false, opacity: 1, rotation: 0, lineHeight: 1.15, spacing: 0, padding: 2, autoFit: true, uppercase: false, locked: false }
}
// RFC-4180-style CSV, plus spreadsheet TSV paste. No formulas are evaluated.
export function parseTagData(input: string): { headers: string[], rows: string[][] } {
  if (new TextEncoder().encode(input).length > 400000) throw new Error('Keep the table under 400 KB.')
  const text = input.replace(/^\uFEFF/, '')
  let quoted = false, commas = 0, tabs = 0
  for (let i = 0; i < text.length; i++) { if (text[i] === '"') { if (quoted && text[i + 1] === '"') i++; else quoted = !quoted } else if (!quoted) { if (text[i] === '\n' || text[i] === '\r') break; if (text[i] === ',') commas++; if (text[i] === '\t') tabs++ } }
  const delimiter = tabs > commas ? '\t' : ','
  const records: string[][] = []; let row: string[] = [], cell = '', inQuotes = false, closed = false
  function finishCell() { row.push(cell); cell = ''; closed = false }
  function finishRow() { finishCell(); if (row.some(c => c.trim())) records.push(row); row = [] }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else { inQuotes = false; closed = true } } else cell += c; continue }
    if (c === delimiter) { finishCell(); continue }
    if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; finishRow(); continue }
    if (closed) { if (!/\s/.test(c)) throw new Error('Unexpected text after a closing quote. Check your CSV.'); continue }
    if (c === '"') { if (cell) throw new Error('Put quotes around the entire cell when it contains commas or line breaks.'); inQuotes = true } else cell += c
  }
  if (inQuotes) throw new Error('A quoted cell is missing its closing quote.')
  if (cell || row.length) finishRow()
  if (!records.length) throw new Error('Add a header row with your column names.')
  const headers = records[0].map(h => h.trim()), rows = records.slice(1)
  if (headers.length > 30 || headers.some(h => !h || h.length > 80) || new Set(headers).size !== headers.length) throw new Error('Use up to 30 unique column names, each 1–80 characters.')
  if (rows.length > 200) throw new Error('Import up to 200 records at a time.')
  if (rows.some(r => r.length !== headers.length)) throw new Error('Each row needs the same number of cells as the header. Quote any cell containing a comma.')
  if (rows.some(r => r.some(c => c.length > 500))) throw new Error('Keep each cell under 500 characters.')
  return { headers, rows }
}
export function tagText(layer: TagLayer, design: Pick<TagDesign, 'headers'>, row?: string[]) {
  let text = layer.kind === 'fixed' ? layer.text : row ? (row[design.headers.indexOf(layer.field)] || layer.text) : `{{${layer.field || 'column'}}}`
  if (layer.uppercase) text = text.toLocaleUpperCase()
  return text
}
export function tagIssues(design: TagDesign): string[] {
  const missing = [...new Set(design.layers.filter(l => l.kind === 'variable' && !design.headers.includes(l.field)).map(l => l.field || '(unbound text box)'))]
  return [...(!design.layers.length && !design.backgroundAssetId ? ['Add a design image or a text box first.'] : []), ...missing.map(field => `Connect a data column for ${field}.`), ...(design.layers.some(l => l.kind === 'variable') && !design.rows.length ? ['Import at least one data record.'] : [])]
}
export function sheetLayout(width: number, height: number, sheetWidth: number, sheetHeight: number, margin: number, gap: number) {
  const columns = Math.floor((sheetWidth - margin * 2 + gap + 1e-8) / (width + gap)), rows = Math.floor((sheetHeight - margin * 2 + gap + 1e-8) / (height + gap))
  return { columns: Math.max(0, columns), rows: Math.max(0, rows), perPage: Math.max(0, columns) * Math.max(0, rows) }
}
