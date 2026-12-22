import { useState } from 'react'
import { euro } from '../lib/bedrag'
import { bonTotaal, zoekDubbel, type Bon, type BonRegel, type BonWinkel } from '../lib/bonnen'
import { isLeeg, legeRegel, leesRegel, type Concept, type ConceptRegel } from '../lib/concept'
import { Kruis } from '../onderdelen/Iconen'

interface Props {
  concept: Concept
  bonnen: Bon[]
  /** hoeveel gelezen bonnen er na deze nog wachten */
  hierna: number
  /** bestanden die niet gelezen konden worden */
  mislukt: string[]
  winkels: BonWinkel[]
  /** id van de winkel die we voorstellen; komt soms pas als de winkels geladen zijn */
  voorstel: string
  vandaag: string
  opslagFout: boolean
  opTerug: () => void
  opBewaar: (winkel: BonWinkel, datum: string, regels: BonRegel[]) => void
}

export function Controle({ concept, bonnen, hierna, mislukt, winkels, voorstel, vandaag, opslagFout, opTerug, opBewaar }: Props) {
  const [gekozen, setGekozen] = useState<string | null>(null)
  const winkelId = gekozen ?? voorstel
  const [datum, setDatum] = useState(concept.datum)
  const [regels, setRegels] = useState(concept.regels)
  const [toonFouten, setToonFouten] = useState(false)

  const wijzig = (sleutel: number, deel: Partial<ConceptRegel>) =>
    setRegels((rs) => rs.map((r) => (r.sleutel === sleutel ? { ...r, ...deel } : r)))

  const ingevuld = regels.filter((r) => !isLeeg(r))
  const gelezen = ingevuld.map(leesRegel)
  const goed = gelezen.filter((r) => r !== null)
  const som = bonTotaal({ regels: goed })
  const { totaalOpBon } = concept
  const klopt = totaalOpBon === null || Math.abs(som - totaalOpBon) < 0.005
  const winkel = winkels.find((w) => w.id === winkelId)
  const compleet = winkel !== undefined && datum !== '' && datum <= vandaag && goed.length > 0 && goed.length === gelezen.length

  const dubbel = goed.length > 0 && zoekDubbel(bonnen, { id: concept.bonId, winkelId, datum, totaal: som }) !== undefined

  const bewaar = () => {
    if (compleet) opBewaar(winkel, datum, goed)
    else setToonFouten(true)
  }

  return (
    <div className="stap">
      <main className="inhoud controle">
        <h1 className="groot">{concept.bron === 'gelezen' ? 'Klopt dit?' : concept.bron === 'zelf' ? 'Bon invullen' : 'Bon aanpassen'}</h1>
        {concept.bron === 'gelezen' && (
          <p className="sub">
            {hierna > 0 && `Hierna nog ${hierna === 1 ? '1 bon' : `${hierna} bonnen`}. `}
            {ingevuld.length > 0 || concept.regels.some((r) => !isLeeg(r))
              ? 'Pas aan wat we fout gelezen hebben.'
              : 'We vonden geen artikelen. Vul ze zelf in of probeer een andere foto of pdf.'}
          </p>
        )}
        {mislukt.length > 0 && (
          <p className="waarschuwing" role="alert">
            Niet gelukt om te lezen: {mislukt.join(', ')}.
          </p>
        )}
        <div className="velden">
          <label>
            Winkel
            <select value={winkelId} onChange={(e) => setGekozen(e.target.value)}>
              {!winkel && <option value="">Kies een winkel</option>}
              {winkels.map((w) => (
                <option key={w.id} value={w.id}>{w.naam}{w.adres && ` (${w.adres})`}</option>
              ))}
            </select>
          </label>
          <label>
            Datum
            <input type="date" value={datum} max={vandaag} onChange={(e) => setDatum(e.target.value)} />
          </label>
        </div>

        <div className="regelkop" aria-hidden="true">
          <span>Artikel</span>
          <span>Aantal</span>
          <span>Prijs</span>
        </div>
        {regels.map((r, i) => {
          const fout = toonFouten && !isLeeg(r) && leesRegel(r) === null
          return (
            <div key={r.sleutel} role="group" aria-label={`Artikel ${i + 1}`}>
              <div className="regel">
                <input
                  aria-label="Artikel"
                  className={r.twijfel || fout ? 'let-op' : undefined}
                  value={r.naam}
                  onChange={(e) => wijzig(r.sleutel, { naam: e.target.value, twijfel: false })}
                />
                <span className="aantal">
                  <input
                    aria-label={r.eenheid === 'kg' ? 'Gewicht in kg' : 'Aantal'}
                    inputMode="decimal"
                    value={r.aantal}
                    onChange={(e) => wijzig(r.sleutel, { aantal: e.target.value })}
                  />
                  {r.eenheid === 'kg' && <span aria-hidden="true">kg</span>}
                </span>
                <input
                  aria-label={r.eenheid === 'kg' ? 'Prijs per kg' : 'Prijs per stuk'}
                  inputMode="text"
                  value={r.prijs}
                  onChange={(e) => wijzig(r.sleutel, { prijs: e.target.value, twijfel: false })}
                />
                <button
                  type="button"
                  className="kaal"
                  aria-label={`${r.naam || 'Leeg artikel'} weghalen`}
                  onClick={() => setRegels((rs) => rs.filter((x) => x.sleutel !== r.sleutel))}
                >
                  <Kruis />
                </button>
              </div>
              {fout ? (
                <p className="waarschuwing">Vul een naam, aantal en prijs in.</p>
              ) : (
                r.twijfel && <p className="waarschuwing">Moeilijk leesbaar. Kijk dit even na.</p>
              )}
            </div>
          )
        })}
        <button type="button" className="tekstknop" onClick={() => setRegels((rs) => [...rs, legeRegel()])}>
          Artikel toevoegen
        </button>

        <p className="totaal">
          Totaal <span>{euro(som)}</span>
        </p>
        {totaalOpBon !== null && (
          <p className={klopt ? 'goed' : 'waarschuwing'} role="status">
            {klopt ? 'Klopt met het totaal op de bon.' : `Op de bon staat ${euro(totaalOpBon)}. Kijk de prijzen na.`}
          </p>
        )}
        {dubbel && (
          <p className="waarschuwing" role="status">
            Je hebt al een bon van deze winkel met dezelfde datum en hetzelfde totaal. Bewaar hem alleen als het een andere is.
          </p>
        )}
        {toonFouten && !compleet && (
          <p className="waarschuwing" role="alert">
            {!winkel
              ? 'Kies eerst een winkel.'
              : datum === '' || datum > vandaag
                ? 'Kies een datum die niet in de toekomst ligt.'
                : goed.length === 0 && ingevuld.length === 0
                  ? 'Voeg minstens één artikel toe.'
                  : 'Vul de gemarkeerde artikelen aan.'}
          </p>
        )}
        {opslagFout && (
          <p className="waarschuwing" role="alert">
            De bon kon niet bewaard worden: de opslag van dit toestel is vol of geblokkeerd.
          </p>
        )}
      </main>
      <div className="onderaan">
        <button type="button" className="knop zacht" onClick={opTerug}>{concept.bron === 'gelezen' ? 'Overslaan' : 'Annuleren'}</button>
        <button type="button" className="knop" onClick={bewaar}>Bon bewaren</button>
      </div>
    </div>
  )
}
