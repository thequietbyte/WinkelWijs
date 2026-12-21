import { describe, expect, it } from 'vitest'
import { afstand, bepaalKeten, bouwNominatimUrl, bouwQuery, haalWinkels, nominatimNaarWinkel, ontdubbel, osmNaarWinkel } from './winkels'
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

describe('haalWinkels', () => {
  const beringen = zoekPlaats('beringen')!
  const paal = zoekPlaats('paal')!
  const winkel = (id: string, plaatsId: string, naam = id) => ({ id, naam, keten: null, adres: '', lat: 0, lon: 0, plaatsId })
  const antwoord = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

  it('gebruikt het vooraf opgehaalde bestand zonder OpenStreetMap te vragen', async () => {
    const urls: string[] = []
    const f = (async (u: string) => {
      urls.push(u)
      return antwoord({ bijgewerkt: 'x', winkels: [winkel('a', 'beringen'), winkel('b', 'paal')] })
    }) as typeof fetch
    const w = await haalWinkels([beringen], undefined, f)
    expect(w.map((x) => x.id)).toEqual(['a'])
    expect(urls).toEqual(['/data/winkels.json'])
  })

  it('vraagt ontbrekende plaatsen live op en probeert een reserveserver', async () => {
    const urls: string[] = []
    const f = (async (u: string) => {
      urls.push(u)
      if (u === '/data/winkels.json') return antwoord({ bijgewerkt: 'x', winkels: [winkel('a', 'beringen')] })
      if (u.includes('nominatim')) return antwoord({}, 503)
      if (u.includes('overpass-api.de')) return antwoord({}, 504)
      return antwoord({ elements: [{ type: 'node', id: 7, lat: 1, lon: 1, tags: { name: 'Aldi Paal' } }] })
    }) as typeof fetch
    const w = await haalWinkels([beringen, paal], undefined, f)
    expect(w.map((x) => x.id).sort()).toEqual(['a', 'node/7'])
    expect(urls.filter((u) => u.includes('overpass'))).toHaveLength(2)
    expect(urls.some((u) => u.includes('nominatim'))).toBe(true)
  })
})

describe('nominatim', () => {
  const beringen = zoekPlaats('beringen')!
  it('bouwt een begrensde zoekopdracht rond de plaats', () => {
    const u = new URL(bouwNominatimUrl(beringen))
    expect(u.searchParams.get('q')).toBe('[supermarket]')
    expect(u.searchParams.get('bounded')).toBe('1')
  })
  it('zet een resultaat om en laat winkels buiten de straal weg', () => {
    const dichtbij = nominatimNaarWinkel(
      { osm_type: 'way', osm_id: 5, lat: '51.05', lon: '5.225', name: 'ALDI', address: { road: 'Markt', house_number: '2', postcode: '3580', town: 'Beringen' } },
      beringen,
    )
    expect(dichtbij).toMatchObject({ id: 'way/5', keten: 'Aldi', adres: 'Markt 2, 3580 Beringen' })
    expect(nominatimNaarWinkel({ osm_type: 'node', osm_id: 6, lat: '51.2', lon: '5.5', name: 'Lidl' }, beringen)).toBeNull()
  })
  it('berekent afstanden', () => {
    expect(Math.round(afstand(51, 5, 51.01, 5) / 100)).toBe(11)
  })
})
