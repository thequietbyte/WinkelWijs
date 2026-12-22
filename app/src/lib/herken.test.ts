import { describe, expect, it } from 'vitest'
import { maakHerkenner } from './herken'
import type { Product } from './prijslijst'

const p = (id: string, merk: string, naam: string, prijs: number): Product => ({ id, merk, naam, prijs, inhoud: '', groep: '', per: { prijs, maat: 'kg' } })
const zoek = maakHerkenner([
  p('33575', "LAY'S", 'MAX Naturel 275g', 2.15),
  p('6776', 'CHOCOMEL', 'De Enige Echte PET 30cl', 1.29),
  p('36728', 'BONI', 'passata rustica glas 690g', 1.49),
  p('1001', 'EVERYDAY', 'olie zonnebloem 1L', 1.99),
  p('1002', 'EVERYDAY', 'olie zonnebloem 2L', 3.75),
])
const id = (naam: string, prijs: number, nr?: string) => zoek({ naam, prijs, nr })?.id ?? null

describe('maakHerkenner', () => {
  it('vindt een naam die letterlijk klopt', () => expect(id('Boni passata rustica glas 690g', 1)).toBe('36728'))
  it('vindt een misgelezen naam', () => {
    expect(id('BONI passeta rustica glas 690g', 1)).toBe('36728')
    expect(id("LAY'S MAX Naturel 2759", 1)).toBe('33575')
  })
  it('vindt met het artikelnummer ook een product dat intussen anders heet', () => {
    expect(id('CHOCOMEL chocolademelk PET 30cl', 1.29, '6776')).toBe('6776')
    expect(id('CHOCOMEL chocolademelk PET 30cl', 1.29)).toBeNull()
  })
  it('gelooft een misgelezen nummer niet als de naam iets anders zegt', () => {
    expect(id('BONI passata rustica glas 690g', 1.49, '6776')).toBe('36728')
    expect(id('Verse zalmfilet met dille', 9.99, '6776')).toBeNull()
  })
  it('houdt een andere inhoud uit elkaar, tenzij de prijs klopt', () => {
    expect(id('BONI passata rustica glas 350g', 0.89)).toBeNull()
    expect(id('BONI passata rustica glas 600g', 1.49)).toBe('36728')
    expect(id('EVERYDAY olie zonneblom L', 1.99)).toBeNull()
  })
  it('raadt niet bij een korte naam', () => expect(id('Boni', 1.49)).toBeNull())
})
