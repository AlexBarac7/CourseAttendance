# Cerințe și dovezi · P42

Lista provine din fișa P42 și din Laboratorul 2. Pentru a marca un rând OK,
înregistrează codul și testul aplicabil, apoi dovada de pe live sau din pilot.
O liniuță indică o dovadă încă necolectată.

## Cerințe funcționale

| ID | Cerință | Stare | Cod (fișier:linie) | Test | Dovadă live sau pilot |
|---|---|---|---|---|---|
| F-01 | Cursuri, grupe, întâlniri recurente cu excepții și înscriere prin importul listelor de grupă. | TODO | — | — | — |
| F-02 | Cadrul didactic pornește sesiunea și afișează un cod sau QR rotativ. Studentul face check-in din PWA cu cont universitar. | TODO | — | — | — |
| F-03 | Serverul validează codul și fereastra sesiunii, marchează întârzierile și acceptă un singur check-in per student per sesiune. | TODO | — | — | — |
| F-04 | Afișează semnale pentru rețele sau locații diferite, cod vechi cu două generații, dispozitiv comun, check-in-uri apropiate cu același fingerprint și, opțional cu consimțământ, geolocație în afara campusului. Decizia aparține cadrului didactic. | TODO | — | — | — |
| F-05 | Studentul încarcă documentul de motivare. Cadrul didactic sau secretariatul aprobă. Studentul vede calculul pragului de prezență. | TODO | — | — | — |
| F-06 | Rapoarte per curs și student, export în formatul cerut și istoric pentru corecțiile manuale cu motiv. | TODO | — | — | — |
| F-07 | Cadrul didactic pornește sesiunea și generează codurile local fără internet, apoi sincronizează. | TODO | — | — | — |
| F-08 | Roluri distincte pentru student, cadru didactic, secretariat și admin. | TODO | — | — | — |

## Cerințe tehnice

| ID | Cerință | Stare | Cod (fișier:linie) | Test | Dovadă live sau pilot |
|---|---|---|---|---|---|
| T-01 | Coduri derivate criptografic din secretul sesiunii și fereastra de timp, cu toleranță de ±1 fereastră și teste cu timp simulat. | TODO | — | — | — |
| T-02 | Fingerprint prudent, documentat cu semnalele folosite, limitele și implicațiile GDPR. Semnalele sunt orientative. | TODO | — | — | — |
| T-03 | Check-in idempotent, cu test documentat pentru 200 de cereri în 10 secunde. | TODO | — | — | — |
| T-04 | PWA instalabilă și sincronizare offline testată pentru două sesiuni la aceeași întâlnire. | TODO | — | — | — |

## Twist

| ID | Cerință | Stare | Cod (fișier:linie) | Test | Dovadă live sau pilot |
|---|---|---|---|---|---|
| X-01 | Semnal măsurabil pentru fiecare metodă identificată în interviuri, cu rată de fals pozitiv estimată din pilot. | TODO | — | — | — |
| X-02 | Scor explicabil, cu motivele afișate cadrului didactic, care ia decizia. | TODO | — | — | — |
| X-03 | Rotație robustă la ceasul telefonului decalat cu 40 s și la latența din sala de curs. | TODO | — | — | — |
| X-04 | Documentează atacurile pe care sistemul nu le poate detecta. | TODO | — | — | — |

## Definition of Done

| ID | Cerință | Stare | Cod (fișier:linie) | Test | Dovadă live sau pilot |
|---|---|---|---|---|---|
| DOD-01 | Trei întâlniri reale cu minimum 20 de studenți și semnalele apărute documentate în PILOT.md. | TODO | — | — | — |
| DOD-02 | Teste cu timp simulat pentru codurile rotative, inclusiv ceas desincronizat. | TODO | — | — | — |
| DOD-03 | Fiecare semnal de fraudă are test și rată de fals pozitiv documentată. | TODO | — | — | — |
| DOD-04 | Raport în formatul regulamentului, acceptat de cadrul didactic. | TODO | — | — | — |
| DOD-05 | Încercările controlate ale studenților intervievați și rezultatele lor sunt documentate în PILOT.md. | TODO | — | — | — |

## Dovezi din Laboratorul 2

- **Live și deploy**. HTTPS stabil, build de producție, bază persistentă, migrări automate, verificare de sănătate care include baza de date și deploy automat la merge pe `main`. Dacă sunt necesare joburi, acestea rulează pe infrastructura găzduită. Smoke test după deploy, inclusiv autentificarea pentru fiecare rol.
- **CI**. Ledger lint, teste pe PostgreSQL real, E2E și audit de dependențe. Minimum 10 teste verzi până la predare.
- **Input uman**. Interviul cu cadrul didactic și cinci studenți consemnează data, canalul, rolul și acordul. Deciziile citează răspunsurile relevante. Pilotul și acceptul asupra raportului sunt dovezi distincte.
- **Securitate**. Verifică autorizarea pe server pe rol și resursă, cookie-urile și CSRF, headerele CSP și HSTS, limitele de cereri, persistența și accesul la documentele private. Într-un deploy cu mai multe instanțe folosește un rate limiter comun.
- **Predare**. Conturi demo funcționale pentru toate rolurile, video live și dovezi pentru afirmațiile din SUBMISSION.md. Datele de demo se disting de rezultatele pilotului.
