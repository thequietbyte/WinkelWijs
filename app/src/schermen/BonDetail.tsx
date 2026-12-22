import { useState } from 'react'
import { alsInvoer, euro, getal } from '../lib/bedrag'
import { bonTotaal, datumTekst, regelTotaal, type Bon } from '../lib/bonnen'
import { kleurStijl, winkelKleur } from '../lib/kleuren'
import { adres } from '../lib/route'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

interface Props {
  bon: Bon
  opAanpassen: () => void
  opVerwijderen: () => void
}

export function BonDetail({ bon, opAanpassen, opVerwijderen }: Props) {
  const [zeker, setZeker] = useState(false)
  const { winkel } = bon
  return (
    <div className="bonscherm" style={kleurStijl(winkelKleur(winkel))}>
      <Kop soort="winkel" terug={{ href: adres('winkel', winkel.id), tekst: `Alle bonnen van ${winkel.naam}` }}>
        {null}
      </Kop>
      <main className="inhoud">
        <article className="bon">
          <WinkelIcoon winkel={winkel} maat={56} />
          <h1>{winkel.naam}</h1>
          <p className="sub">
            {winkel.adres}
            <br />
            {datumTekst(bon.datum)}
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Artikel</th>
                <th scope="col">Aantal</th>
                <th scope="col">Prijs</th>
                <th scope="col">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {bon.regels.map((r, i) => (
                <tr key={i}>
                  <th scope="row">{r.naam}</th>
                  <td>{r.eenheid === 'kg' ? `${alsInvoer(r.aantal)}\u00a0kg` : alsInvoer(r.aantal, 0)}</td>
                  <td>{alsInvoer(r.prijs)}</td>
                  <td>{getal(regelTotaal(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="totaal">
            Totaal <span>{euro(bonTotaal(bon))}</span>
          </p>
        </article>
        {zeker ? (
          <div className="kaart melding" role="alertdialog" aria-label="Bon verwijderen">
            <p>Deze bon verwijderen? Dat kun je niet ongedaan maken.</p>
            <div className="knoppen">
              <button type="button" className="knop zacht" autoFocus onClick={() => setZeker(false)}>Behouden</button>
              <button type="button" className="knop gevaar" onClick={opVerwijderen}>Verwijderen</button>
            </div>
          </div>
        ) : (
          <div className="bonacties">
            <button type="button" className="tekstknop" onClick={opAanpassen}>Aanpassen</button>
            <button type="button" className="tekstknop" onClick={() => setZeker(true)}>Verwijderen</button>
          </div>
        )}
      </main>
    </div>
  )
}
