import { describe, expect, it } from 'vitest'
import { leesAldiPromos } from './aldi'
import type { Bon } from './bonnen'
import { leesColruytPromos } from './colruyt'
import { folderAdressen, leesJumboFolder, leesPeriode } from './jumbo'
import { leesLidl } from './lidl'
import { maakMelding } from './melding'
import { EXTRA_LAAG, geldigePromos, kortingLabel, promoAfwijzen, vaakGekocht, zoekPromos, type Promo } from './promos'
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

describe('leesColruytPromos met de grootte van de korting', () => {
  const p = (productId: string, inPromo = true) => ({
    LongName: 'BONI melk', commercialArticleNumber: `a${productId}`, productId, isPriceAvailable: true, inPromo,
    price: { basicPrice: 3, measurementUnit: 'L', measurementUnitPrice: 6 }, promotion: [{ publicationStartDate: '16-12-2026', publicationEndDate: '31-12-2026' }],
  })
  const lees = (benefit: string, thirtyDayAvg = 3, inPromo = true, vorige: Parameters<typeof leesColruytPromos>[3] = []) =>
    leesColruytPromos([p('1', inPromo)], VANDAAG, [{ productId: 1, benefit, thirtyDayAvg }], vorige)[0]

  it.each([
    ['20_1_S', '-20%', 2.4, undefined],
    ['25_2_S', '-25% vanaf 2 stuks', 2.25, 2],
    ['25_3_S,15_2_S', '-15% vanaf 2, -25% vanaf 3 stuks', 2.55, 2],
    ['33.34_3_S', '-33% vanaf 3 stuks', 2, 3],
    ['50_350_G', '-50% vanaf 350 g', 1.5, undefined],
    ['15_1500_G', '-15% vanaf 1,5 kg', 2.55, undefined],
  ])('%s', (benefit, label, prijs, aantal) => {
    expect(lees(benefit)).toMatchObject({ label, prijs, van: 3 })
    expect(lees(benefit).aantal).toBe(aantal)
  })
  it('noemt het gemiddelde als de prijs er duidelijk onder zit', () => {
    expect(lees('25_2_S', 4).gemiddeld).toBe(4)
    expect(lees('25_2_S', 3.1).gemiddeld).toBeUndefined()
  })
  it('meldt wat veel minder kost dan gewoonlijk, ook zonder promotie', () => {
    expect(lees('', 4, false)).toMatchObject({ label: EXTRA_LAAG, van: null, gemiddeld: 4, begin: VANDAAG, einde: null })
    expect(lees('', 3.3, false)).toBeUndefined()
  })
  it('onthoudt sinds wanneer iets extra laag geprijsd is, zodat je maar één melding krijgt', () => {
    expect(lees('', 4, false, [{ id: 'a1', label: EXTRA_LAAG, begin: '2026-12-18' }]).begin).toBe('2026-12-18')
  })
})

describe('de folder van Jumbo', () => {
  const t = (tekst: string, x: number, y: number, breed = 100) => ({ tekst, x, y, breed })
  const kop = t('Maandag 28 december t/m z ondag 3 januari 2027', 300, 700)
  const lees = (...stukken: ReturnType<typeof t>[]) => leesJumboFolder([[kop, ...stukken]], ['CRUMBEL'])

  it('vindt de folders en hun periode', () => {
    const adres = 'https://www.jumbo.com/dam/belgie/2026/folders/Jumbo-BE-Instore-Folder-2026-Week-53.pdf'
    expect(folderAdressen(`<a href="${adres}">x</a><a href="${adres}">y</a><a href="https://www.jumbo.com/ander.pdf">z</a>`)).toEqual([adres])
    expect(leesPeriode(kop.tekst)).toEqual({ begin: '2026-12-28', einde: '2027-01-03' })
    expect(leesPeriode('Maandag 4 t/m zondag 10 mei 2026')).toEqual({ begin: '2026-05-04', einde: '2026-05-10' })
  })
  it('leest het prijsvoorbeeld en houdt kolommen uit elkaar', () => {
    expect(lees(
      t('Prijsvoorbeeld: Crumbel boterwafel suiker 200 gram', 40, 63, 150), t('Prijsvoorbeeld: Jumbo rooibos 20 stuks', 300, 63, 150),
      t('€11.97', 40, 53, 17), t('nu €7.98 voor 3', 59, 53, 59), t('- €13.30/kg', 119, 53, 34), t('€3.38 nu €2.54 voor 2 - €1.27/verpakking', 300, 53, 150),
    )).toMatchObject([
      { keten: 'Jumbo', merk: 'Crumbel', naam: 'boterwafel suiker 200 gram', prijs: 2.66, van: 3.99, label: '-33% vanaf 3 stuks', aantal: 3, per: { prijs: 13.3, maat: 'kg' }, begin: '2026-12-28' },
      { merk: 'Jumbo', naam: 'rooibos 20 stuks', prijs: 1.27, van: 1.69, per: { prijs: 0.064, maat: 'stuk' } },
    ])
  })
  it('volgt gecentreerde tekst over meer regels', () => {
    expect(lees(t('Prijsvoorbeeld: Jumbo mini', 40, 90), t('loempia’s 18 stuks', 60, 80, 50), t('€23.10 nu €11.55 voor 2', 45, 70)))
      .toMatchObject([{ naam: 'mini loempia’s 18 stuks', label: '-50% vanaf 2 stuks' }])
  })
  it('slaat een voorbeeld over dat niet goedkoper is', () => {
    expect(lees(t('Prijsvoorbeeld: Cheetos 100 gram', 40, 63), t('€3.66 nu €3.99 voor 2 - €18.32/kg', 40, 53))).toEqual([])
  })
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
  it('toont een promo vanaf veel stuks enkel bij het artikel zelf', () => {
    const lidl = (aantal: number) => zoek([promo('Lidl', 'COCA-COLA', 'Zero 1,5L', 0.5, { aantal })])
    expect(lidl(2)).toHaveLength(1)
    expect(lidl(12)).toEqual([])
    expect(zoek([{ ...COLRUYT_COLA, label: '-25% vanaf 12 stuks', aantal: 12 }])).toHaveLength(1)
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
