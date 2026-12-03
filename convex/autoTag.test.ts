/// <reference types="vite/client" />
import { it, expect } from 'vitest'
import { convexTest } from 'convex-test'
import schema from './schema'
import { api } from './_generated/api'
import { newTagLayer } from '../src/lib/auto-tag'
const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])
const png = () => Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)).buffer
async function fixture() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async ctx => ({ owner: await ctx.db.insert('users', { username: 'Owner', role: 'admin' }), other: await ctx.db.insert('users', { username: 'Other', role: 'admin' }), member: await ctx.db.insert('users', { username: 'Member', role: 'member' }) }))
  const owner = t.withIdentity({ subject: `${ids.owner}|session` }), other = t.withIdentity({ subject: `${ids.other}|session` }), member = t.withIdentity({ subject: `${ids.member}|session` })
  const id = await owner.mutation(api.autoTag.create, {})
  const args = { id, revision: 0, name: 'Conference tags', widthMm: 88.9, heightMm: 57.15, background: '#ffffff', fit: 'contain' as const, layers: [newTagLayer('variable', 'Name')], headers: ['Name', 'Title'], rows: [['Cameron Blue', 'Host'], ['Alex', 'Guest']] }
  return { t, owner, other, member, id, args }
}
it('keeps Auto Tag projects, uploads, and reads restricted to their owning admin', async () => {
  const { t, owner, other, member, id, args } = await fixture()
  await expect(t.mutation(api.autoTag.create, {})).rejects.toThrow(/Not authorized/)
  await expect(member.mutation(api.autoTag.create, {})).rejects.toThrow(/Admin/)
  await expect(member.query(api.autoTag.list, {})).rejects.toThrow(/Admin/)
  await expect(other.query(api.autoTag.get, { id })).rejects.toThrow(/not authorized/)
  await expect(t.query(api.autoTag.get, { id })).rejects.toThrow(/Not authorized/)
  await expect(other.mutation(api.autoTag.save, args)).rejects.toThrow(/not authorized/)
  await expect(other.mutation(api.autoTag.remove, { id, revision: 0 })).rejects.toThrow(/not authorized/)
  expect(await other.query(api.autoTag.list, {})).toEqual([])
  expect((await owner.query(api.autoTag.list, {}))[0]._id).toBe(id)
  await expect(t.action(api.autoTag.upload, { bytes: png(), name: 'design.png', kind: 'image' })).rejects.toThrow(/Not authorized/)
  await expect(member.action(api.autoTag.upload, { bytes: png(), name: 'design.png', kind: 'image' })).rejects.toThrow(/Admin/)
})
it('saves design/data together and refuses stale edits instead of overwriting another window', async () => {
  const { owner, id, args } = await fixture()
  expect(await owner.mutation(api.autoTag.save, args)).toBe(1)
  const saved = await owner.query(api.autoTag.get, { id })
  expect(saved.content).toEqual({ layers: args.layers, headers: args.headers, rows: args.rows })
  expect(saved.project).toMatchObject({ name: args.name, rowCount: 2, layerCount: 1, revision: 1 })
  await expect(owner.mutation(api.autoTag.save, { ...args, name: 'Stale edit' })).rejects.toThrow(/another window/)
  expect((await owner.query(api.autoTag.get, { id })).project.name).toBe(args.name)
  await expect(owner.mutation(api.autoTag.remove, { id, revision: 0 })).rejects.toThrow(/changed/)
})
it('creates owned image/font assets and prevents borrowing, deleting, or exposing another admin’s uploads', async () => {
  const { owner, other, member, id, args } = await fixture()
  const asset = await owner.action(api.autoTag.upload, { bytes: png(), name: 'design.png', kind: 'image' })
  const foreign = await other.action(api.autoTag.upload, { bytes: png(), name: 'foreign.png', kind: 'image' })
  const foreignFont = await other.action(api.autoTag.upload, { bytes: new Uint8Array([0, 1, 0, 0, 1, 2]).buffer, name: 'font.ttf', kind: 'font' })
  await expect(owner.mutation(api.autoTag.save, { ...args, backgroundAssetId: foreign })).rejects.toThrow(/not authorized/)
  await expect(owner.mutation(api.autoTag.save, { ...args, layers: [{ ...args.layers[0], font: `font:${foreignFont}` }] })).rejects.toThrow(/not authorized/)
  await expect(other.mutation(api.autoTag.removeAsset, { id: asset })).rejects.toThrow(/not authorized/)
  await expect(member.query(api.autoTag.assets, {})).rejects.toThrow(/Admin/)
  const own = await owner.query(api.autoTag.assets, {})
  expect(own).toHaveLength(1); expect(own[0]).toMatchObject({ id: asset, kind: 'image' }); expect(own[0].url).toBeTruthy()
  await owner.mutation(api.autoTag.save, { ...args, backgroundAssetId: asset })
  await expect(owner.mutation(api.autoTag.removeAsset, { id: asset })).rejects.toThrow(/still used/)
  await owner.mutation(api.autoTag.remove, { id, revision: 1 })
  await owner.mutation(api.autoTag.removeAsset, { id: asset })
  expect(await owner.query(api.autoTag.assets, {})).toEqual([])
})
it('validates file signatures, bounds, data shape, fonts, and layer geometry', async () => {
  const { owner, args } = await fixture()
  await expect(owner.action(api.autoTag.upload, { bytes: new Uint8Array([1, 2, 3]).buffer, name: 'fake.png', kind: 'image' })).rejects.toThrow(/Choose a PNG/)
  for (const patch of [{ widthMm: 0 }, { heightMm: Infinity }, { background: 'red' }, { headers: ['Name', 'Name'] }, { rows: [['Ragged']] }, { rows: Array.from({ length: 201 }, () => ['Name', 'Title']) }, { layers: [{ ...args.layers[0], x: .9 }] }, { layers: [{ ...args.layers[0], font: 'arbitrary font' }] }, { layers: [args.layers[0], args.layers[0]] }]) await expect(owner.mutation(api.autoTag.save, { ...args, ...patch })).rejects.toThrow()
  expect((await owner.query(api.autoTag.get, { id: args.id })).project.revision).toBe(0)
})
