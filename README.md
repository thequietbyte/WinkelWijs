# WinkelWijs

Nederlandstalige app voor het gezin: kies je plaats en winkels, scan bonnetjes, zie je uitgaven per winkel en vind goedkopere alternatieven.

## Ontwikkelen

```
cd app
npm install
npm run dev     # lokaal starten
npm test        # tests
npm run build   # productiebuild (PWA)
```

Nieuwe plaatsen of provincies toevoegen: `app/src/data/regios.ts`.
Winkelgegevens komen van OpenStreetMap (Overpass API).

## Online zetten (Cloudflare)

Elke push naar `main` wordt automatisch gebouwd, getest en gedeployed via GitHub Actions
(`.github/workflows/deploy.yml`) naar https://winkelwijs.bjorn-swerts.workers.dev/.

Eenmalig nodig in GitHub → Settings → Secrets and variables → Actions:

- `CLOUDFLARE_API_TOKEN`: API-token met de template "Edit Cloudflare Workers"
- `CLOUDFLARE_ACCOUNT_ID`: te vinden in het Cloudflare-dashboard (Workers & Pages, rechts)
