# MuldVillak

Originaalne eestikeelne viktoriinimäng. 750 vihjet 30 laual (lisaks 30 finaaliküsimust), Kuldpanus,
viimane küsimus panustega, helid, TV täisekraan, ekraani ärkvel hoidmine
mängu ajal (Screen Wake Lock, ☀️ nupp; toetatud brauserites nt Chrome
Androidis — vanem iOS Safari ei pruugi toetada, siis pikenda telefoni
ekraani väljalülitusaega seadetes).

Välimus: 4 valitavat kujundust (Stuudio, Must ja kuld, Põhjamaine, Retro),
valik jääb seadmele meelde.

Mäng: https://jatsku.github.io/ (ka https://jatsku.github.io/muldvillak/)

- **Üksikmäng / sama seade:** 1–4 mängijat, sumistid klahvidega 1–4. Töötab alati.
- **Ruumi-mäng telefonidega:** juht loob ruumi (5-täheline kood), mängijad
  liituvad telefoniga (`?room=KOOD`), sumistavad oma telefonist. Esimene
  sumistus võidab (Firebase transaction), liiga varane vajutus = 2 s lukk.
  Vajab ühekordset Firebase seadistust allpool.

## Firebase seadistus (ühekordne, ~5 min)

1. Ava https://console.firebase.google.com → **Add project** (nt `muldvillak`).
   Google Analytics võib välja lülitada.
2. Vasakult **Build → Realtime Database → Create Database** →
   asukoht **europe-west1** → alusta **locked mode** (reeglid paneme ise).
3. Vahekaart **Rules**: kustuta olemasolev, kleebi faili
   `database.rules.json` sisu → **Publish**.
4. **Build → Authentication → Get started → Sign-in method →
   Anonymous → Enable → Save.**
5. Projekti ülevaates vajuta **</>** (Web) → registreeri rakendus
   (nt `muldvillak-web`, Hosting pole vaja) → kopeeri `firebaseConfig`
   väärtused.
6. Anna need väärtused H.O.M.E.R-ile või kleebi ise faili
   `firebase-config.js`. Vajalikud väljad: `apiKey`, `authDomain`,
   `databaseURL`, `projectId`, `appId`. Need on avalikud veebirakenduse
   tunnused, **mitte paroolid** — turvalisuse annavad andmebaasi reeglid.
7. Pärast configi lisamist: juht vajutab „Loo ruum“, mängijad avavad
   telefonis lingi, sisestavad nime ja liituvad.

Märkused: tasuta Spark plaanist piisab peomänguks. Õiged vastused hoiab
juhi seade lokaalselt ega saada neid andmebaasi. Finaali panused/vastused
on ruumi liikmetele tehniliselt loetavad (peomängu ausus).
