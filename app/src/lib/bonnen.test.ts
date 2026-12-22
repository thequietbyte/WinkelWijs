import { describe, expect, it } from 'vitest'
import { alsInvoer, euro, leesGetal, rond } from './bedrag'
import { bewaarBonnen, bonnenPerMaand, bonTotaal, gemiddeldePerMaand, laadBonnen, perMaand, perWinkel, schuifMaand, vandaag, zoekDubbel, type Bon } from './bonnen'
import { zonderPlaatsen } from './opslag'

const colruyt = { id: 'c', naam: 'Colruyt', keten: 'Colruyt', adres: '' }
const aldi = { id: 'a', naam: 'ALDI', keten: 'Aldi', adres: '' }
const bon = (id: string, winkel: Bon['winkel'], datum: string, ...prijzen: number[]): Bon => ({
  id,
  winkel,
  datum,
  regels: prijzen.map((prijs) => ({ naam: 'x', aantal: 1, eenheid: 'stuk', prijs })),
})
const bonnen = [
  bon('1', aldi, '2026-12-04', 5),
  bon('2', colruyt, '2026-12-05', 10, 2.5),
  bon('3', colruyt, '2026-12-19', 20),
  bon('4', colruyt, '2026-11-28', 7),
]

describe('bedragen', () => {
  it('leest en toont Belgische bedragen', () => {
    expect(leesGetal('2,39')).toBe(2.39)
    expect(leesGetal('€ 2.39')).toBe(2.39)
    expect(leesGetal('-0,50')).toBe(-0.5)
    expect(leesGetal('abc')).toBeNull()
    expect(leesGetal('')).toBeNull()
    expect(euro(1234.5)).toBe('€\u00a01.234,50')
    expect(euro(-0.5)).toBe('−€\u00a00,50')
  })
  it('rondt af op centen, ook bij halve centen en kortingen', () => {
    expect(rond(1.005)).toBe(1.01)
    expect(rond(-1.005)).toBe(-1.01)
  })
  it('verliest geen decimalen in invoervelden', () => {
    expect(alsInvoer(2.5)).toBe('2,50')
    expect(alsInvoer(0.845)).toBe('0,845')
    expect(alsInvoer(3, 0)).toBe('3')
  })
})

describe('overzicht', () => {
  it('telt per winkel op binnen een maand, hoogste eerst', () => {
    expect(perWinkel(bonnen, '2026-12').map((g) => [g.winkel.naam, g.aantal, g.totaal])).toEqual([
      ['Colruyt', 2, 32.5],
      ['ALDI', 1, 5],
    ])
  })
  it('telt een heel jaar op per winkel', () => {
    const metOud = [...bonnen, bon('5', aldi, '2025-12-31', 99)]
    expect(perWinkel(metOud, '2026').map((g) => [g.winkel.naam, g.aantal, g.totaal])).toEqual([
      ['Colruyt', 3, 39.5],
      ['ALDI', 1, 5],
    ])
  })
  it('toont de maanden van een jaar vanaf de eerste bon tot nu, ook lege', () => {
    const lijst = [...bonnen, bon('5', aldi, '2026-09-30', 8)]
    const maanden = perMaand(lijst, '2026', '2026-12')
    expect(maanden.map((m) => [m.maand, m.totaal])).toEqual([
      ['2026-09', 8],
      ['2026-10', 0],
      ['2026-11', 7],
      ['2026-12', 37.5],
    ])
    expect(gemiddeldePerMaand(maanden, '2026-12')).toBe(5)
    expect(gemiddeldePerMaand(perMaand(bonnen, '2026', '2026-12'), '2026-12')).toBeNull()
    expect(perMaand(lijst, '2027', '2027-02').map((m) => m.maand)).toEqual(['2027-01', '2027-02'])
  })
  it('toont alle bonnen van een winkel per maand, nieuwste eerst', () => {
    expect(bonnenPerMaand(bonnen, 'c').map((m) => [m.maand, m.totaal, m.bonnen.map((b) => b.id)])).toEqual([
      ['2026-12', 32.5, ['3', '2']],
      ['2026-11', 7, ['4']],
    ])
  })
  it('rekent gewicht mee', () => {
    expect(bonTotaal({ regels: [{ naam: 'Kip', aantal: 0.845, eenheid: 'kg', prijs: 11.95 }] })).toBe(10.1)
  })
  it('herkent een bon die al bewaard is, maar niet zichzelf', () => {
    const zelfde = { id: null, winkelId: 'c', datum: '2026-12-05', totaal: 12.5 }
    expect(zoekDubbel(bonnen, zelfde)?.id).toBe('2')
    expect(zoekDubbel(bonnen, { ...zelfde, id: '2' })).toBeUndefined()
    expect(zoekDubbel(bonnen, { ...zelfde, totaal: 12.51 })).toBeUndefined()
  })
  it('schuift maanden over de jaargrens', () => {
    expect(schuifMaand('2026-01', -1)).toBe('2025-12')
    expect(schuifMaand('2026-12', 1)).toBe('2027-01')
  })
  it('gebruikt de lokale datum', () => {
    expect(vandaag(new Date(2026, 11, 2, 0, 30))).toBe('2026-12-02')
  })
})

describe('opslag', () => {
  it('bewaart en laadt bonnen, en overleeft kapotte gegevens', () => {
    let inhoud: string | null = null
    const opslag = { getItem: () => inhoud, setItem: (_: string, v: string) => void (inhoud = v) }
    bewaarBonnen(bonnen, opslag)
    expect(laadBonnen(opslag)).toEqual(bonnen)
    inhoud = '{kapot'
    expect(laadBonnen(opslag)).toEqual([])
  })
  it('haalt winkels weg uit een plaats die niet meer gekozen is', () => {
    const winkels = [
      { id: 'b1', plaatsId: 'beringen' },
      { id: 'p1', plaatsId: 'paal' },
    ]
    const i = { plaatsIds: ['paal'], hoofdWinkelId: 'b1', extraWinkelIds: ['p1'], meetellen: {} }
    expect(zonderPlaatsen(i, winkels)).toEqual({ plaatsIds: ['paal'], hoofdWinkelId: 'p1', extraWinkelIds: [], meetellen: {} })
    expect(zonderPlaatsen({ ...i, extraWinkelIds: [] }, winkels).hoofdWinkelId).toBeNull()
    // winkels nog niet geladen: niets weggooien
    expect(zonderPlaatsen(i, []).hoofdWinkelId).toBe('b1')
  })
})
