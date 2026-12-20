import { describe, expect, it } from 'vitest'
import { bepaalKeten, bouwQuery, ontdubbel, osmNaarWinkel } from './winkels'
import { laad, STANDAARD } from './opslag'
import { zoekPlaats } from '../data/regios'

describe('winkels', () => {
  it('herkent ketens', () => {
    expect(bepaalKeten({ name: 'Colruyt Beringen' })).toBe('Colruyt')
    expect(bepaalKeten({ brand: 'Albert Heijn' })).toBe('Albert Heijn')
    expect(bepaalKeten({ name: 'Buurtwinkel' })).toBeNull()
  })
  it('zet OSM-element om, ook voor ways met center', () => {
    const w = osmNaarWinkel(
      { type: 'way', id: 1, center: { lat: 51, lon: 5 }, tags: { name: 'Aldi', 'addr:street': 'Markt', 'addr:housenumber': '1' } },
      'beringen',
    )
    expect(w).toMatchObject({ id: 'way/1', keten: 'Aldi', adres: 'Markt 1' })
  })
  it('slaat elementen zonder naam of locatie over', () => {
    expect(osmNaarWinkel({ type: 'node', id: 2, lat: 1, lon: 1, tags: {} }, 'x')).toBeNull()
    expect(osmNaarWinkel({ type: 'node', id: 3, tags: { name: 'A' } }, 'x')).toBeNull()
  })
  it('bouwt een query en ontdubbelt', () => {
    expect(bouwQuery(zoekPlaats('beringen')!)).toContain('around:3500')
    const w = osmNaarWinkel({ type: 'node', id: 1, lat: 1, lon: 1, tags: { name: 'Lidl' } }, 'a')!
    expect(ontdubbel([w, w])).toHaveLength(1)
  })
  it('valt terug op standaard bij kapotte opslag', () => {
    expect(laad({ getItem: () => '{kapot' })).toEqual(STANDAARD)
  })
})
