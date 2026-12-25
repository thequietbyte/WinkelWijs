import { useEffect, useState } from 'react'
import { euro } from '../lib/bedrag'
import { MET_PROMOS, PROMO_PAGINA, VAAK, type Promo, type PromoTip } from '../lib/promos'
import { productNaam } from '../lib/prijslijst'
import { adres } from '../lib/route'
import type { PromoStaat } from '../lib/usePromos'
import { wachtStatus, zetWacht, type WachtStatus } from '../lib/wacht'
import { Foto, ProductLink } from '../onderdelen/Artikel'
import { Kruis, PijlRechts } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'
import { Schakelaar } from '../onderdelen/Schakelaar'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

const opsomming = new Intl.ListFormat('nl', { type: 'conjunction' })
const dag = (datum: string) => new Date(`${datum}T12:00:00`).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })
const periode = ({ begin, einde }: Promo, vandaag: string) =>
  [begin && begin > vandaag && `vanaf ${dag(begin)}`, einde && `t.e.m. ${dag(einde)}`].filter(Boolean).join(' ')
const SOORT = { zelfde: 'Zelfde artikel', verpakking: 'Zelfde artikel, andere verpakking', variant: 'Zelfde merk, soort kan verschillen', merk: 'Ander merk, goedkoper', type: 'Ander type, goedkoper' }

function PromoKaart({ tip: { aankoop, promos }, vandaag, weg }: { tip: PromoTip; vandaag: string; weg: (p: Promo) => void }) {
  // Staat het artikel zelf in promotie in de eigen winkel, dan hoeft de naam er geen twee keer.
  const zelf = promos[0].promo.keten === aankoop.keten && promos[0].soort === 'zelfde'
  return (
    <section className="kaart tipkaart promokaart">
      {!zelf && <p className="sub">Je koopt vaak <strong>{aankoop.naam}</strong></p>}
      <ul>
        {promos.map(({ promo, soort }) => (
          <li key={`${promo.keten}:${promo.id}`} className="optie">
            <Foto keten={promo.keten} product={promo} />
            <span className="naam">
              <small className="soort">{promo.keten}{!(zelf && promo === promos[0].promo) && ` · ${SOORT[soort]}`}</small>
              <strong><ProductLink keten={promo.keten} product={promo} naam={productNaam(promo)} /></strong>
              <span className="optieprijs">
                {promo.label ? (
                  <small>{euro(promo.prijs)}{promo.aantal && ' per stuk'}{promo.van !== null && <> <s aria-label={`in plaats van ${euro(promo.van)}`}>{euro(promo.van)}</s></>}</small>
                ) : (
                  <small>Tik voor de korting</small>
                )}
                <span className="korting">{promo.label || 'Promo'}</span>
              </span>
              {promo.gemiddeld && <small>Gemiddeld {euro(promo.gemiddeld)} in de laatste 30 dagen</small>}
              <small>{[periode(promo, vandaag), promo.app && `met de ${promo.app}`].filter(Boolean).join(', ')}</small>
            </span>
            <button className="kaal" aria-label={`${productNaam(promo)} weghalen, past niet`} onClick={() => weg(promo)}>
              <Kruis />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Alleen in de Android-app: een melding als er een nieuwe promo is. */
function Wacht() {
  const [status, setStatus] = useState<WachtStatus | null>(null)
  const [geweigerd, setGeweigerd] = useState(false)
  useEffect(() => void wachtStatus().then(setStatus, () => {}), [])
  if (!status?.kan) return null
  return (
    <Schakelaar
      titel="Melding bij een nieuwe promo"
      uitleg={geweigerd ? 'Sta meldingen van WinkelWijs eerst toe in de instellingen van je telefoon.' : 'We kijken één keer per dag, ook als de app dicht is.'}
      aan={status.aan}
      opWissel={async (aan) => {
        const nieuw = await zetWacht(aan).catch(() => null)
        if (nieuw) setStatus(nieuw)
        setGeweigerd(aan && !nieuw?.aan)
      }}
    />
  )
}

interface Props {
  staat: PromoStaat
  ketens: string[]
  /** ketens met een winkel in de gekozen plaatsen, maar niet gekozen */
  buurt: string[]
  vandaag: string
  heeftBonnen: boolean
}

/** Promoties op artikelen die op minstens twee bonnen staan. */
export function Promos({ staat: { tips, mislukt, bijgewerkt, weg, wegGehaald, zetTerug, gezien }, ketens, buurt, vandaag, heeftBonnen }: Props) {
  useEffect(gezien, [gezien])
  const folders = ketens.filter((k) => k in PROMO_PAGINA)
  const gelezen = ketens.filter((k) => MET_PROMOS.includes(k) && bijgewerkt[k])
  const erbij = buurt.filter((k) => MET_PROMOS.includes(k))
  return (
    <>
      <Kop soort="geel">
        <h1>Promo’s</h1>
        <p>Op wat je vaak koopt</p>
      </Kop>
      <main className="inhoud besparen">
        <Wacht />
        {mislukt && !tips && <p className="intro" role="alert">De promo’s zijn nu niet te laden. Probeer het straks opnieuw.</p>}
        {!mislukt && !tips && <p className="intro" role="status">Promo’s zoeken…</p>}
        {tips?.map((tip) => <PromoKaart key={tip.aankoop.sleutel} tip={tip} vandaag={vandaag} weg={(p) => weg(tip.aankoop, p)} />)}
        {tips?.length === 0 && (
          <>
            <p className="intro">
              Nu geen promo’s op wat je vaak koopt. We letten op alles wat op minstens {VAAK} bonnetjes staat, dus met meer bonnetjes vinden we meer.
            </p>
            {!heeftBonnen && <a className="knop" href={adres('scan')}>Bonnetje toevoegen</a>}
          </>
        )}
        {wegGehaald && <button className="tekstknop" onClick={zetTerug}>Weggehaalde voorstellen terugzetten</button>}
        {folders.length > 0 && (
          <section>
            <h2 className="tussenkop">Zelf bekijken</h2>
            <p className="sub">De promo’s van deze winkels kunnen we niet of maar voor een deel lezen.</p>
            <ul className="lijst folders">
              {folders.map((k) => (
                <li key={k}>
                  <a className="kaart rij" href={PROMO_PAGINA[k]} target="_blank" rel="noreferrer">
                    <WinkelIcoon winkel={{ id: k, keten: k }} maat={36} />
                    <span className="naam"><strong>Promo’s van {k}</strong></span>
                    <PijlRechts maat={20} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer>
          {gelezen.length > 0 && `Promo’s van ${gelezen.map((k) => `${k} (${dag(bijgewerkt[k].slice(0, 10))})`).join(', ')}. `}
          {erbij.length > 0 && <>We kunnen ook {opsomming.format(erbij)} volgen. <a className="link" href={adres('kies')}>Kies je winkels</a></>}
        </footer>
      </main>
    </>
  )
}
