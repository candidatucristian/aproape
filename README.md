# Aproape

Ce ai în jur, în minute de mers. Prima versiune: centrul Bucureștiului și cartierele din jur (aprox. 12,7 × 8,9 km).

Aplicația online: https://candidatucristian.github.io/aproape/ (se actualizează singură la fiecare schimbare pe `master`)

## Ce face
- arată restaurante, magazine, stații, farmacii, bănci și benzinării, ordonate după minutele de mers;
- desenează drumul pe jos până la locul ales, pe străzile reale;
- te ghidează pas cu pas, cu distanța actualizată din GPS, și reface drumul dacă o iei pe altă stradă;
- merge și fără internet după prima deschidere;
- nu trimite nicăieri locația: totul se calculează pe telefon.

## Pornire
```
npm install
npm run dev      # pentru lucru
npm test         # verificări
npm run build    # aplicația gata de pus online, în dist/
node tools/proba.mjs   # pagina de probă fără GPS, în proba/
```
GPS-ul cere o adresă `https://` (sau `localhost`).

## Date
Overture Maps 2026-12-16.0, cu date © contribuitorii OpenStreetMap (ODbL). Se refac cu `tools/date.py`, apoi `node tools/placi.mjs`.

## Ce lipsește, știut
- orele de plecare și programul locurilor;
- numerele liniilor la 312 stații (167 tramvai, 97 autobuz, 48 troleibuz), pentru că sursa nu le are;
- intrările exacte de metrou;
- modul auto și navigarea cu ecranul blocat;
- unele înălțimi de clădiri sunt estimate.
