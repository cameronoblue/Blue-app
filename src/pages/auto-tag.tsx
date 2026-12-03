import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { useAction, useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { Tag, Plus, ArrowLeft, ArrowUpRight, Save, Download, Undo2, Redo2, Maximize2, Minimize2, ChevronLeft, ChevronRight, Trash2, LoaderCircle, Check, ImagePlus, Type } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Id } from '@/lib/backend'
import { clamp, newTagLayer, tagIssues, type TagDesign, type TagLayer } from '@/lib/auto-tag'
import { message } from '@/lib/format'
import { Loading } from '@/App'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { TagSelect, TagColor, TagNumber } from '@/features/auto-tag/controls'
import { TagInspector } from '@/features/auto-tag/inspector'
import { TagDataPanel } from '@/features/auto-tag/data-panel'
import { TagStage } from '@/features/auto-tag/stage'
import { TagExportDialog } from '@/features/auto-tag/export-dialog'
import { DESIGN_WIDTH, designHeight, fontAlias, loadTagImage, paintTag } from '@/features/auto-tag/render'
import { prepareTagDesign } from '@/features/auto-tag/files'

export function AutoTagPage() {
  const me = useQuery(api.accounts.me), navigate = useNavigate()
  const projects = useQuery(api.autoTag.list, me?.role === 'admin' ? {} : 'skip')
  const create = useMutation(api.autoTag.create), remove = useMutation(api.autoTag.remove)
  const [pending, setPending] = useState(false), [deleteId, setDeleteId] = useState<Id<'autoTagProjects'> | null>(null)
  const deleting = projects?.find(p => p._id === deleteId)
  if (!me) return <Loading />
  if (me.role !== 'admin') return <div className="panel space-y-3 p-8"><h1 className="page-title">Auto Tag</h1><p role="alert" className="text-sm text-muted-foreground">Auto Tag is available to admins.</p><Button variant="outline" render={<Link to="/apps" />}>Back to dashboard</Button></div>
  return <div className="space-y-7"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">ONE DESIGN. EVERY NAME.</p><h1 className="page-title">Auto Tag<span className="text-primary">.</span></h1><p className="page-subtitle">Design once. Connect your list. Create a whole room of name tags.</p></div><Button className="h-12" disabled={pending} onClick={async () => { setPending(true); try { const id = await create({}); navigate(`/auto-tag/${id}`) } catch (e) { toast.error(message(e)) } finally { setPending(false) } }}>{pending ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={17} />}New design</Button></div><div className="grid gap-4 rounded-2xl border bg-primary/5 p-6 sm:grid-cols-3">{[{ number: '01', title: 'Bring your design', text: 'Upload a PNG, JPG, WebP, or PDF background.' }, { number: '02', title: 'Make it personal', text: 'Position and style variable or fixed text boxes.' }, { number: '03', title: 'Create the whole batch', text: 'Import names, preview each tag, and download print-ready files.' }].map(step => <div key={step.number}><span className="text-xs font-semibold text-primary">{step.number}</span><h2 className="mt-2 text-sm font-semibold">{step.title}</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{step.text}</p></div>)}</div>
    {projects === undefined ? <Loading /> : !projects.length ? <div className="panel grid place-items-center gap-4 px-6 py-16 text-center"><span className="app-icon"><Tag size={30} /></span><h2 className="text-xl font-semibold">Start with a blank tag.</h2><p className="max-w-sm text-sm leading-relaxed text-muted-foreground">Your designs, uploaded artwork, and name lists stay in your admin workspace.</p></div> : <section className="grid gap-4 sm:grid-cols-2" aria-label="Saved tag designs">{projects.map(project => <article key={project._id} className="panel overflow-hidden"><Link to={`/auto-tag/${project._id}`} className="group block space-y-5 p-6"><div className="flex items-center justify-between"><span className="app-icon"><Tag size={24} /></span><ArrowUpRight size={18} className="text-muted-foreground transition-transform group-hover:translate-x-0.5" /></div><div><h2 className="break-words text-lg font-semibold">{project.name}</h2><p className="mt-2 text-xs text-muted-foreground">{project.widthMm} × {project.heightMm} mm · {project.layerCount} text boxes</p></div><div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{project.rowCount} data records</span><span>{new Date(project.updatedAt).toLocaleDateString()}</span></div></Link><div className="border-t px-4 py-2 text-right"><Button variant="ghost" className="h-9 text-xs text-muted-foreground" aria-label={`Delete design ${project.name}`} onClick={() => setDeleteId(project._id)}><Trash2 size={13} />Delete</Button></div></article>)}</section>}
    <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleteId(null) }}><DialogContent><DialogHeader><DialogTitle>Delete this design?</DialogTitle><DialogDescription>“{deleting?.name}” and its saved name list will be removed. Uploaded artwork and fonts stay in your library.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={pending} onClick={() => setDeleteId(null)}>Keep design</Button><Button variant="destructive" disabled={pending} onClick={async () => { if (!deleting) return; setPending(true); try { await remove({ id: deleting._id, revision: deleting.revision }); setDeleteId(null); toast.success('Design deleted') } catch (e) { toast.error(message(e)) } finally { setPending(false) } }}>Delete design</Button></DialogFooter></DialogContent></Dialog>
  </div>
}
export function AutoTagEditorPage() {
  const { id } = useParams(), me = useQuery(api.accounts.me)
  const data = useQuery(api.autoTag.get, me?.role === 'admin' ? { id: id as Id<'autoTagProjects'> } : 'skip')
  const assets = useQuery(api.autoTag.assets, me?.role === 'admin' ? {} : 'skip')
  if (me && me.role !== 'admin') return <p role="alert">Only admins can use Auto Tag.</p>
  if (!data || !assets) return <Loading />
  return <AutoTagEditor key={data.project._id} data={data} assets={assets} />
}
type EditorData = FunctionReturnType<typeof api.autoTag.get>
type Assets = FunctionReturnType<typeof api.autoTag.assets>
function AutoTagEditor({ data, assets }: { data: EditorData, assets: Assets }) {
  const saveMutation = useMutation(api.autoTag.save), upload = useAction(api.autoTag.upload), removeAsset = useMutation(api.autoTag.removeAsset)
  const [draft, setDraft] = useState<TagDesign>(() => ({ name: data.project.name, widthMm: data.project.widthMm, heightMm: data.project.heightMm, background: data.project.background, backgroundAssetId: data.project.backgroundAssetId, fit: data.project.fit, ...data.content }))
  const live = useRef(draft), history = useRef<TagDesign[]>([draft]), cursor = useRef(0)
  const [undoCount, setUndoCount] = useState(0), [redoCount, setRedoCount] = useState(0)
  const [revision, setRevision] = useState(data.project.revision), [savedJson, setSavedJson] = useState(() => JSON.stringify(draft))
  const [selected, setSelected] = useState<string | null>(null), [preview, setPreview] = useState(0), [zoom, setZoom] = useState(100), [focus, setFocus] = useState(false), [exportOpen, setExportOpen] = useState(false)
  const [saving, setSaving] = useState(false), [uploading, setUploading] = useState(false), [exporting, setExporting] = useState(false), [error, setError] = useState('')
  const [imageResource, setImageResource] = useState<{ url?: string, image: HTMLImageElement | null, error: string }>({ image: null, error: '' })
  const [fontResource, setFontResource] = useState<{ key: string, failed: string[], version: number }>({ key: '__pending__', failed: [], version: 0 })
  const backgroundUrl = assets.find(a => a.id === draft.backgroundAssetId)?.url ?? undefined
  const image = imageResource.url === backgroundUrl ? imageResource.image : null, imageError = imageResource.url === backgroundUrl ? imageResource.error : ''
  const fontKey = JSON.stringify(assets.filter(a => a.kind === 'font' && a.url && draft.layers.some(l => l.font === `font:${a.id}`)).map(a => ({ id: a.id, url: a.url! })))
  const fontsLoading = fontResource.key !== fontKey, fontsReady = fontResource.version, failedFonts = fontResource.failed
  const dirty = JSON.stringify(draft) !== savedJson, busy = saving || uploading || exporting
  const rowIndex = Math.min(preview, Math.max(0, draft.rows.length - 1)), row = draft.rows[rowIndex]
  const ready = (!draft.backgroundAssetId || !!image) && !imageError && !fontsLoading && !draft.layers.some(l => failedFonts.includes(l.font))
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => { if (!dirty) return; const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }; window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler) }, [dirty])
  useEffect(() => {
    let cancelled = false
    if (backgroundUrl) void loadTagImage(backgroundUrl).then(value => { if (!cancelled) setImageResource({ url: backgroundUrl, image: value, error: '' }) }).catch(e => { if (!cancelled) setImageResource({ url: backgroundUrl, image: null, error: message(e) }) })
    return () => { cancelled = true }
  }, [backgroundUrl])
  useEffect(() => {
    let cancelled = false; const faces: FontFace[] = []
    void (async () => {
      const failed: string[] = [], resources = JSON.parse(fontKey) as { id: string, url: string }[]
      await document.fonts.load('700 32px "Geist Variable"')
      await Promise.all(resources.map(async a => {
        try { const face = new FontFace(fontAlias(`font:${a.id}`), `url(${JSON.stringify(a.url)})`); await face.load(); if (!cancelled) { document.fonts.add(face); faces.push(face) } } catch { failed.push(`font:${a.id}`) }
      }))
      if (!cancelled) setFontResource(previous => ({ key: fontKey, failed, version: previous.version + 1 }))
    })().catch(e => { if (!cancelled) { setFontResource(previous => ({ key: fontKey, failed: [], version: previous.version + 1 })); setError(message(e)) } })
    return () => { cancelled = true; faces.forEach(face => document.fonts.delete(face)) }
  }, [fontKey])
  const warnings = useMemo(() => { if (!ready || fontsReady < 1) return []; const canvas = document.createElement('canvas'); canvas.width = DESIGN_WIDTH; canvas.height = Math.ceil(designHeight(draft)); return paintTag(canvas.getContext('2d')!, draft, image, row) }, [draft, image, row, ready, fontsReady])
  function commit() {
    const current = live.current
    if (JSON.stringify(current) === JSON.stringify(history.current[cursor.current])) return
    history.current = [...history.current.slice(0, cursor.current + 1), current].slice(-40); cursor.current = history.current.length - 1
    setUndoCount(cursor.current); setRedoCount(0)
  }
  function replace(next: TagDesign, record = true) { live.current = next; setDraft(next); if (record) commit() }
  function change(patch: Partial<TagDesign>) { replace({ ...live.current, ...patch }) }
  function patchLayer(patch: Partial<TagLayer>) { replace({ ...live.current, layers: live.current.layers.map(l => l.id === selected ? { ...l, ...patch } : l) }) }
  function moveLayer(layer: TagLayer) { replace({ ...live.current, layers: live.current.layers.map(l => l.id === layer.id ? layer : l) }, false) }
  function undo(direction: number) { const next = cursor.current + direction; if (next < 0 || next >= history.current.length) return; cursor.current = next; replace(history.current[next], false); setUndoCount(next); setRedoCount(history.current.length - 1 - next) }
  function add(kind: TagLayer['kind']) { const layer = newTagLayer(kind, live.current.headers[0] ?? ''); change({ layers: [...live.current.layers, layer] }); setSelected(layer.id) }
  async function save() {
    if (busy) return
    const current = live.current
    setSaving(true); setError('')
    try { const nextRevision = await saveMutation({ id: data.project._id, revision, ...current }); setRevision(nextRevision); setSavedJson(JSON.stringify(current)); toast.success('Design saved') } catch (e) { setError(message(e)) } finally { setSaving(false) }
  }
  async function uploadFile(file: File, kind: 'image' | 'font') {
    if (busy) return
    setUploading(true); setError('')
    try {
      if (kind === 'image') { const prepared = await prepareTagDesign(file), id = await upload({ bytes: prepared.bytes, name: prepared.name, kind }); change({ backgroundAssetId: id, heightMm: Number(clamp(live.current.widthMm * prepared.ratio, 10, 300).toFixed(2)) }) }
      else { if (file.size > 5 * 1024 * 1024) throw new Error('Upload a font under 5 MB.'); const id = await upload({ bytes: await file.arrayBuffer(), name: file.name.slice(0, 150), kind }); if (selected) patchLayer({ font: `font:${id}` }) }
      toast.success(kind === 'image' ? 'Design imported' : 'Font added to your library')
    } catch (e) { setError(message(e)) } finally { setUploading(false) }
  }
  const images = assets.filter(a => a.kind === 'image'), fonts = assets.filter(a => a.kind === 'font'), issues = tagIssues(draft)
  const fontOptions = fonts.map(a => ({ value: `font:${a.id}`, label: a.name + (failedFonts.includes(`font:${a.id}`) ? ' (could not load)' : '') }))
  return <div className={focus ? 'fixed inset-0 z-40 overflow-y-auto bg-background p-4 sm:p-7' : 'space-y-5'}><div className={focus ? 'mx-auto max-w-[1600px] space-y-5' : 'space-y-5'}>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><Link to="/auto-tag" className="inline-flex min-h-8 items-center gap-2 text-xs text-muted-foreground"><ArrowLeft size={14} />Auto Tag</Link><h1 className="mt-1 text-2xl font-semibold tracking-tight">Design studio<span className="text-primary">.</span></h1></div><div className="flex flex-wrap items-center gap-2"><span role="status" className="mr-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : <><Check size={13} />Saved</>}</span><Button variant="ghost" size="icon" aria-label="Undo design change" disabled={!undoCount || busy} onClick={() => undo(-1)}><Undo2 size={16} /></Button><Button variant="ghost" size="icon" aria-label="Redo design change" disabled={!redoCount || busy} onClick={() => undo(1)}><Redo2 size={16} /></Button><Button variant="outline" size="icon" aria-label={focus ? 'Exit design focus mode' : 'Expand design studio'} onClick={() => setFocus(!focus)}>{focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</Button><Button variant="outline" className="h-11" disabled={!dirty || busy} onClick={() => void save()}><Save size={15} />Save design</Button><Button className="h-11" disabled={busy} onClick={() => setExportOpen(true)}><Download size={15} />Export batch</Button></div></header>
    {error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}{data.project.revision > revision && !saving && <p className="rounded-xl bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">This design has a newer saved version. Copy any unsaved text you need, then reload before saving.</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[230px_minmax(0,1fr)_270px]">
      <div className="panel min-w-0 p-4"><Tabs defaultValue="design"><TabsList className="h-10 w-full"><TabsTrigger value="design">Design</TabsTrigger><TabsTrigger value="data">Data ({draft.rows.length})</TabsTrigger></TabsList><TabsContent value="design" className="mt-4 space-y-5"><fieldset disabled={busy} className="min-w-0 space-y-5"><div className="space-y-2"><Label htmlFor="tag-design-name" className="text-xs">Design name</Label><Input id="tag-design-name" className="h-10" value={draft.name} onChange={e => change({ name: e.target.value })} maxLength={100} /></div><div className="space-y-2"><Label htmlFor="tag-design-upload" className="text-xs">Upload design</Label><Input id="tag-design-upload" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" className="h-11 text-xs" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void uploadFile(file, 'image') }} /><p className="text-[11px] leading-relaxed text-muted-foreground">PNG, JPG, WebP, or PDF. PDFs import page 1 as a background. Upload a design without the names you want to replace.</p></div>{uploading && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle size={13} className="animate-spin" />Importing upload…</p>}{images.length > 0 && <div className="space-y-2"><Label className="text-xs">Background from your library</Label><TagSelect label="Saved design image" value={draft.backgroundAssetId ?? ''} options={[{ value: '', label: 'No image' }, ...images.map(a => ({ value: a.id, label: a.name }))]} onChange={id => change({ backgroundAssetId: id ? id as Id<'autoTagAssets'> : undefined })} /></div>}<div className="grid grid-cols-2 gap-3"><TagNumber label="Tag width (mm)" value={draft.widthMm} min={10} max={300} step={.1} onChange={widthMm => change({ widthMm })} /><TagNumber label="Tag height (mm)" value={draft.heightMm} min={10} max={300} step={.1} onChange={heightMm => change({ heightMm })} /></div><TagColor label="Tag background" value={draft.background} onChange={background => change({ background })} /><div className="space-y-2"><Label className="text-xs">Image fit</Label><TagSelect label="Background image fit" value={draft.fit} options={[{ value: 'contain', label: 'Contain — show whole design' }, { value: 'cover', label: 'Cover — fill tag, crop edges' }]} onChange={fit => change({ fit: fit as TagDesign['fit'] })} /></div><div className="space-y-2 border-t pt-4"><Label htmlFor="tag-font-upload" className="text-xs">Upload your own font</Label><Input id="tag-font-upload" type="file" accept=".ttf,.otf,.woff,.woff2" className="h-11 text-xs" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void uploadFile(file, 'font') }} /><p className="text-[11px] leading-relaxed text-muted-foreground">TTF, OTF, WOFF, or WOFF2, up to 5 MB. Use fonts you have permission to use.</p></div></fieldset>{assets.length > 0 && <details className="border-t pt-4"><summary className="cursor-pointer text-xs font-medium">Upload library ({assets.length}/200)</summary><div className="mt-3 max-h-56 space-y-2 overflow-y-auto">{assets.map(a => <div key={a.id} className="flex items-center gap-2 rounded-lg bg-muted/30 p-2"><span className="min-w-0 flex-1 truncate text-[10px]" title={a.name}>{a.name}</span><Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Remove upload ${a.name}`} disabled={busy || draft.backgroundAssetId === a.id || draft.layers.some(l => l.font === `font:${a.id}`)} onClick={async () => { try { await removeAsset({ id: a.id }); toast.success('Unused upload removed') } catch (e) { toast.error(message(e)) } }}><Trash2 size={12} /></Button></div>)}</div></details>}</TabsContent><TabsContent value="data" className="mt-4"><TagDataPanel design={draft} busy={busy} change={change} /></TabsContent></Tabs></div>
      <section className="min-w-0 space-y-4 xl:sticky xl:top-5" aria-label="Name tag preview"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">LIVE PREVIEW</p><p className="mt-1 text-xs text-muted-foreground">{draft.widthMm} × {draft.heightMm} mm</p></div><div className="w-32"><TagSelect label="Canvas zoom" value={String(zoom)} options={[50, 75, 100, 150, 200].map(v => ({ value: String(v), label: `${v}% zoom` }))} onChange={value => setZoom(Number(value))} /></div></div><TagStage design={draft} image={image} row={row} selected={selected} onSelect={setSelected} onChange={moveLayer} onCommit={commit} fontsReady={fontsReady} disabled={busy} zoom={zoom} />{!draft.layers.length && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-4"><span className="text-xs text-muted-foreground">Start with text or your design.</span><Button variant="outline" className="h-10 text-xs" disabled={busy} onClick={() => add('variable')}><Type size={14} />Add a variable text box</Button><ImagePlus size={18} className="ml-auto text-muted-foreground" /></div>}{draft.rows.length > 0 && <div className="flex items-center gap-2"><Button variant="outline" size="icon" className="shrink-0" aria-label="Previous tag record" disabled={rowIndex === 0} onClick={() => setPreview(rowIndex - 1)}><ChevronLeft size={16} /></Button><div className="min-w-0 flex-1"><TagSelect label="Preview record" value={String(rowIndex)} options={draft.rows.map((r, i) => ({ value: String(i), label: `${i + 1} / ${draft.rows.length} · ${(r[0] || 'Blank first column').slice(0, 45)}` }))} onChange={value => setPreview(Number(value))} /></div><Button variant="outline" size="icon" className="shrink-0" aria-label="Next tag record" disabled={rowIndex === draft.rows.length - 1} onClick={() => setPreview(rowIndex + 1)}><ChevronRight size={16} /></Button></div>}{imageError && <p role="alert" className="text-xs text-destructive">{imageError}</p>}{draft.layers.some(l => failedFonts.includes(l.font)) && <p role="alert" className="text-xs text-destructive">A selected font could not be loaded. Choose another font or upload a valid font file.</p>}{warnings.length > 0 && <p className="rounded-xl bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">Text is clipped in: {warnings.join(', ')}. Enlarge the box, lower the size, or enable auto-fit.</p>}{issues.length > 0 && <p className="text-xs leading-relaxed text-muted-foreground">{issues.join(' ')}</p>}<p className="text-[11px] leading-relaxed text-muted-foreground">Drag to move. Drag the corner to resize. Arrow keys nudge a selected box; Shift moves farther. Hold Alt while dragging to skip center snapping.</p></section>
      <TagInspector design={draft} selected={selected} fonts={fontOptions} busy={busy} update={patchLayer} select={setSelected} add={add} duplicate={() => { const layer = live.current.layers.find(l => l.id === selected); if (!layer) return; const copy = { ...layer, id: crypto.randomUUID(), x: Math.min(layer.x + .02, 1 - layer.width), y: Math.min(layer.y + .02, 1 - layer.height) }; change({ layers: [...live.current.layers, copy] }); setSelected(copy.id) }} remove={() => { change({ layers: live.current.layers.filter(l => l.id !== selected) }); setSelected(null) }} reorder={direction => { const layers = [...live.current.layers], index = layers.findIndex(l => l.id === selected), target = index + direction; if (index < 0 || target < 0 || target >= layers.length) return; [layers[index], layers[target]] = [layers[target], layers[index]]; change({ layers }) }} />
    </div>
    <TagExportDialog open={exportOpen} setOpen={setExportOpen} design={draft} image={image} ready={ready} onBusy={setExporting} />
    <Dialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open) blocker.reset?.() }}><DialogContent><DialogHeader><DialogTitle>Leave your unsaved design?</DialogTitle><DialogDescription>Your latest changes haven’t been saved. Keep editing to save them first.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => blocker.reset?.()}>Keep editing</Button><Button variant="destructive" onClick={() => blocker.proceed?.()}>Leave without saving</Button></DialogFooter></DialogContent></Dialog>
  </div></div>
}
