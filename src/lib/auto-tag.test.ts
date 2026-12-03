import { it, expect } from 'vitest'
import { parseTagData, sheetLayout, tagText, tagIssues, newTagLayer, type TagDesign } from './auto-tag'

it('imports spreadsheet TSV and CSV with quoted commas, quotes, Unicode, and multiline values', () => {
  expect(parseTagData('\uFEFFName,Title\r\n"Blue, Cameron","Says ""hello"""\r\nAlex,"Line 1\nLine 2"\r\n')).toEqual({ headers: ['Name', 'Title'], rows: [['Blue, Cameron', 'Says "hello"'], ['Alex', 'Line 1\nLine 2']] })
  expect(parseTagData('Name\tTeam\nZoë\t東京\n\n')).toEqual({ headers: ['Name', 'Team'], rows: [['Zoë', '東京']] })
})
it('rejects ambiguous or malformed batch data instead of silently dropping names', () => {
  for (const csv of ['Name,Name\nA,B', 'Name,Title\nA', 'Name\n"Unclosed', 'Name\n"A"garbage', 'Name\n' + Array.from({ length: 201 }, (_, i) => `Person ${i}`).join('\n')]) expect(() => parseTagData(csv)).toThrow()
})
it('keeps fixed text stable, binds variable columns exactly, and uses empty-cell fallbacks', () => {
  const layer = newTagLayer('variable', 'Name')
  expect(tagText(layer, { headers: ['Name'] }, ['Cameron Blue'])).toBe('Cameron Blue')
  expect(tagText({ ...layer, text: 'Guest' }, { headers: ['Name'] }, [''])).toBe('Guest')
  expect(tagText({ ...layer, kind: 'fixed', text: 'Welcome' }, { headers: ['Name'] }, ['Alex'])).toBe('Welcome')
  expect(tagText(layer, { headers: [] })).toBe('{{Name}}')
})
it('blocks unbound exports and calculates real print-sheet capacity', () => {
  const design: TagDesign = { name: 'Test', widthMm: 88.9, heightMm: 57.15, background: '#ffffff', fit: 'contain', layers: [newTagLayer('variable', 'Name')], headers: ['Title'], rows: [['Host']] }
  expect(tagIssues(design)).toEqual(['Connect a data column for Name.'])
  expect(sheetLayout(88.9, 57.15, 215.9, 279.4, 5, 3)).toEqual({ columns: 2, rows: 4, perPage: 8 })
  expect(sheetLayout(300, 300, 210, 297, 5, 3).perPage).toBe(0)
})
