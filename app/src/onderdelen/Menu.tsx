import { IcoonBesparen, IcoonScan, IcoonUitgaven, IcoonWinkels } from './Iconen'

export type Tab = 'uitgaven' | 'besparen' | 'winkels' | 'scan'

const TABS = [
  { id: 'uitgaven', naam: 'Uitgaven', Icoon: IcoonUitgaven },
  { id: 'besparen', naam: 'Besparen', Icoon: IcoonBesparen },
  { id: 'winkels', naam: 'Winkels', Icoon: IcoonWinkels },
] as const

export function Menu({ actief }: { actief: Tab }) {
  return (
    <nav className="menu" aria-label="Hoofdmenu">
      <div className="menu-tabs">
        {TABS.map(({ id, naam, Icoon }) => (
          <a key={id} href={`#/${id}`} aria-current={actief === id ? 'page' : undefined}>
            <Icoon />
            {naam}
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
