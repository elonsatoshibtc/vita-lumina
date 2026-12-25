# Vita Lumina — rebuild i pavarur (pa Base44)

Një aplikacion statik për kërkimin e provave klinike, i rindërtuar nga e para
pas bllokimit të eksportit nga Base44 (ZIP export kërkon plan me pagesë).
Nuk ka backend, nuk ka çelës API, nuk ka shërbime me pagesë.

## Çfarë bën

- **Intro kinematografike:** kur hapet faqja, luan klipi 8-sekondësh
  `assets/intro.mp4` (re → male me borë) dhe pastaj kalon në aplikacion.
  Mund të kalohet me butonin "Kalo intro".
- **Kërkimi:** kërkon drejtpërdrejt në **ClinicalTrials.gov API v2**
  (falas, pa çelës) — sipas sëmundjes/gjendjes, plus filtra për gjendjen
  e rekrutimit, fazën dhe shtetin.
- **Rezultatet:** karta me titull, numër NCT, gjendje, sponsor, fazë,
  status dhe vendndodhje. Butoni "Ngarko më shumë" sjell faqen tjetër.
- **Detajet:** klikimi i një karte hap detajet e plota — përmbledhje,
  lloji/faza/statusi, datat, kriteret e përshtatshmërisë, vendndodhjet,
  kontaktet dhe lidhjen te ClinicalTrials.gov.
- **Statistikat:** numri i rezultateve të ngarkuara + ndarja sipas gjendjes
  dhe fazës (llogaritur nga rezultatet e ngarkuara — API-ja v2 nuk kthen
  numrin total dhe nuk pranon agregim).

## Si ta ekzekutosh lokalisht

```bash
cd vita-lumina-rebuild
python3 -m http.server 8080
# hap http://localhost:8080
```

Çdo server statik mjafton (p.sh. `npx serve`). **Mos e hap me `file://`** —
videoja dhe fontet funksionojnë më mirë përmes HTTP.

## Si ta publikosh

Çdo host statik:

- **Cloudflare Pages:** krijo projektin, ngarko këtë dosje (ose lidhe me
  repo-n e GitHub-it). Nuk ka hap ndërtimi — `index.html` është pika e hyrjes.
- **GitHub Pages / Netlify / Vercel:** e njëjta gjë — ngarko dosjen siç është.

## Struktura

```
index.html          Faqja kryesore (gjithë UI-ja në shqip)
styles.css          Dizajni: hero i errët kinematografik, theks teal
app.js              Logjika: intro, kërkimi, filtrat, statistikat, detajet
assets/intro.mp4    Klipi i hapjes (8 s, 1920×1080)
README.md           Ky skedar
NOTES.md            Çfarë u ndërtua dhe çfarë ndryshon nga origjinali
```

## Të dhënat

Burimi i vetëm është ClinicalTrials.gov (U.S. National Library of Medicine),
API v2: `https://clinicaltrials.gov/api/v2/studies`. Kërkesat bëhen nga
shfletuesi i vizitorit; nuk ka server ndërmjetës dhe nuk ruhet asnjë e dhënë.
