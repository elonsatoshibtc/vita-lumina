# Vita Lumina — shënime të rindërtimit

**Data:** 25 dhjetor 2026
**Arsyeja:** eksporti ZIP i Base44 është i bllokuar pas planit me pagesë
(Builder/Pro/Elite/Enterprise). Rindërtimi është i pavarur: HTML + CSS + JS
statik, pa Base44, pa backend, pa shërbime me pagesë.

## Çfarë u ndërtua

- `index.html` — e gjithë ndërfaqja në shqip (lang="sq"), duke ndjekur
  origjinalin: titulli "Vita Lumina — Dëshmi Klinike Transparente",
  tagline "Dëshmi klinike me transparentim të plotë", hero "Dëshmi klinike
  transparente për çdo diagnozë", kërkimi "Kërko sipas sëmundjes".
- `styles.css` — hero i errët kinematografik (e zezë-jeshile e thellë,
  shkëlqim i artë i butë si agimi i klipit), theks teal si origjinali,
  tituj serif Lora, tekst Plus Jakarta Sans, numra NCT me JetBrains Mono.
- `app.js` — logjika e plotë (shih më poshtë).
- `assets/intro.mp4` — kopje e klipit v2
  (`workspace/video-projects/vita-lumina-intro/v2/vita-lumina-intro-v2.mp4`):
  8 s, 1920×1080, xhirime reale me dron nga Pexels (Tom Fisk — retë në agim;
  Adrien JACTA — lugina me borë), licencë falas.

## API-ja e përdorur (ClinicalTrials.gov v2, falas, pa çelës)

- Kërkimi: `GET https://clinicaltrials.gov/api/v2/studies?query.cond=<term>&filter.advanced=<AREA...>&pageSize=50&format=json`
  - Filtri: `AREA[OverallStatus]RECRUITING`, `AREA[Phase]PHASE3`,
    `AREA[LocationCountry]Albania`, të bashkuara me ` AND `.
  - Faqëzimi: `pageToken` nga `nextPageToken` i përgjigjes.
- Detajet: `GET https://clinicaltrials.gov/api/v2/studies/{nctId}`

**Gjetje të verifikuara live më 25 dhjetor 2026:**
- `Access-Control-Allow-Origin: *` — thirrjet nga shfletuesi funksionojnë.
- Përgjigja e kërkimit NUK përmban `totalCount` (u testua me pageSize 2 dhe 10).
- Parametri `agg` kthehet si i panjohur: "`agg` is unknown parameter".
- Prandaj statistikat (numri i rezultateve + ndarja sipas gjendjes/fazës)
  **llogariten nga rezultatet e ngarkuara** (deri në 50 për faqe, me
  "Ngarko më shumë") — dhe kjo thuhet qartë në ndërfaqe dhe në README.
- Filtri i kombinuar status+fazë u verifikua: `diabetes` + RECRUITING +
  PHASE3 ktheu vetëm prova RECRUITING (përfshirë një PHASE2+PHASE3).
- Filtri i shtetit u verifikua: `diabetes` + LocationCountry=Albania ktheu
  2 prova me vendndodhje në Shqipëri.

## Çfarë ndryshon nga origjinali (Base44)

- **Kërkimi funksionon pa kredite:** origjinali thërriste funksionet
  backend të Base44 (`searchTrials` etj.) dhe dështonte me 402 kur kreditet
  mbaronin. Ky version thërret ClinicalTrials.gov drejtpërdrejt.
- **Intro e re:** origjinali nuk kishte intro video; ky version hapet me
  klipin kinematografik re → male me borë (me buton "Kalo intro").
- **Pa llogari / pa ruajtje:** origjinali kishte "prova të ruajtura" dhe
  analitikë suksesi për fazë (që kërkonte backend). Ky version nuk ruan
  asgjë dhe nuk ka analitikë suksesi — statistikat janë vetëm numërime
  të rezultateve të kërkimit.
- **Pa krahasim provash:** origjinali kishte "Krahason Provat Klinike";
  nuk u rindërtua në këtë version (mund të shtohet më vonë).
- **"Vetëm provat me rezultate"** zbatohet në klient (filtron provat e
  ngarkuara që kanë `resultsSection`), jo në server — API-ja v2 nuk ofron
  filtër boolean për këtë.
- **Footer:** lidhja "Kodi burimor (MIT)" është placeholder — lidhja reale
  me GitHub shtohet pas publikimit (nuk u shpik asnjë URL repo-je).

## Verifikimi

- `node --check app.js` — sintaksa OK.
- Server lokal (`python3 -m http.server`) — faqja, CSS, JS dhe videoja
  shërbehen me 200.
- Thirrjet reale ndaj API-së u testuan me curl/Python (diabetes, Alzheimer,
  filtra status/fazë/shtet, detaje për NCT07246421) — të gjitha kthyen
  të dhëna reale.
- Test end-to-end në shfletues headless (Playwright + Chromium, me të dhëna
  reale të API-së) — **të gjitha kaluan, 0 gabime console, 0 kërkesa të
  dështuara:**
  - Intro: videoja luan (8 s, 1920×1080), butoni "Kalo intro" funksionon,
    kalon në aplikacion.
  - Kërkimi "diabetes": 50 karta, statistikat të dukshme (50 të ngarkuara;
    p.sh. Përfunduar · 35, Aktive pa rekrutim · 4, Në rekrutim · 3).
  - Detajet për NCT07246421 ("Glucagon Resistance in Patients With MASLD
    and T2DM"): përmbledhje, kritere përfshirje/përjashtimi, vendndodhje,
    kontakte dhe lidhje te ClinicalTrials.gov — të gjitha reale.
  - Filtri RECRUITING: 50 karta, të gjitha me stemën "Në rekrutim".
  - Kërkimi "Alzheimer disease": 50 karta (e para: "Effect of Physiologic
    Insulin Administration on Cognition").
  - "Ngarko më shumë": 50 → 100 karta.
- Dy gabime u gjetën dhe u rregulluan gjatë testimit: (1) fusha e
  kritereve në API-n v2 quhet `eligibilityCriteria`, jo `criteria`;
  (2) shiriti i statistikave shfaqej bosh para kërkimit, sepse rregulli
  CSS `display: flex` e anulonte atributin `hidden` — u shtua
  `[hidden] { display: none !important; }`.
- Shënim: shfletuesi headless në këtë VM nuk arrin dot direkt internetin
  (egress-i kërkon proxy me autentikim që Chromium-i nuk e përdor);
  testi përdori interceptim të kërkesave dhe i plotësoi nga Node me të
  dhëna reale të API-së. Në shfletuesin e një përdoruesi normal, thirrjet
  shkojnë drejtpërdrejt (CORS: `Access-Control-Allow-Origin: *`).
