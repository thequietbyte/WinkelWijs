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

Nieuwe plaatsen of provincies toevoegen: `app/src/data/regios.json`.
Winkelgegevens komen van OpenStreetMap. De GitHub Action "Winkels bijwerken" haalt ze elke week (en na elke wijziging aan `regios.json`) op en bewaart ze in `app/public/data/winkels.json`; de app gebruikt dat bestand en vraagt alleen ontbrekende plaatsen live op.

De tips op het scherm Besparen vergelijken je eigen bonnen met elkaar en met het assortiment van aldi.be. De GitHub Action "Aldi-prijzen bijwerken" leest dat elke week (`npm run aldi`) en bewaart het in `app/public/data/aldi.json`. Een vervanger telt pas mee als je hem in de app goedkeurt.

## Hoe de app werkt

- Plaats en winkels worden één keer gevraagd en daarna op het toestel bewaard; aanpassen kan onder "Winkels".
- Foto's van bonnetjes worden op het toestel zelf gelezen met Tesseract (`app/src/lib/ocr.ts`). Pdf's worden gelezen met pdf.js (`app/src/lib/pdf.ts`): zit er tekst in, dan wordt die gebruikt; is het een scan, dan leest Tesseract hem. `app/src/lib/bonlezer.ts` haalt er artikelen, datum, winkel en totaal uit. Bestanden worden niet verstuurd of bewaard.
- `npm run dev` en `npm run build` kopiëren de bestanden van Tesseract en pdf.js eerst naar `app/public/ocr` (niet in git).
- Bonnen staan in `localStorage` van de browser. Ze worden nog niet gedeeld tussen toestellen.

## Online zetten (Cloudflare Pages)

Gekoppeld aan Cloudflare Pages via de Git-integratie (zoals Livora): elke push naar `main` wordt automatisch gedeployed.
Instellingen: root directory `app`, build command `npm run build`, output directory `dist`.
GitHub Actions (`.github/workflows/ci.yml`) draait alleen tests en build.
