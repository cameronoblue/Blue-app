import { ConvexError, v } from 'convex/values'
import { action, internalQuery, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { requireAdmin } from './lib/access'
import schema from './schema'
import { tagSettings, tagData } from './autoTagModel'

const builtinFonts = ['Geist Variable', 'Arial', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact']
async function owned(ctx: QueryCtx | MutationCtx, id: Id<'autoTagProjects'>) {
  const user = await requireAdmin(ctx), project = await ctx.db.get(id)
  if (!project || project.ownerId !== user._id) throw new ConvexError('Design not found or not authorized.')
  return project
}
export const authorize = internalQuery({ args: {}, returns: v.null(), handler: async ctx => { await requireAdmin(ctx); return null } })
export const attachAsset = internalMutation({ args: { storageId: v.id('_storage'), name: v.string(), kind: v.union(v.literal('image'), v.literal('font')) }, returns: v.id('autoTagAssets'), handler: async (ctx, args) => {
  const user = await requireAdmin(ctx)
  const assets = await ctx.db.query('autoTagAssets').withIndex('by_ownerId', q => q.eq('ownerId', user._id)).take(201)
  if (assets.length >= 200) throw new ConvexError('Your asset library is full. Remove an unused upload first.')
  return ctx.db.insert('autoTagAssets', { ...args, ownerId: user._id })
} })
// Upload bytes through an authenticated action so clients cannot attach another
// admin's storage ID. The server creates the stored file and its ownership row.
export const upload = action({ args: { bytes: v.bytes(), name: v.string(), kind: v.union(v.literal('image'), v.literal('font')) }, returns: v.id('autoTagAssets'), handler: async (ctx, args): Promise<Id<'autoTagAssets'>> => {
  await ctx.runQuery(internal.autoTag.authorize, {})
  if (!args.name.trim() || args.name.length > 150 || !args.bytes.byteLength || args.bytes.byteLength > (args.kind === 'font' ? 5 : 8) * 1024 * 1024) throw new ConvexError('Use an image up to 8 MB or a font up to 5 MB.')
  const b = new Uint8Array(args.bytes), ascii = (start: number, end: number) => String.fromCharCode(...b.slice(start, end))
  let type = ''
  if (args.kind === 'image') {
    if (b[0] === 137 && ascii(1, 4) === 'PNG' && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10) type = 'image/png'
    else if (b[0] === 255 && b[1] === 216 && b[2] === 255) type = 'image/jpeg'
    else if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') type = 'image/webp'
  } else {
    if (ascii(0, 4) === 'OTTO') type = 'font/otf'
    else if (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) type = 'font/ttf'
    else if (ascii(0, 4) === 'wOFF') type = 'font/woff'
    else if (ascii(0, 4) === 'wOF2') type = 'font/woff2'
  }
  if (!type) throw new ConvexError('Choose a PNG, JPG, WebP, TTF, OTF, WOFF, or WOFF2 file. PDF designs are converted to an image when imported.')
  const storageId = await ctx.storage.store(new Blob([args.bytes], { type }))
  try { return await ctx.runMutation(internal.autoTag.attachAsset, { storageId, kind: args.kind, name: args.name.trim() }) }
  catch (e) { await ctx.storage.delete(storageId); throw e }
} })
const assetView = v.object({ id: v.id('autoTagAssets'), name: v.string(), kind: v.union(v.literal('image'), v.literal('font')), url: v.union(v.string(), v.null()) })
export const assets = query({ args: {}, returns: v.array(assetView), handler: async ctx => {
  const user = await requireAdmin(ctx)
  const assets = await ctx.db.query('autoTagAssets').withIndex('by_ownerId', q => q.eq('ownerId', user._id)).order('desc').take(200)
  return Promise.all(assets.map(async a => ({ id: a._id, name: a.name, kind: a.kind, url: await ctx.storage.getUrl(a.storageId) })))
} })
export const list = query({ args: {}, returns: v.array(schema.doc('autoTagProjects')), handler: async ctx => {
  const user = await requireAdmin(ctx)
  return ctx.db.query('autoTagProjects').withIndex('by_ownerId', q => q.eq('ownerId', user._id)).order('desc').take(100)
} })
export const get = query({ args: { id: v.id('autoTagProjects') }, returns: v.object({ project: schema.doc('autoTagProjects'), content: v.object(tagData) }), handler: async (ctx, { id }) => {
  const project = await owned(ctx, id)
  const data = await ctx.db.query('autoTagContents').withIndex('by_projectId', q => q.eq('projectId', id)).unique()
  if (!data) throw new ConvexError('Design content is missing.')
  return { project, content: { layers: data.layers, headers: data.headers, rows: data.rows } }
} })
export const create = mutation({ args: {}, returns: v.id('autoTagProjects'), handler: async ctx => {
  const user = await requireAdmin(ctx)
  if ((await ctx.db.query('autoTagProjects').withIndex('by_ownerId', q => q.eq('ownerId', user._id)).take(101)).length >= 100) throw new ConvexError('You can keep up to 100 designs. Remove an old design first.')
  const id = await ctx.db.insert('autoTagProjects', { ownerId: user._id, name: 'Untitled name tags', widthMm: 88.9, heightMm: 57.15, background: '#ffffff', fit: 'contain', revision: 0, updatedAt: Date.now(), rowCount: 0, layerCount: 0, fontAssetIds: [] })
  await ctx.db.insert('autoTagContents', { projectId: id, layers: [], headers: [], rows: [] })
  return id
} })
function finite(n: number, min: number, max: number) { return Number.isFinite(n) && n >= min && n <= max }
const hex = (s: string) => /^#[0-9a-f]{6}$/i.test(s)
export const save = mutation({ args: { id: v.id('autoTagProjects'), revision: v.number(), ...tagSettings, ...tagData }, returns: v.number(), handler: async (ctx, args) => {
  const project = await owned(ctx, args.id)
  if (args.revision !== project.revision) throw new ConvexError('This design changed in another window. Reload to get the latest version before saving.')
  const name = args.name.trim()
  if (!name || name.length > 100 || !finite(args.widthMm, 10, 300) || !finite(args.heightMm, 10, 300) || !hex(args.background)) throw new ConvexError('Use a name up to 100 characters and tag dimensions from 10 to 300 mm.')
  if (args.layers.length > 40 || args.headers.length > 30 || args.rows.length > 200 || new TextEncoder().encode(JSON.stringify({ layers: args.layers, headers: args.headers, rows: args.rows })).length > 400000) throw new ConvexError('Use up to 40 text boxes, 30 columns, and 200 records, with at most 400 KB of text data.')
  if (new Set(args.headers).size !== args.headers.length || args.headers.some(h => !h.trim() || h.length > 80) || args.rows.some(r => r.length !== args.headers.length || r.some(c => c.length > 500))) throw new ConvexError('Use unique, nonempty column names and cells up to 500 characters. Each row must match the header.')
  if (new Set(args.layers.map(l => l.id)).size !== args.layers.length) throw new ConvexError('Text box IDs must be unique.')
  const fontIds = new Set<Id<'autoTagAssets'>>()
  for (const l of args.layers) {
    if (!/^[0-9a-f-]{36}$/i.test(l.id) || l.text.length > 2000 || l.field.length > 80 || !finite(l.x, 0, 1) || !finite(l.y, 0, 1) || !finite(l.width, .01, 1) || !finite(l.height, .01, 1) || l.x + l.width > 1.00001 || l.y + l.height > 1.00001 || !finite(l.size, 5, 200) || ![400, 500, 600, 700, 800, 900].includes(l.weight) || !finite(l.rotation, -180, 180) || !finite(l.opacity, 0, 1) || !finite(l.lineHeight, .8, 3) || !finite(l.spacing, -2, 20) || !finite(l.padding, 0, 20) || !hex(l.color) || !hex(l.fill)) throw new ConvexError('A text box has invalid position or text styling.')
    if (l.font.startsWith('font:')) {
      const id = ctx.db.normalizeId('autoTagAssets', l.font.slice(5))
      if (!id) throw new ConvexError('Invalid font.')
      fontIds.add(id)
    } else if (!builtinFonts.includes(l.font)) throw new ConvexError('Choose a supported font or upload your own.')
  }
  for (const id of fontIds) { const asset = await ctx.db.get(id); if (!asset || asset.ownerId !== project.ownerId || asset.kind !== 'font') throw new ConvexError('Font not found or not authorized.') }
  if (args.backgroundAssetId) { const asset = await ctx.db.get(args.backgroundAssetId); if (!asset || asset.ownerId !== project.ownerId || asset.kind !== 'image') throw new ConvexError('Design image not found or not authorized.') }
  const content = await ctx.db.query('autoTagContents').withIndex('by_projectId', q => q.eq('projectId', args.id)).unique()
  if (!content) throw new ConvexError('Design content is missing.')
  await ctx.db.patch(args.id, { name, widthMm: args.widthMm, heightMm: args.heightMm, background: args.background, backgroundAssetId: args.backgroundAssetId, fit: args.fit, revision: project.revision + 1, updatedAt: Date.now(), rowCount: args.rows.length, layerCount: args.layers.length, fontAssetIds: [...fontIds] })
  await ctx.db.patch(content._id, { layers: args.layers, headers: args.headers, rows: args.rows })
  return project.revision + 1
} })
export const remove = mutation({ args: { id: v.id('autoTagProjects'), revision: v.number() }, returns: v.null(), handler: async (ctx, { id, revision }) => {
  const project = await owned(ctx, id)
  if (revision !== project.revision) throw new ConvexError('This design changed. Reload before removing it.')
  const content = await ctx.db.query('autoTagContents').withIndex('by_projectId', q => q.eq('projectId', id)).unique()
  if (content) await ctx.db.delete(content._id)
  await ctx.db.delete(id)
  return null
} })
export const removeAsset = mutation({ args: { id: v.id('autoTagAssets') }, returns: v.null(), handler: async (ctx, { id }) => {
  const user = await requireAdmin(ctx), asset = await ctx.db.get(id)
  if (!asset || asset.ownerId !== user._id) throw new ConvexError('Upload not found or not authorized.')
  const projects = await ctx.db.query('autoTagProjects').withIndex('by_ownerId', q => q.eq('ownerId', user._id)).take(100)
  if (projects.some(p => p.backgroundAssetId === id || p.fontAssetIds.includes(id))) throw new ConvexError('This upload is still used by a saved design.')
  await ctx.storage.delete(asset.storageId); await ctx.db.delete(id)
  return null
} })
