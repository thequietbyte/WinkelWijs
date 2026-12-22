import { euro } from '../lib/bedrag'
import { aantalBonnen, bonnenPerMaand, bonTotaal, dagTekst, maandTekst, optellen, type Bon } from '../lib/bonnen'
import { kleurStijl, winkelKleur } from '../lib/kleuren'
import { adres } from '../lib/route'
import { PijlRechts } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'
import { Schakelaar } from '../onderdelen/Schakelaar'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

/** Alle bonnen die ooit in deze winkel gescand zijn. `bonnen` bevat er minstens één. */
export function WinkelBonnen({ bonnen, meetellen, opMeetellen }: { bonnen: Bon[]; meetellen: boolean; opMeetellen: (aan: boolean) => void }) {
  const { winkel } = bonnen[0]
  return (
    <>
      <Kop soort="winkel" style={kleurStijl(winkelKleur(winkel))} terug={{ href: adres('uitgaven'), tekst: 'Uitgaven' }}>
        <div className="winkelkop">
          <WinkelIcoon winkel={winkel} maat={60} />
          <div>
            <h1>{winkel.naam}</h1>
            <p>{aantalBonnen(bonnen.length)}, samen {euro(optellen(bonnen))}</p>
          </div>
        </div>
      </Kop>
      <main className="inhoud">
        {bonnenPerMaand(bonnen, winkel.id).map((m) => (
          <section key={m.maand}>
            <h2 className="tussenkop">
              {maandTekst(m.maand)} <span>{euro(m.totaal)}</span>
            </h2>
            <ul className="kaart regels">
              {m.bonnen.map((b) => (
                <li key={b.id}>
                  <a className="rij" href={adres('bon', b.id)}>
                    <span className="naam">
                      <strong>{dagTekst(b.datum)}</strong>
                      <small>{b.regels.length} {b.regels.length === 1 ? 'artikel' : 'artikelen'}</small>
                    </span>
                    <strong>{euro(bonTotaal(b))}</strong>
                    <PijlRechts maat={20} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="onderlijst">
          <Schakelaar
            titel="Meetellen bij Besparen en Promo’s"
            uitleg={meetellen ? 'We zoeken goedkopere alternatieven voor wat je hier koopt.' : 'Deze bonnen tellen alleen mee in je uitgaven.'}
            aan={meetellen}
            opWissel={opMeetellen}
          />
        </div>
      </main>
    </>
  )
}
