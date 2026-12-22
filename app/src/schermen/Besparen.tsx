import { adres } from '../lib/route'
import { Kop } from '../onderdelen/Kop'

/** De tips zelf komen in een volgende stap; dit scherm legt uit wat er komt. */
export function Besparen() {
  return (
    <>
      <Kop soort="geel">
        <h1>Besparen</h1>
      </Kop>
      <main className="inhoud">
        <p className="intro">Hier komen straks tips om minder te betalen voor wat je al koopt.</p>
        <div className="lijst">
          <div className="kaart uitleg">
            <h2>Andere winkel</h2>
            <p className="sub">Hetzelfde product, goedkoper in een van je andere winkels.</p>
          </div>
          <div className="kaart uitleg">
            <h2>Ander merk</h2>
            <p className="sub">Een goedkoper merk van hetzelfde soort product, zoals huismerkcola.</p>
          </div>
        </div>
        <p className="intro">De tips vergelijken prijzen op je eigen bonnetjes. Hoe meer je er nu al scant, hoe beter ze worden.</p>
        <a className="knop" href={adres('scan')}>Bonnetje scannen</a>
      </main>
    </>
  )
}
