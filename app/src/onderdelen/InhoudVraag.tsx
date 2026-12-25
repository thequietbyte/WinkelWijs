import { useState, type FormEvent } from 'react'
import { leesGetal } from '../lib/bedrag'
import { MATEN, maakInhoud } from '../lib/inhouden'
import type { Aankoop, Inhoud } from '../lib/tips'

/** Vraagt één keer hoeveel er in een artikel zit. */
export function InhoudVraag({ aankoop, opAntwoord }: { aankoop: Aankoop; opAntwoord: (inhoud: Inhoud | null) => void }) {
  const [getal, setGetal] = useState('')
  const [maat, setMaat] = useState<string>(MATEN[0])
  const [fout, setFout] = useState(false)
  const bewaar = (e: FormEvent) => {
    e.preventDefault()
    const inhoud = maakInhoud(leesGetal(getal), maat)
    if (inhoud) opAntwoord(inhoud)
    else setFout(true)
  }
  return (
    <form className="kaart inhoudvraag" onSubmit={bewaar}>
      <h3>{aankoop.naam}</h3>
      <p className="sub">{aankoop.winkelNaam}</p>
      <div className="invoer">
        <input aria-label={`Inhoud van ${aankoop.naam}`} aria-invalid={fout} inputMode="decimal" placeholder="500" value={getal} onChange={(e) => {
          setGetal(e.target.value)
          setFout(false)
        }} />
        <select aria-label="Maat" value={maat} onChange={(e) => setMaat(e.target.value)}>
          {MATEN.map((m) => <option key={m}>{m}</option>)}
        </select>
        <button className="knop">Bewaren</button>
      </div>
      {fout && <p className="waarschuwing" role="alert">Vul een getal in, bv. 500.</p>}
      <button type="button" className="tekstknop" aria-label={`${aankoop.naam} overslaan`} onClick={() => opAntwoord(null)}>Overslaan</button>
    </form>
  )
}
