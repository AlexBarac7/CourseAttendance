# Context · CourseAttendance

P42 covers attendance for university courses and labs. The pilot requires the
instructor's agreement, three real class meetings with at least 20 students,
and interviews with the instructor and five students. The Rețele locale pilot
will use third-year ISM subgroups 31/1 and 31/2. The instructor agreed to 12 and 19 January 2027.
The three actual meetings and expected participant count remain open. See [Q-001](docs/agents/OPEN-QUESTIONS.md#q-001--which-course-instructor-and-three-meetings-will-be-used-for-the-pilot).

| Term | Meaning in this project |
|---|---|
| Meeting | A scheduled occurrence of a course or lab, including an exception to its recurring schedule. |
| Attendance session | The period an instructor opens for students to check in to a meeting. |
| Rotating code | A code derived from a session secret and a time window. The same code can be displayed as a QR code. |
| Check-in | The record of a student's attendance in a session. Each student can check in once per session. |
| Fraud signal | An explainable observation the instructor can review before making a decision. |
| Absence excuse | A request for an absence to be excused, reviewed by the instructor or the secretariat. |

The roles are Student, Instructor, Secretariat, and Admin. The course's policy
determines how to handle late arrivals and absence excuses, how to calculate
eligibility for the exam, and which report format to use.

## Original P42 brief

P42 · Prezența la curs cu coduri rotative și detecție de fraudă
Categoria C · Universitate · Dificultate ★★★★ · Efort estimat ~36h · Runda 2 · 1 student
Pe scurt: sistem de prezență pentru cursuri și laboratoare: profesorul afișează un cod / QR care se schimbă la câteva secunde, studenții îl scanează de pe telefon, iar sistemul detectează semnalele de fraudă (cod trimis pe grup, prezența de acasă), gestionează motivările și produce rapoartele cerute de regulament.
🧑 Input uman obligatoriu
Un curs sau laborator real, cu acordul cadrului didactic: rulezi sistemul la minim 3 întâlniri reale cu minim 20 de studenți. Interviu cu profesorul: cum face prezența azi, ce reguli are (procent minim, motivări), ce fraudă a văzut. Interviu cu 5 studenți: cum s-ar păcăli sistemul (serios, întreabă-i). INTERVIEW.md + PILOT.md cu datele celor 3 întâlniri și ce semnale au apărut.

Context real
Prezența se face pe foaie, care circulă prin sală și ajunge și la cei care nu sunt în sală. Codul de pe tablă se trimite pe grupul de WhatsApp în 10 secunde. Profesorul vrea un raport corect la final de semestru și nu vrea să fie polițist.
Cerințe funcționale (must)
Cursuri, grupe, întâlniri (recurente, cu excepții), înscrierea studenților (import din lista de grupe).
Sesiune de prezență: profesorul pornește sesiunea, ecranul proiectat arată un QR / cod care se rotește la N secunde; studentul scanează din PWA, cu cont universitar.
Validare pe server: cod valid în fereastra lui (cu toleranță), un singur check-în per student per sesiune, fereastra de timp a sesiunii (întârziere marcată separat).
Semnale de fraudă calculate și afișate profesorului, nu aplicate automat: același cod folosit de pe rețele / locații foarte diferite, check-în cu codul rotit deja de 2 generații, dispozitiv folosit pentru mai mulți studenți, check-în la secunda după un coleg cu același fingerprint, geolocație (opțională, cu consimțământ) în afară campusului.
Motivări: studentul încarcă documentul, profesorul sau secretariatul aprobă; regulile de regulament (procent minim de prezențe pentru intrarea în examen) calculate și afișate studentului.
Rapoarte: per curs, per student, export în formatul cerut de regulament; istoric de modificări manuale (profesorul marchează prezent cu motiv).
Mod offline pentru profesor (sesiunea pornește și codurile se generează local dacă pică netul în amfiteatru; se sincronizează după).
Roluri: student, cadru didactic, secretariat, admin.
Cerințe tehnice specifice
Codurile sunt derivate criptografic (TOTP-like: secret per sesiune + fereastră de timp), nu generate aleator și stocate; validarea acceptă ±1 fereastră; teste cu timp simulat.
Fingerprint-ul dispozitivului e calculat prudent și documentat (ce semnale, ce limite, GDPR); niciun semnal nu e "dovadă".
Check-în-ul e idempotent și rezistă la 200 de cereri în 10 secunde (test de încărcare documentat).
PWA instalabilă; sincronizarea offline a profesorului e testată cu conflicte (două sesiuni pentru aceeași întâlnire).
🌀 Twist: să prinzi frauda fără să acuzi pe nedrept
Studenții din interviu îți vor spune cum ar trișa: trimit poza codului pe grup, se loghează cu contul colegului, unul scanează pentru trei. Pentru fiecare metodă implementezi un semnal măsurabil, cu rata de fals pozitiv estimată pe datele din pilot (un student cu telefonul pe datele mobile lângă unul pe Wi-Fi nu e fraudă). Semnalele se agregă într-un scor explicabil, profesorul vede "de ce", iar decizia e a lui. Rotația codurilor trebuie să funcționeze cu ceasuri nesincronizate (telefonul studentului e cu 40 de secunde în urmă) și cu latența reală din amfiteatru. Documentezi ce atacuri nu poți detecta.

Variabilele tale
Cursul real, profesorul și cele 3 întâlniri.
Fereastra de rotație, toleranța și regulile de regulament (procent minim).
Semnalele activate și pragurile lor, cu ratele de fals pozitiv măsurate.
✅ Definition of Done
Sistemul a rulat la 3 întâlniri reale cu minim 20 de studenți (PILOT.md, cu semnalele apărute).
Codurile rotative au teste cu timp simulat, inclusiv ceas desincronizat.
Fiecare semnal de fraudă are un test și o rată de fals pozitiv documentată.
Raportul de prezență e în formatul cerut de regulament și profesorul l-a acceptat.
Studenții intervievați au încercat să trișeze la pilot; ce a ieșit e în PILOT.md.
