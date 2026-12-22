import { useState } from 'react'
import { PROVINCIES } from '../data/regios'
import { Straat } from '../onderdelen/Straat'

interface Props {
  gekozen: string[]
  knop: string
  opKlaar: (plaatsIds: string[]) => void
  opAnnuleer?: () => void
}

export function Plaatsen({ gekozen, knop, opKlaar, opAnnuleer }: Props) {
  const [ids, setIds] = useState(gekozen)
  const wissel = (id: string) => setIds((i) => (i.includes(id) ? i.filter((x) => x !== id) : [...i, id]))
  return (
    <div className="stap">
      <Straat />
      <main className="inhoud">
        <p className="merk"><img src="/favicon.svg" alt="" width="40" height="40" />WinkelWijs</p>
        <h1 className="groot">Waar doe je boodschappen?</h1>
        <p className="sub">Kies één of meer plaatsen. We onthouden je keuze op dit toestel.</p>
        {PROVINCIES.map((prov) => (
          <fieldset key={prov.id}>
            <legend>{prov.naam}</legend>
            <div className="lijst">
              {prov.plaatsen.map((p) => (
                <label key={p.id} className="kaart keuze">
                  <input type="checkbox" checked={ids.includes(p.id)} onChange={() => wissel(p.id)} />
                  {p.naam}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </main>
      <div className="onderaan">
        {opAnnuleer && <button type="button" className="knop zacht" onClick={opAnnuleer}>Annuleren</button>}
        <button type="button" className="knop" disabled={ids.length === 0} onClick={() => opKlaar(ids)}>{knop}</button>
      </div>
    </div>
  )
}
