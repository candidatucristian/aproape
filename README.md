# Aproape

Ce ai în jur, în minute de mers, și cum ajungi acolo. Acoperă tot Bucureștiul și marginile lui (aprox. 22,5 × 24,4 km).

Aplicația online: https://candidatucristian.github.io/aproape/ (se actualizează singură la fiecare schimbare pe `master`)

## Ce face
- arată restaurante, magazine, stații, farmacii, bănci și benzinării, ordonate după minutele de mers;
- arată pe hartă 56 de locuri cunoscute (Ateneul, Arcul de Triumf, Casa Presei, Mogoșoaia, parcuri, muzee), cu poză mică de departe și clădire 3D colorată de aproape;
- arată drumul până la locul ales pe jos, cu mașina sau cu transportul în comun (metrou, tramvai, troleibuz, autobuz), pe străzile și liniile reale;
- „Traseu”: alegi de unde până unde și cu ce mergi, iar aplicația arată cea mai apropiată stație, numărul liniei, direcția, unde urci și unde cobori (`src/planul.ts`, `src/traseu.tsx`);
- ține minte locurile tale (Acasă, Serviciu, prieteni) și pornește spre ele dintr-o apăsare;
- găsește adrese cu număr și ține minte ultimele căutări;
- întoarce harta după telefon, cu busola;
- are cinci hărți (machetă, normală, geografie, satelit, noapte), văzute de sus (2D) sau în perspectivă (3D);
- te ghidează pas cu pas, cu distanța actualizată din GPS, și reface drumul dacă o iei pe altă stradă;
- spune cotiturile după ce vezi pe stradă („la dreapta, la farmacia Dr. Max”), nu doar după metri, iar la sosire îți arată clădirile cunoscute pe lângă care ai trecut. Reperele se aleg pe telefon, din locurile din jurul fiecărei cotituri (`src/semne.ts`);
- merge și fără internet după prima deschidere; tot orașul se poate descărca din panoul „Harta”;
- nu trimite nicăieri locația, locurile salvate sau căutările: totul se calculează și rămâne pe telefon.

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
Overture Maps 2026-12-16.0, cu date © contribuitorii OpenStreetMap (ODbL). Orarele: datele deschise TPBI (STB, Metrorex, STV, STCM, Regio Serv), în format GTFS, luate din Mobility Database, valabile de la 17 mai 2026.

Se refac în ordinea asta:
1. `python tools/date.py`: străzi, locuri, adrese, stații, straturile hărții;
2. `python tools/auto.py <folder cu fișierele parquet>`: rețeaua pentru mașini, cu sensuri unice și viraje interzise;
3. `python tools/transport.py <orar.zip>`: liniile, stațiile și cât de des trec. La sfârșit, `tools/nume.py` îndreaptă numele stațiilor scrise fără diacritice sau prescurtate diferit;
4. `python tools/fundal.py`: satelit și relief;
5. `node tools/placi.mjs`: bucățile de hartă.

Străzile se scriu strâns, ca diferențe față de vecin (`tools/strange.py`, citite de `src/strans.ts`), iar adresele locurilor se curăță cu `tools/adrese.py`; amândouă sunt chemate de scripturile de mai sus. Telefoanele și site-urile stau separat, în `detalii.json`, și se descarcă după ce apare harta.

Clădirile cunoscute sunt descrise în `tools/repere.py`: pe părțile lor din OpenStreetMap unde există (coloane, turnuri, cupole), iar unde nu, construite de noi pe conturul real. Culorile sunt alese de noi, nu măsurate. Pozele mici se fac din aceleași modele, cu Blender: `python tools/miniaturi.py <folder de lucru>/modele.pkl <folder poze>`, apoi încă o dată cu `--foaie`.

Fundalurile hărților „Satelit” și „Geografie” se refac cu `python tools/fundal.py`:
- satelit: conține date Copernicus Sentinel modificate, 2026 (Sentinel-2, 10 m pe pixel, 28 iunie 2026);
- relief și curbe de nivel: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. Altitudinea solului e estimată din model, fără clădiri.

## Ce lipsește, știut
- traficul: minutele cu mașina sunt pentru o zi obișnuită;
- poziția reală a autobuzelor: așteptarea e o medie, după cât de des trece linia la ora aceea;
- vocea și navigarea cu ecranul blocat;
- programul locurilor;
- reperele de la cotituri vin din aceeași listă de locuri: dacă un magazin s-a închis între timp, indicația îl pomenește în continuare;
- numerele de pe străzi vin din OpenStreetMap; unde lipsesc, aplicația spune că poziția e aproximativă;
- unele înălțimi de clădiri sunt estimate.
