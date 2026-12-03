import { useRef, useState } from 'react'
import { Download, LoaderCircle, X } from 'lucide-react'
import { toast } from 'sonner'
import { sheetLayout, tagIssues, type TagDesign } from '@/lib/auto-tag'
import { message } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { TagSelect, TagNumber, TagTick } from './controls'
import type { TagExportOptions } from './export'
import { downloadTagBlob } from './files'

export function TagExportDialog({ open, setOpen, design, image, ready, onBusy }: { open: boolean, setOpen: (open: boolean) => void, design: TagDesign, image: HTMLImageElement | null, ready: boolean, onBusy: (busy: boolean) => void }) {
  const [options, setOptions] = useState<TagExportOptions>({ format: 'tags', dpi: 300, landscape: false, margin: 5, gap: 3, crop: false })
  const [progress, setProgress] = useState<number | null>(null), [error, setError] = useState(''), [result, setResult] = useState('')
  const abort = useRef<AbortController | null>(null)
  const issues = tagIssues(design), count = Math.max(1, design.rows.length), sheetWidth = options.format === 'a4' ? 210 : 215.9, sheetHeight = options.format === 'a4' ? 297 : 279.4
  const sheet = sheetLayout(design.widthMm, design.heightMm, options.landscape ? sheetHeight : sheetWidth, options.landscape ? sheetWidth : sheetHeight, options.margin, options.gap)
  const isSheet = options.format === 'letter' || options.format === 'a4', busy = progress !== null
  async function generate() {
    if (busy) return
    setError(''); setResult(''); setProgress(0); onBusy(true); abort.current = new AbortController()
    try {
      await document.fonts.ready
      const { exportTags } = await import('./export')
      const exported = await exportTags(structuredClone(design), image, options, setProgress, abort.current.signal)
      downloadTagBlob(exported.blob, exported.name)
      setResult(`Exported ${count} ${count === 1 ? 'tag' : 'tags'}.${exported.clipped ? ` ${exported.clipped} contain clipped text. Enlarge the text boxes or lower the font size before printing.` : ''}`)
      toast.success('Your name tags are ready')
    } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') setResult('Export cancelled.'); else setError(message(e)) }
    finally { setProgress(null); onBusy(false); abort.current = null }
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value) }}><DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Generate your name tags</DialogTitle><DialogDescription>{count} {count === 1 ? 'tag' : 'tags'} · {design.widthMm} × {design.heightMm} mm. Export uses your current edits.</DialogDescription></DialogHeader><fieldset disabled={busy} className="min-w-0 space-y-5"><div className="space-y-2"><Label>Download format</Label><TagSelect label="Download format" value={options.format} options={[{ value: 'tags', label: 'PDF — one tag per page' }, { value: 'letter', label: 'PDF — US Letter print sheets' }, { value: 'a4', label: 'PDF — A4 print sheets' }, { value: 'png', label: 'PNG images in a ZIP' }]} onChange={format => setOptions(o => ({ ...o, format: format as TagExportOptions['format'] }))} /></div><div className="space-y-2"><Label>Resolution</Label><TagSelect label="Export resolution" value={String(options.dpi)} options={[{ value: '300', label: '300 DPI — print quality' }, { value: '150', label: '150 DPI — smaller files' }]} onChange={dpi => setOptions(o => ({ ...o, dpi: Number(dpi) }))} /></div>{isSheet && <><TagTick label="Landscape sheet" checked={options.landscape} onChange={landscape => setOptions(o => ({ ...o, landscape }))} /><div className="grid grid-cols-2 gap-4"><TagNumber label="Sheet margin (mm)" value={options.margin} min={2} max={30} step={.5} onChange={margin => setOptions(o => ({ ...o, margin }))} /><TagNumber label="Gap between tags (mm)" value={options.gap} min={0} max={20} step={.5} onChange={gap => setOptions(o => ({ ...o, gap }))} /></div><TagTick label="Show cut marks" checked={options.crop} onChange={crop => setOptions(o => ({ ...o, crop }))} /><p className="rounded-xl bg-muted p-4 text-sm">{sheet.perPage ? `${sheet.perPage} tags per sheet · ${Math.ceil(count / sheet.perPage)} ${Math.ceil(count / sheet.perPage) === 1 ? 'sheet' : 'sheets'}` : 'This tag does not fit. Try landscape, smaller margins, or a smaller tag.'}</p><p className="text-xs leading-relaxed text-muted-foreground">Print at 100% / actual size. These are custom layouts, so match the dimensions and gaps to your paper before printing on pre-cut label sheets.</p></>}</fieldset>
    {!!issues.length && <ul className="space-y-1 rounded-xl bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}{!ready && <p className="text-xs text-muted-foreground">Waiting for the design image and selected fonts to load.</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{result && <p role="status" className="text-sm">{result}</p>}{busy ? <div className="space-y-3"><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} /></div><div className="flex items-center justify-between text-sm"><span role="status">Generating… {progress}%</span><Button variant="ghost" onClick={() => abort.current?.abort()}><X size={15} />Cancel export</Button></div></div> : <Button className="h-12 w-full" disabled={!!issues.length || !ready || (isSheet && !sheet.perPage)} onClick={() => void generate()}>{busy ? <LoaderCircle className="animate-spin" size={16} /> : <Download size={16} />}Generate {count} {count === 1 ? 'tag' : 'tags'}</Button>}</DialogContent></Dialog>
}
