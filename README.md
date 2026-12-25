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

Het scherm Besparen zoekt eerst hetzelfde artikel goedkoper in je andere winkels en daarna een goedkoper ander merk of type, in prijslijsten van je winkels. De GitHub Action "Prijzen bijwerken" vernieuwt die in `app/public/data/prijzen-*.json`: elke week Aldi van aldi.be, elke dag Colruyt uit de openbare bestanden van [colruyt-products-scraper](https://github.com/BelgianNoise/colruyt-products-scraper). Van Albert Heijn en Jumbo zijn er alleen Nederlandse prijzen ([checkjebon](https://github.com/supermarkt/checkjebon)); die verschillen in beide richtingen van de Belgische, dus ze geven enkel een hint zonder bedrag. Van andere winkels kennen we alleen de prijzen op je eigen bonnen.

## Hoe de app werkt

- Plaats en winkels worden één keer gevraagd en daarna op het toestel bewaard; aanpassen kan onder "Winkels".
- Foto's van bonnetjes worden op het toestel zelf gelezen met Tesseract (`app/src/lib/ocr.ts`). Pdf's worden gelezen met pdf.js (`app/src/lib/pdf.ts`): zit er tekst in, dan wordt die gebruikt; is het een scan, dan leest Tesseract hem. `app/src/lib/bonlezer.ts` haalt er artikelen, datum, winkel en totaal uit. Bestanden worden niet verstuurd of bewaard.
- `npm run dev` en `npm run build` kopiëren de bestanden van Tesseract en pdf.js eerst naar `app/public/ocr` (niet in git).
- Bonnen staan in `localStorage` van de browser. Ze worden nog niet gedeeld tussen toestellen.

## Artikelen herkennen

Een artikel van een Colruyt-bon herkennen we aan zijn naam, aan het artikelnummer op de bon (hetzelfde als in de prijslijst) of, bij een slecht gelezen foto, aan een naam die er sterk op lijkt (`app/src/lib/herken.ts`). Zegt de bon niet hoeveel erin zit, dan vraagt Besparen het één keer (`inhouden.ts`). Wat op minstens twee bonnen van de laatste 120 dagen staat, krijgt een voordeel per maand.

## Andere winkels

Bonnen van winkels die geen supermarkt zijn (IKEA, Action...) tellen mee in de uitgaven, maar standaard niet bij Besparen en Promo's. Per winkel is dat aan of uit te zetten (`src/lib/andere.ts`).

## Promo's

Het scherm Promo's toont promoties op artikelen die op minstens twee bonnen staan. De GitHub Action "Promoties bijwerken" haalt ze elke ochtend op in `app/public/data/promos.json` (`npm run promos`):

| Winkel | Bron | Wat we weten |
| --- | --- | --- |
| Aldi | aldi.be/aanbiedingen.html | prijs, korting, periode |
| Lidl | lidl.be, weekacties | prijs, korting, periode, Lidl Plus |
| Colruyt | openbare bestanden van colruyt-products-scraper | korting per hoeveelheid, looptijd en het gemiddelde van de laatste 30 dagen; ook wat minstens 15% onder dat gemiddelde zit zonder promotie |
| Jumbo | weekfolder (pdf) op jumbo.com/nl-be | per actie het ene prijsvoorbeeld met prijs, korting en looptijd |

Delhaize, Carrefour, Okay en Albert Heijn weren scripts; Spar heeft enkel een folder zonder leesbare tekst. Voor die winkels toont het scherm een link. In een andere winkel of van een ander merk tonen we een promo alleen als ze goedkoper is dan wat je nu betaalt.

In de Android-app kijkt `PromoControle.java` elke dag rond 9 uur op de achtergrond en geeft een melding bij nieuwe promo's. Het vergelijken gebeurt op het toestel zelf, met dezelfde code (`src/wacht-app.ts`).

## Android-app

`app/android` is een Android-project rond dezelfde app (Capacitor). Alle schermen en de bonlezer zitten in de APK, dus ze werkt ook zonder internet. Winkels en prijzen haalt ze van winkelwijs.pages.dev; lukt dat niet, dan gebruikt ze de laatst opgehaalde of de meegeleverde kopie.

```
cd app
npm ci
npm run android                    # schermen bouwen en in het Android-project zetten
cd android
WINKELWIJS_SLEUTEL=/pad/naar/sleutel.properties ./gradlew assembleRelease
# resultaat: app/build/outputs/apk/release/app-release.apk
```

Nodig: JDK 21 en de Android SDK (platform 36; pad in `ANDROID_HOME`).

- **Nieuwe versie:** `npm version 1.3.0 --no-git-tag-version` in `app`. De website (onderaan bij Winkels) en de APK nemen dat nummer allebei over. Een wijziging aan de schermen staat pas op de telefoons na het installeren van een nieuwe APK.
- **Sleutel:** onderteken elke versie met dezelfde sleutel. Met een andere sleutel weigert Android de update en moet de app eerst weg, met alle bonnen erin. De sleutel staat niet in git. `sleutel.properties` bevat `storeFile` (naast dat bestand), `storePassword`, `keyAlias` en `keyPassword`.
- De bonnen in de app staan los van die op de website.

## Online zetten (Cloudflare Pages)

Gekoppeld aan Cloudflare Pages via de Git-integratie (zoals Livora): elke push naar `main` wordt automatisch gedeployed.
Instellingen: root directory `app`, build command `npm run build`, output directory `dist`.
GitHub Actions (`.github/workflows/ci.yml`) draait alleen tests en build.
