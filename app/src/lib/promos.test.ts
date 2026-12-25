import { describe, expect, it } from 'vitest'
import { leesAldiPromos } from './aldi'
import type { Bon } from './bonnen'
import { leesColruytPromos } from './colruyt'
import { leesLidl } from './lidl'
import { maakMelding } from './melding'
import { geldigePromos, kortingLabel, promoAfwijzen, vaakGekocht, zoekPromos, type Promo } from './promos'
import { maakCatalogus } from './tips'

const VANDAAG = '2026-12-22'

describe('kortingLabel', () => {
  it.each([
    ['-20%', 0.79, 0.99, '-20%'],
    ['ACTIE 1 + 1 GRATIS', 2.65, null, '1 + 1 gratis'],
    ['1+1 GRATIS', 1.29, 2.58, '1 + 1 gratis'],
    ['2de aan –50%', 5.98, 7.98, '2e aan -50%'],
    ['3 VOOR', 2.99, 3.87, '3 voor'],
    ['', 1.29, 1.69, '-23%'],
    ['PROMO', 5, 6.25, '-20%'],
    // Geen bewijs dat je minder betaalt
    ['OP=OP', 5, null, ''],
    ['ACTIE', 14.99, null, ''],
    ['', 0.59, 0.59, ''],
    ['2 voor', 3, null, ''],
  ])('%s, %s in plaats van %s', (tekst, prijs, van, uit) => expect(kortingLabel(tekst, prijs, van)).toBe(uit))
})

describe('leesAldiPromos', () => {
  const tegel = (naam: string, prijs: string, extra: string) =>
    `<div class="product-tile" role="link"><h2 data-testid="product-name">${naam}</h2>${extra}<span data-testid="tag-current-price-amount">${prijs}</span><span data-testid="tag-base-price">per kg<!-- --> = 1.98</span><a href="https://www.aldi.be/product/${naam}-1.html"></a></div>`
  const van = (p: string, label: string) => `<span title="x" data-testid="tag-promo-label">${label}</span><span class="s" data-testid="tag-cross-price-label"><span>${p}</span></span>`
  const html = `<h2>App-promo&#x27;s van maandag 21/12 t.e.m. zaterdag 26/12</h2>${tegel('brood', '0.79', van('0.99', '-20%'))}
    <h2>Aanbiedingen van zaterdag 2/1</h2>${tegel('kaas', '3', van('4', 'PROMO'))}${tegel('lamp', '3', '<span data-testid="tag-promo-label">OP=OP</span>')}`
  it('leest datums, korting en app-promo’s', () => {
    expect(leesAldiPromos(html, VANDAAG, (id) => (id.includes('kaas') ? 'zuivel' : ''))).toMatchObject([
      { id: '/product/brood-1.html', prijs: 0.79, van: 0.99, label: '-20%', begin: '2026-12-21', einde: '2026-12-26', app: 'Aldi-app', per: { prijs: 1.98, maat: 'kg' } },
      { naam: 'kaas', label: '-25%', begin: '2027-01-02', einde: null, groep: 'zuivel' },
    ])
    expect(leesAldiPromos(html, VANDAAG)[1]).not.toHaveProperty('app')
  })
})

describe('leesLidl', () => {
  const blok = (o: object) => `<div data-grid-data="${JSON.stringify(o).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`
  const basis = { canonicalUrl: '/p/nl-BE/x/p1', storeStartDate: 1797807600, storeEndDate: 1798325999, keyfacts: { wonCategoryPrimary: 'A/B/Dranken/Fris' } }
  it('leest gewone acties', () => {
    const p = { ...basis, fullTitle: 'SCHWEPPES Frisdrank', brand: { name: 'SCHWEPPES' }, price: { price: 8.67, oldPrice: 11.56, discount: { discountText: 'ACTIE 3 + 1 GRATIS' }, basePrice: { text: '4 x 1,5 l - 1,45 EUR/l' } } }
    expect(leesLidl(blok(p))).toEqual([
      { keten: 'Lidl', id: '/p/nl-BE/x/p1', merk: 'SCHWEPPES', naam: 'Frisdrank', inhoud: '4 x 1,5 l', groep: 'Dranken/Fris', prijs: 8.67, van: 11.56, label: '3 + 1 gratis', per: { prijs: 1.45, maat: 'l' }, begin: '2026-12-21', einde: '2026-12-26' },
    ])
  })
  it('leest acties met Lidl Plus en slaat gewone prijzen over', () => {
    const plus = { ...basis, fullTitle: 'Lychees', lidlPlus: [{ price: { price: 3.99, oldPrice: 7.98, basePrice: { text: '1 kg' } }, highlightText: '-50%' }] }
    const gewoon = { ...basis, canonicalUrl: '/p/nl-BE/y/p2', fullTitle: 'Forel', price: { price: 6.99, oldPrice: 0, discount: { discountText: 'ACTIE' } } }
    expect(leesLidl(blok(plus) + blok(gewoon))).toMatchObject([{ naam: 'Lychees', app: 'Lidl Plus-app', label: '-50%', per: { prijs: 3.99, maat: 'kg' } }])
  })
})

it('leesColruytPromos houdt alleen lopende promoties', () => {
  const p = (nr: string, inPromo: boolean, einde: string) => ({
    LongName: `BONI melk ${nr}`, brand: 'BONI', commercialArticleNumber: nr, isPriceAvailable: true, inPromo,
    price: { basicPrice: 1, measurementUnit: 'L', measurementUnitPrice: 1 }, promotion: [{ publicationStartDate: '16-12-2026', publicationEndDate: einde }],
  })
  expect(leesColruytPromos([p('1', true, '31-12-2026'), p('2', false, '31-12-2026'), p('3', true, '20-12-2026')], VANDAAG)).toMatchObject([
    { id: '1', label: '', van: null, begin: '2026-12-16', einde: '2026-12-31' },
  ])
})

it('leesColruytPromos kent de korting als de prijs voor de promotie hoger was', () => {
  const p = (nr: string) => ({
    LongName: 'BONI melk', commercialArticleNumber: nr, isPriceAvailable: true, inPromo: true,
    price: { basicPrice: 3, measurementUnit: 'L', measurementUnitPrice: 3 }, promotion: [{ publicationStartDate: '16-12-2026', publicationEndDate: '31-12-2026' }],
  })
  const vroeger = (id: string, begin: string) => (begin === '2026-12-16' ? { 1: 4, 2: 3.05 }[id] : undefined)
  expect(leesColruytPromos([p('1'), p('2'), p('3')], VANDAAG, vroeger).map((x) => [x.van, x.label])).toEqual([[4, '-25%'], [null, ''], [null, '']])
})

/* ---------- Zoeken ---------- */

const promo = (keten: string, merk: string, naam: string, per: number | null, extra: Partial<Promo> = {}): Promo => ({
  keten, id: `${merk} ${naam}`, merk, naam, inhoud: '', groep: '', prijs: per ?? 1, van: (per ?? 1) * 2, label: '-50%',
  per: per === null ? null : { prijs: per, maat: 'l' }, begin: '2026-12-21', einde: '2026-12-26', ...extra,
})
const bon = (id: string, keten: string, ...regels: [string, number][]): Bon => ({
  id, winkel: { id: keten, naam: keten, keten, adres: '' }, datum: `2026-12-${id}`,
  regels: regels.map(([naam, prijs]) => ({ naam, prijs, aantal: 1, eenheid: 'stuk' })),
})
const COLA: [string, number] = ['COCA-COLA Zero 1,5L', 2.25]
const BONNEN = [bon('01', 'Colruyt', COLA, ['BONI volle melk 1L', 1]), bon('08', 'Colruyt', COLA, COLA)]
const COLRUYT_COLA = promo('Colruyt', 'COCA-COLA', 'Zero 1,5L', 1.5, { label: '', van: null })
const vaakVan = (bonnen: Bon[]) => vaakGekocht(bonnen, maakCatalogus([]))
const zoek = (promos: Promo[], ketens = ['Colruyt', 'Lidl', 'Aldi'], af: string[] = [], bonnen = BONNEN) =>
  zoekPromos(vaakVan(bonnen), promos, ketens, new Set(af), VANDAAG).flatMap((t) => t.promos.map((p) => `${p.soort} ${p.promo.keten} ${p.promo.merk} ${p.promo.naam}`))

describe('zoekPromos', () => {
  it('telt bonnen, niet regels', () => {
    expect(vaakVan(BONNEN).map((a) => a.naam)).toEqual([COLA[0]])
    expect(vaakVan([bon('08', 'Colruyt', COLA, COLA)])).toEqual([])
  })
  it('telt een artikel ook als een foto de naam anders las', () => {
    const lijst = { keten: 'Colruyt', bijgewerkt: '', producten: [{ id: '1', merk: 'COCA-COLA', naam: 'Zero 1,5L', inhoud: '', groep: '', prijs: 2.25, per: { prijs: 1.5, maat: 'l' as const } }] }
    const bonnen = [bon('01', 'Colruyt', COLA), bon('08', 'Colruyt', ['COCA-COLA Zeno 1,5L', 2.25])]
    expect(vaakGekocht(bonnen, maakCatalogus([lijst])).map((a) => a.sleutel)).toEqual(['colruyt:cocacolazero15l'])
  })
  it('meldt hetzelfde artikel in de eigen winkel, ook zonder bekende korting', () => {
    expect(zoek([COLRUYT_COLA])).toEqual(['zelfde Colruyt COCA-COLA Zero 1,5L'])
  })
  it('meldt een andere winkel of een ander merk alleen als het goedkoper is', () => {
    expect(zoek([promo('Lidl', 'COCA-COLA', 'Cola zero', 1)])).toHaveLength(1)
    expect(zoek([promo('Lidl', 'COCA-COLA', 'Cola zero', 1.6)])).toEqual([])
    expect(zoek([promo('Lidl', 'COCA-COLA', 'Cola zero', null)])).toEqual([])
  })
  it('meldt geen ander artikel als de korting niet bekend is', () => {
    expect(zoek([promo('Lidl', 'COCA-COLA', 'Cola zero', 1, { label: '' })])).toEqual([])
  })
  it('verwart smaken en soorten niet', () => {
    expect(zoek([promo('Colruyt', 'COCA-COLA', 'Zero Cherry 1,5L', 0.5), promo('Lidl', 'COCA-COLA', 'Regular 1,5L', 0.5)])).toEqual([])
  })
  it('kijkt alleen naar gekozen winkels en slaat weggehaalde promo’s over', () => {
    expect(zoek([COLRUYT_COLA], ['Aldi'])).toEqual([])
    expect(zoek([COLRUYT_COLA], undefined, [promoAfwijzen(vaakVan(BONNEN)[0], COLRUYT_COLA)])).toEqual([])
  })
  it('laat promoties weg die voorbij zijn', () => {
    const zonder = promo('Aldi', '', 'x', 1, { einde: null })
    const w = (dag: string, ...promos: Promo[]) => geldigePromos({ winkels: { A: { bijgewerkt: `${dag}T05:00:00Z`, promos } } }, VANDAAG).length
    expect(w('2026-12-22', promo('Aldi', '', 'x', 1, { einde: '2026-12-21' }), promo('Aldi', '', 'y', 1, { einde: VANDAAG }))).toBe(1)
    expect([w('2026-12-20', zonder), w('2026-12-15', zonder)]).toEqual([1, 0])
  })
})

describe('maakMelding', () => {
  const invoer = { vaak: vaakVan(BONNEN), ketens: ['Colruyt', 'Lidl'], afgewezen: [] }
  const bestand = (...promos: Promo[]) => ({ winkels: { x: { bijgewerkt: `${VANDAAG}T05:00:00Z`, promos } } })
  it('meldt een promo één keer', () => {
    const m = maakMelding(invoer, bestand(COLRUYT_COLA), [], VANDAAG)
    expect(m).toMatchObject({ titel: 'Promo op iets wat je vaak koopt', regels: ['COCA-COLA Zero 1,5L: promotie bij Colruyt'] })
    expect(maakMelding(invoer, bestand(COLRUYT_COLA), m!.gezien, VANDAAG)).toBeNull()
  })
  it('wacht tot de promo begint', () => {
    expect(maakMelding(invoer, bestand({ ...COLRUYT_COLA, begin: '2026-12-23' }), [], VANDAAG)).toBeNull()
  })
})
