# CourseAttendance

Proiect II · P42 · Prezența la curs cu coduri rotative și detecție de fraudă

Aplicația va permite cadrului didactic să deschidă o sesiune de prezență și să
proiecteze un QR rotativ. Studenții fac check-in din PWA, iar cadrul didactic
vede semnalele de fraudă și explicațiile lor. Proiectul include motivări,
rapoarte de prezență, istoric de corecții și pornirea sesiunii profesorului
fără conexiune, cu sincronizare ulterioară.

## Stare

Repository inițial cu fluxurile Graffino v1 și verificarea registrului în CI.
Stack-ul, furnizorul de hosting și regulile pilotului sunt de confirmat.

- [Context și vocabular](CONTEXT.md)
- [Cerințe și dovezi](docs/REQUIREMENTS.md)
- [Întrebări deschise](docs/agents/OPEN-QUESTIONS.md)
- [Fluxul Graffino](docs/agents/README.md)

```sh
python3 docs/agents/tools/ledger-lint.py
```
