import { v } from 'convex/values'

export const tagLayer = v.object({
  id: v.string(), kind: v.union(v.literal('variable'), v.literal('fixed')),
  text: v.string(), field: v.string(), x: v.number(), y: v.number(), width: v.number(), height: v.number(),
  font: v.string(), size: v.number(), weight: v.number(), italic: v.boolean(), underline: v.boolean(), strike: v.boolean(),
  align: v.union(v.literal('left'), v.literal('center'), v.literal('right')),
  vertical: v.union(v.literal('top'), v.literal('middle'), v.literal('bottom')),
  color: v.string(), fill: v.string(), fillEnabled: v.boolean(), opacity: v.number(), rotation: v.number(),
  lineHeight: v.number(), spacing: v.number(), padding: v.number(), autoFit: v.boolean(), uppercase: v.boolean(), locked: v.boolean(),
})
export const tagSettings = {
  name: v.string(), widthMm: v.number(), heightMm: v.number(), background: v.string(),
  backgroundAssetId: v.optional(v.id('autoTagAssets')), fit: v.union(v.literal('contain'), v.literal('cover')),
}
export const tagData = { layers: v.array(tagLayer), headers: v.array(v.string()), rows: v.array(v.array(v.string())) }
