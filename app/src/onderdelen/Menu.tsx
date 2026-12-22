import { IcoonBesparen, IcoonPromos, IcoonScan, IcoonUitgaven, IcoonWinkels } from './Iconen'

export type Tab = 'uitgaven' | 'besparen' | 'promos' | 'winkels' | 'scan'

const TABS = [
  { id: 'uitgaven', naam: 'Uitgaven', Icoon: IcoonUitgaven },
  { id: 'besparen', naam: 'Besparen', Icoon: IcoonBesparen },
  { id: 'promos', naam: 'Promo’s', Icoon: IcoonPromos },
  { id: 'winkels', naam: 'Winkels', Icoon: IcoonWinkels },
] as const

export function Menu({ actief, promos }: { actief: Tab; promos: number }) {
  return (
    <nav className="menu" aria-label="Hoofdmenu">
      <div className="menu-tabs">
        {TABS.map(({ id, naam, Icoon }) => (
          <a key={id} href={`#/${id}`} aria-current={actief === id ? 'page' : undefined}>
            <Icoon />
            {naam}
            {id === 'promos' && promos > 0 && <span className="teller" aria-label={`, ${promos} gevonden`}>{promos}</span>}
          </a>
        ))}
      </div>
      <a className="menu-scan" href="#/scan" aria-current={actief === 'scan' ? 'page' : undefined}>
        <IcoonScan />
        Scan
      </a>
    </nav>
  )
}
