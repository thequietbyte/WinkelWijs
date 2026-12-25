import { expect, it } from 'vitest'
import { bewaarInhouden, laadInhouden, maakInhoud, zonderInhoud } from './inhouden'
import { laatsteAankopen, maakCatalogus } from './tips'

const bon = { id: '1', winkel: { id: 'd', naam: 'Delhaize', keten: 'Delhaize', adres: '' }, datum: '2026-12-20', regels: [
  { naam: 'Tomaten', aantal: 2, eenheid: 'stuk' as const, prijs: 2 },
  { naam: 'Melk 1L', aantal: 1, eenheid: 'stuk' as const, prijs: 1 },
] }
const c = maakCatalogus([])

it('vraagt alleen wat de bon niet zegt, en rekent met het antwoord', () => {
  expect(zonderInhoud(laatsteAankopen([bon], c), {}).map((a) => a.naam)).toEqual(['Tomaten'])
  const antwoord = { 'delhaize:tomaten': maakInhoud(500, 'g') }
  const [tomaten] = laatsteAankopen([bon], c, antwoord)
  expect(tomaten).toMatchObject({ hoeveel: 1, per: { prijs: 4, maat: 'kg' } })
  expect(zonderInhoud([tomaten], antwoord)).toEqual([])
})
it('vraagt niet opnieuw na overslaan', () => {
  expect(zonderInhoud(laatsteAankopen([bon], c), { 'delhaize:tomaten': null })).toEqual([])
})
it('kent alle maten en weigert onzin', () => {
  expect(['g', 'kg', 'ml', 'l', 'stuks'].map((m) => maakInhoud(500, m))).toEqual([
    { hoeveel: 0.5, maat: 'kg' }, { hoeveel: 500, maat: 'kg' }, { hoeveel: 0.5, maat: 'l' }, { hoeveel: 500, maat: 'l' }, { hoeveel: 500, maat: 'stuk' },
  ])
  expect([maakInhoud(null, 'g'), maakInhoud(0, 'g')]).toEqual([null, null])
})
it('komt terug uit de opslag', () => {
  let bewaard = ''
  bewaarInhouden({ x: null }, { setItem: (_, v) => void (bewaard = v) })
  expect(laadInhouden({ getItem: () => bewaard })).toEqual({ x: null })
  expect(laadInhouden({ getItem: () => 'kapot' })).toEqual({})
})
