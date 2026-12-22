import { useState } from 'react'
import { fotoAdres, productAdres, type Product } from '../lib/prijslijst'
import { WinkelIcoon } from './WinkelIcoon'

/** De foto van de winkel, of het winkelicoon als er geen is of als ze niet laadt. */
export function Foto({ keten, product }: { keten: string; product: Pick<Product, 'foto'> }) {
  const [mislukt, setMislukt] = useState(false)
  const src = fotoAdres(keten, product)
  if (!src || mislukt) return <span className="foto leeg"><WinkelIcoon winkel={{ id: keten, keten }} maat={30} /></span>
  // Zonder referrer: de winkel hoeft niet te weten vanwaar je kijkt.
  return <img className="foto" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setMislukt(true)} />
}

export function ProductLink({ keten, product, naam }: { keten: string; product: Pick<Product, 'id'>; naam: string }) {
  const href = productAdres(keten, product)
  return href ? <a href={href} target="_blank" rel="noreferrer" aria-label={`${naam}, bekijk bij ${keten}`}>{naam}</a> : naam
}
