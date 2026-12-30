see# Steinkjer DART-X

Norsk poengtavle for 501, Cricket, 121-utgang og Steins 5-kamp med stålpiler. Spill individuelt med én til fire spillere, eller dobbel i 2 mot 2. Lagkamerater deler poengsum og Cricket-felt og kaster annenhver tur. Steins 5-kamp spilles av to til fire spillere gjennom Superscore, Double Machine, Litt her og litt der, Utgangenes konge og Bullworker; resultatet lagres i kamparkivet med poengfordeling per spill. Etter at den nye spilltypen er lagt til, kjør `supabase/schema.sql` på nytt i Supabase for å oppdatere tillatte spilltyper. Velg bane 1–5; banevalget huskes på mini-PC-en og lagres med kampresultatet. Avsluttede kamper finnes i et søkbart kamparkiv med spillerstatistikk og registrerte turer. Velg best av 3, 5, 7 eller 9 legger for 501, Cricket og 121, og registrer kastene enkeltvis eller som en totalsum. Trykk på poengsummen for å rette den; bruk Angre for å rulle tilbake en retting eller et kast. Steinkjer DART-X håndterer bust og dobbel ut, viser legg- og kampresultater og kan installeres som en nettapp.

Se [brukerveiledningen for Steins 5-kamp](./docs/brukerveiledning-steins-5-kamp.md) for oppsett, poengregler og forklaring av alle fem spillene.
Se [brukerveiledningen for nettkamp](./docs/brukerveiledning-nettkamp.md) for trening og turnering på nett når funksjonen er aktivert.

På startsiden velger du spill på dartskiven og trykker **Fortsett** for å sette opp kampen. Du kan gå tilbake til spillvalget fra oppsettet. Innlogging, gjestespill og klubbinformasjon ligger nedenfor startsiden for besøkende som ikke er logget inn.

På forsiden og i menyen viser «Online» omtrent hvor mange tilkoblinger som er på nett, inkludert gjester. Hver åpen fane eller app teller som en tilkobling, ikke nødvendigvis en unik person. Telleren bruker Supabase Realtime og viser «utilgjengelig» hvis forbindelsen ikke fungerer; ingen navn eller besøks-ID lagres.

En rød prikk ved **Live** viser at minst én lokal kamp eller nettkamp pågår. På forsiden leder **Live** til kampoversikten; på mobil vises prikken også på menyknappen. Varslingen oppdateres omtrent hvert 15. sekund, eller hvert tredje sekund når liveoversikten vises. Avsluttede kamper og kamper som venter på resultatbekreftelse teller ikke med.

Besøkende og spillere kan sende forslag eller melde feil med **Gi tilbakemelding** på forsiden eller i menyen. Kontaktinformasjon er valgfri; ikke send passord eller sensitive personopplysninger. Bare klubbadministratorer kan lese og slette meldingene under **Administrasjon**. Meldingene lagres til en administrator sletter dem; listen viser de 100 nyeste. Nettforbindelse er nødvendig, og meldinger legges ikke i en offline-kø. Kjør `supabase/feedback.sql` etter `supabase/schema.sql` i hvert Supabase-prosjekt før funksjonen tas i bruk. Åpne innsendinger kan misbrukes til spam og bør overvåkes.

På forsiden kan alle åpne **Klubbchat** under spillvalget. Alle kan lese og skrive, og navnene er selvvalgte og ikke bekreftet. Unngå sensitiv informasjon. Chatten viser de 50 nyeste meldingene og oppdateres omtrent hvert 15. sekund mens den er åpen. Klubbadministratorer kan slette meldinger. Meldinger skjules etter sju dager og slettes av en databasejobb som kjører hvert minutt. Kjør `supabase/club_chat.sql` etter `supabase/schema.sql` for å opprette chatten og `pg_cron`-jobben; kontroller at jobben fungerer og overvåk den. Den åpne chatten kan misbrukes, selv om en samlet grense begrenser antall meldinger per minutt. Nettforbindelse kreves.
Appens sider bruker svart og gull fra klubblogoen, mens spillerkortene på poengtavlen beholder fargene sine. Min statistikk har en egen dekorativ dartbakgrunn uten spillerinformasjon.

I Cricket vises kortet til spilleren som har tur, med feltene 20–15 og bull. Oversikten over de andre spillerne viser poeng og treff, inkludert lukkede felt. Registrer hver pil ved å trykke S, D eller T på riktig felt, eller **Bom**. Turen føres automatisk etter tre piler. Bruk **Angre siste pil** før turen er fullført, eller **Angre** for å angre en ført tur. Bull har enkel og dobbel, men ingen trippel.

Innloggede kan velge egne bakgrunns- og tekstfarger under **Min statistikk → Farger på poengtavlen**. Spillerkortfargene følger spillerprofilen i trening og turnering når kontoen er knyttet til en spiller. Andre innloggede som viser poengtavlen kan se disse fargene. Tavlefargene følger kontoen som er innlogget på enheten, men Cricket bruker sin egen svarte og gylne bakgrunn og beholder spillerkortfargene. Oversikten over nettkamper har også fast svart og gyllent design; valgte tavlefarger brukes fortsatt i selve nettkampen. Gjestespill bruker standardfargene. Kjør det oppdaterte `supabase/schema.sql` før funksjonen tas i bruk.

I treningskamper med 501 eller 121 brukes den samme poengtavlen som i turneringer. Med to spillere vises poengfeltet mellom spillerne på brede skjermer. Aktiv spiller er markert med en tydelig ramme, og feltet under poengsummen viser hva som blir igjen før turen registreres. 501 og turneringskamper bruker en svart og gyllen bakgrunn med diskrete dart- og lysdetaljer; spillerkort med egne farger beholder fargene sine. Bullkast-sidene har en egen bakgrunn med en stor, dempet dartskive. Bruk **Flere valg** for blant annet enkeltpiler og utgangstabell, og **Skjul statistikk** for å skjule statistikken for alle spillerne. I 501, 121 og Cricket kan **Skjul kastoversikt** skjule oversikten uten å slette registrerte kast; bruk **Vis kastoversikt** for å vise den igjen.

**Steinkjer-duellen** er en dobbelutfordring for to spillere. Velg spilltypen, skriv inn to forskjellige navn og kast tre piler annenhver gang i tre turer. Registrer 0–3 treff etter hver tur. Appen velger først D16, deretter D20, D8, D10, D12, D4 og D2, med to forsøk per dobbel; deretter velges dobbelen med lavest gjennomsnitt. Resultatet sammenlignes med siste forsøk på samme dobbel. Bruk samme spillernavn for å finne igjen historikken. Fullførte dueller lagres i kamparkivet på samme måte som andre kamper; gjesters resultater er midlertidige og slettes når gjesteøkten avsluttes. Ved oppgradering må `supabase/schema.sql` kjøres på nytt i Supabase før duellresultater kan synkroniseres.

Spillernavn kan legges til, velges og slettes fra spillerlisten. Bekreftede kontoer vises automatisk i **Spillere** og i forslagene når du velger spillere til en kamp. Ved kontooppretting velger brukeren et visningsnavn på 1–24 tegn; visningsnavnet deles i klubbens spillerliste, aldri e-postadressen. Knappen **Påmelding** åpner påmelding til kommende mandags- og torsdagskvelder. Med Supabase lagres påmeldingene delt, og hver innloggede bruker kan endre eller slette sin egen påmelding. Innloggede brukere kan også knytte kontoen til et spillernavn, laste opp et privat profilbilde og se samlet kampstatistikk under **Min statistikk**. Profilbilder kan være JPG, PNG eller WebP på opptil 2 MB. Gjestespillere kan fortsette uten konto ved å velge et visningsnavn. Gjestens spillerliste og kampresultater lagres bare midlertidig i gjeldende nettleserfane; de slettes når gjesteøkten avsluttes eller fanen lukkes, og deles ikke med klubben. Uten Supabase lagres påmeldinger lokalt i nettleseren, og profilstatistikk og profilbilder krever en innlogget Supabase-konto. Påmelding og profilkobling krever nett når Supabase er konfigurert. På en enhet der appen allerede er åpnet på nett, kan den også brukes offline. Lokale kamp- og spillerendringer lagres på enheten og synkroniseres når forbindelsen kommer tilbake. Hvis synkronisering feiler, viser appen hvilken type endring som står igjen og Supabase-feilen som må løses. E-postrapporter prøves sendt på nytt når forbindelsen og e-posttjenesten er tilgjengelige, men regnes ikke som ventende kampdata. Sletting av en spillerprofil fjerner ikke tidligere kampresultater.

## Kom i gang

Krever Node.js og npm. Fra prosjektmappen:

```sh
npm install
npm run dev -- --host 0.0.0.0
```

Åpne adressen Vite viser. For mobil må telefon og datamaskin være på samme Wi-Fi; åpne datamaskinens lokale IPv4-adresse med porten Vite viser.

### X-Scoore-prototype

Åpne **X-Scoore** i hovedmenyen, eller start utviklingsserveren og åpne `/x-scoore.html` på den lokale Vite-adressen. Under **Ekte kameraer** kan du gi tilgang og bruke ett kamera; kamera 1 er klart fra start, og velges automatisk hvis bare ett kamera finnes. Du kan legge til opptil fire ulike kameraer totalt. Velg og start hvert kamera separat; bildene vises bare på enheten, og kameraene stoppes når du forlater modusen. For hvert kamera kan du justere lysstyrke, kontrast og zoom i forhåndsvisningen. Du kan også markere skivens midtpunkt og ytterkanter på et stillbilde som forberedelse til senere kalibrering. Stillbildet er uten justeringer, og markeringene forsvinner når kameraet stoppes. Treffene nedenfor er fortsatt simulerte og kan korrigeres før en simulert tur bekreftes. Prototypen gjør ikke bildegjenkjenning, sender ikke poeng til nettkamp og lagrer ingen kampdata.

Nett-501 krever `supabase/online_501.sql` installert etter det vanlige skjemaet. `tests/online_501.sql` og `tests/online_501_tournament.sql` er databasetester som bare skal kjøres mot et isolert testprosjekt.

## Produksjonsbygg

```sh
npm run build
npm run preview
```

## Gratis publisering med Netlify

Prosjektet inneholder `netlify.toml`, som bygger appen og publiserer `dist/` automatisk.

1. Legg prosjektet i et GitHub-repositorium og koble repositoriet til en Netlify-konto med gratisplan.
2. Netlify bruker byggekommandoen `npm run build` og publiseringsmappen `dist` fra `netlify.toml`.
3. Legg `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` inn under nettstedets miljøvariabler i Netlify. Bruk Supabase Project URL og anon/public key; ikke bruk `service_role`-nøkkelen.
4. Publiser nettstedet, og legg Netlify-adressen til i Supabase Auth sine Site URL- og Redirect URL-innstillinger.
5. Følg Supabase- og Resend-oppsettet nedenfor for delt spillerliste, kampdata, kontoer og e-postrapporter.

Produksjonsappen krever Supabase-variablene. Uten dem viser den en konfigurasjonsmelding i stedet for å bruke lokal lagring som om dataene var delt.

## Kontoer og felles lagring

Appen bruker Supabase Auth for e-post/passord-kontoer. Ved registrering oppgir brukeren et visningsnavn, og bekreftede kontoer vises automatisk i spillerlisten. Visningsnavnene er synlige for besøkende som åpner **Spillere**; e-postadressene deles ikke. Når Supabase er konfigurert, kan brukeren logge inn eller fortsette som gjest. Kontoer gir tilgang til de delte klubbdataene, mens gjester bare kan bruke poengtavlen med et visningsnavn. Gjestens data holdes midlertidig i fanens session-lagring og blir ikke sendt til Supabase.

1. Opprett et Supabase-prosjekt.
2. Kjør `supabase/schema.sql` i prosjektets SQL Editor. Kjør filen på nytt ved oppgradering for å oppdatere tabeller, policyer og funksjoner. Spillerkatalogen deler bare visningsnavn, ikke e-postadresser.
3. Kopier `.env.example` til `.env.local`, og fyll inn prosjektets Project URL og anon/public key som `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY`.
4. I Supabase Auth-innstillingene setter du Site URL og tillatte redirect-adresser for lokal utvikling og publisert domene. E-postbekreftelse kan være aktivert for nye kontoer. Tilbakestilling av passord bruker samme adresse; legg både lokal adresse og publisert domene i listen over tillatte redirects.
5. Legg de samme miljøvariablene inn i webhotellet før du bygger og publiserer appen.
6. Bekreft et avsenderdomene i Resend.
7. Sett `RESEND_API_KEY` og `RESEND_FROM_EMAIL` som Edge Function secrets i Supabase Dashboard. Ikke legg Resend-nøkkelen i `.env.local` eller frontend-koden.
8. Publiser e-postfunksjonen med `supabase functions deploy send-match-report`. Funksjonen krever gyldig Supabase-innlogging (`verify_jwt = true`).

Kampresultatrapporten sendes separat til hver bekreftede konto som har koblet spillerprofilen sin til en spiller i kampen. I turneringer sendes rapporten også til de bekreftede kontoene som meldte spillerne på, etter at turneringsresultatet er lagret. Manuelt påmeldte spillere kan motta rapporten dersom de har koblet en spillerprofil. Ved feil legges rapporten i kø på enheten for nytt forsøk ved synkronisering; enheten må fortsatt ha den lokale køen og tilgang til en konto med administratorrettigheter. At e-posttjenesten godtar en melding, garanterer ikke at den kommer frem til innboksen.

Bruk **Glemt passord?** på innloggingssiden for å få tilsendt en tilbakestillingslenke. Ikke legg en `service_role`-nøkkel i appen. Alle registrerte brukere får tilgang til de delte klubbdataene; del derfor registreringsadressen med personer som skal ha tilgang.

Rapporten inneholder kampresultat, leggseier, 3-pilssnitt, antall 100+-runder og 180-ere, høyeste runde og registrerte turer for hver spiller. I totalsummodus velges antall piler brukt manuelt. E-post kan ikke sendes før Supabase- og Resend-oppsettet over er fullført.

### Administrator for klubbpåmelding

Kjør `supabase/schema.sql` på nytt etter oppgradering for å opprette administratorroller, sikre policyer og rollefunksjoner. Den første administratoren må legges til manuelt i Supabase SQL Editor etter at kontoen er opprettet. Bytt ut e-postadressen med den som brukes til innlogging:

```sql
insert into public.club_admins (user_id)
select id
from auth.users
where lower(email) = lower('din-epost@example.no')
on conflict (user_id) do nothing;
```

Logg deretter inn i appen på nytt. Administratorer får menyvalget **Administrasjon**, der de kan se kommende deltakerlister samlet, legge til spillere uten konto på en valgt klubbkveld, rette navn eller dato, slette feilpåmeldinger og laste ned en CSV-fil for én eller alle klubbkvelder. Manuelle gjestepåmeldinger merkes i listen og er beskyttet mot duplikatnavn samme kveld. De kan også laste opp, laste ned og slette private klubb-dokumenter på opptil 25 MB per fil. Dokumentene er bare tilgjengelige for klubbadministratorer. Kjør `supabase/schema.sql` på nytt for å opprette den private Storage-bøtten, tillate gjestepåmeldinger uten konto og oppdatere tilhørende databasefunksjoner og administratorpolicyer. Administratorer kan også gi eller fjerne rollen ved å skrive inn e-postadressen til en eksisterende, e-postbekreftet konto. Kontoen må være opprettet før rollen gis. Rollen kan ikke gis direkte fra appen av en vanlig bruker, og administratorer kan ikke fjerne sin egen rolle. Administratorer ser også en knapp for å slette en feil live-kamp på hver bane under **Live**; en live-kamp som fortsatt pågår kan dukke opp igjen ved neste poengføring.

Administratorrollen håndheves av Supabase Row Level Security og databasefunksjoner; det er ikke tilstrekkelig å bare vise eller skjule menyknappen. Ikke del Supabase `service_role`-nøkkelen.

### Turnering på klubbkvelden

Liveoversikten viser dommernavnet for aktive turneringskamper.

Ved 12 påmeldte lager systemet automatisk tre puljer med fire spillere i hver.

Turneringsoppsettet ligger under **Administrasjon**, under deltakerlistene, og er bare tilgjengelig for klubbadministratorer. Velg klubbkveld, sett eventuelle seedingsnummer og trekk puljene fra påmeldingene. Antallet puljer beregnes automatisk, med høyst fem puljer og så jevn fordeling som mulig; ni spillere blir tre puljer med tre, 16 spillere blir fire puljer med fire, og over 20 spillere gir større puljer. Du trenger ikke endre puljeantallet manuelt fra kveld til kveld. Seedede spillere spres først. Alle møter alle én gang, bortsett fra i tremannspuljer der alle møter hverandre to ganger. Kampdagoversikten viser pågående kamper og leggstilling, baner som er i bruk eller ledige, og de neste kampene i køen. Den viser også dommeren: i puljespill foreslås en spiller som ikke deltar i kampen, men som skal spille senere i puljen; i cupen tildeles taperen fra forrige runde som dommer for neste runde. Pågående eldre kamper uten banenummer må tildeles en bane før appen kan bekrefte ledige baner eller starte nye kamper. Start hver kamp med **Spill kamp på poengtavla**; bane, foreslått puljedommer og kampstilling lagres automatisk i Supabase, og kampen kan fortsettes fra en annen innlogget enhet etter at nettleseren er lukket. Når kampen er ferdig, lagres resultatet og spillerstatistikken automatisk i turneringen. Administratorer kan rette eller angre et resultat fra kampoversikten; retting beholder kampens spillerstatistikk, mens angre fjerner resultat og statistikk og oppdaterer tabellen. Puljeresultater kan bare angres før cupen starter, og cuprunder kan bare endres før neste cuprunde er opprettet, slik at cupoppsettet ikke blir feil. Statistikkarket summerer tons (100+-runder), 180-ere, raskeste checkout målt i spillerens piler og høyeste utgang på tvers av pulje- og cupkamper; utskriften viser statistikken som er lagret når arket lages. Tabellene rangeres etter seire, leggdifferanse, seeding og navn. Administrator velger fortsatt hvem som går videre fra puljene. Cup-seedingen bygger på plassering i egen pulje, deretter seire, leggdifferanse, eventuell seed og navn. Første cuprunde pares fortrinnsvis på tvers av puljene; hvis dette ikke er mulig, kan spillere fra samme pulje møtes. Ved behov får de best rangerte spillerne walkover. I cupen opprettes neste runde automatisk når alle kampene i gjeldende runde er ferdige. Administratorer kan bruke **Skriv ut skjemaer** for å lage A4-ark for hver pulje med spillerliste, tabell og kampresultater; små puljer får større resultatfelt uten tomme spillerruter. Utskriften inneholder også et eget statistikkark med alle spillerne og felter for tons, 180-ere, raskeste checkout og høyeste utgang. Når cupen er trukket, blir cuprundene også med på egne utskriftsark med kampnumre som peker til riktig vinner i neste runde. Eldre turneringer kan åpnes fra **Arkiv for turneringsark** og skrives ut på nytt. Arkivet viser tydelig om puljekamper gjenstår eller en cuprunde er i gang. Administratorer kan slette én turnering eller bekrefte sletting av alle turneringer fra arkivet; sletting kan ikke angres. Arkivet lagrer turneringsdataene, og nettleserens utskriftsvalg kan brukes til å lagre PDF-kopier.

Cupen trekker de videregående spillerne i et seedet cupoppsett og gir walkover der det trengs. Kampformatet følger klubbens skjema: puljespill best av 3 legg, de første cuprundene best av 5, semifinaler best av 7 og finale best av 9. Med to spillere som går videre blir den ene cupkampen finalen; med fire blir første cuprunde semifinalene.

Før cupen opprettes kan administrator under **Administrer spillere i pulje** legge til påmeldte eller nye spillere og flytte spillere mellom puljer, også etter at puljespillet har startet. Ved flytting må administrator bekrefte at spillerens gamle puljekamper og resultater slettes; andre spilleres resultater beholdes. Når puljestørrelsen endres, kan derfor antall innbyrdes møter bli ulikt. En spiller som spiller eller dømmer en pågående kamp, eller har et låst nettresultat, kan ikke flyttes. Administrator kan registrere walkover for én kamp om gangen ved å velge vinneren, også mens kampen pågår på poengtavla. Da avsluttes kampen og den pågående kampframdriften slettes. En pågående nettkamp må først avbrytes av spillerne. Vinneren får seieren med nødvendige legg mot null, for eksempel 2–0 i best av 3. Resultatet vises som walkover og kan angres eller endres før neste cupfase er opprettet. Endringene lagres med konfliktkontroll; oppdater oversikten og prøv igjen hvis en annen bruker har endret turneringen samtidig.

Turneringstavlen viser store navn og poeng, leggstillingen øverst, statistikk og siste tur for begge spillere, samt dommeren. Etter at resultatet er lagret, kan neste tilgjengelige kamp på samme bane startes med **Klar til neste kamp**, uten å vente på andre kamper. Samme pulje prioriteres. Spillere må være klare og kan ikke spille eller dømme en annen kamp samtidig. En tildelt dommer er opptatt til kampen er ferdig. Dersom ingen kan dømme, vises «Ikke tildelt»; i puljespill kan også en annen ledig spiller i samme pulje foreslås.

Turneringskamper åpnes med totalsum som registreringsmåte. Skriv med tastaturet eller bruk tallknappene på skjermen, og trykk **Før poeng**. Under **Flere valg** kan du velge enkeltpiler, angi bust og bruke utgangstabellen. Aktive spesialvalg vises også når valgene er skjult. På brede skjermer vises poengføringen mellom spillerne; kastoversikten ligger nedenfor.

I 501 og 121 registrerer mellomromstasten en hel tur med miss (0 poeng og 3 piler) når poengfeltet eller selve siden har fokus.

Turneringer og resultater lagres i Supabase-tabellen `club_tournaments`. Kjør `supabase/schema.sql` på nytt etter oppgradering for å opprette eller oppdatere tabellen, databasefunksjonene og administratorpolicyene. Spillere er automatisk klare når nye puljer trekkes. Administratoren kan velge pause eller «Ikke møtt», og deretter sette spilleren som klar igjen. Eksisterende turneringer beholder sine lagrede statuser. Pulje 1–5 får som utgangspunkt henholdsvis bane 1–5. Administrator kan endre standardbanen for hver pulje, velge en annen ledig bane for en enkeltkamp eller flytte en pågående kamp til en ledig bane. Endring av standardbane flytter ikke pågående kamper. Når standardbanen er opptatt, kan administrator manuelt velge en annen ledig bane hvis begge spillerne er tilgjengelige. Programmet starter ikke en ny kamp på en opptatt bane, og Supabase kontrollerer også at to samtidige kamper ikke bruker samme bane. Spillerstatus og baneendringer oppdateres uten å overskrive kampframdrift som lagres samtidig. Klubbadministratorer kan starte opptil fem ulike turneringskamper samtidig, én per bane; kampframdrift og resultater lagres separat per kamp slik at banene ikke overskriver hverandre. Kampoversikten oppdateres automatisk mens turneringssiden er åpen.

Menyvalget **Ranking** viser en sammenlagt sesongranking for innloggede klubbmedlemmer. Fullførte pulje- og cupkamper gir 3 poeng for seier, 1 for uavgjort og 0 for tap; rangeringen bryter poenglikhet med antall seire, leggdifferanse og 180-ere. Tons, 180-ere og høyeste utgang summeres automatisk fra den registrerte kampstatistikken. Resultatrettinger og angrede kamper slår gjennom i rankingen fordi den beregnes fra turneringsresultatene som er lagret i Supabase. Registrerte spillere kobles sammen med kontoen sin på tvers av kvelder; manuelle gjestespillere kobles på navnet sitt.

## Regler

501 starter på 501 poeng, mens 121-utgang starter på 121. Begge bruker dobbel ut: siste pil må treffe en dobbel. Bust skjer hvis du går under 0, står igjen med 1 eller treffer 0 uten dobbel; poengsummen fra før turen beholdes.

I Cricket teller feltene 15–20 og bull. Tre treff lukker et felt; dobbel teller to treff, trippel tre, og indre bull to. Treff på et lukket felt gir poeng så lenge minst én motspiller ikke har lukket feltet. Alle feltene må være lukket, og du må ha minst like mange poeng som hver motspiller, for å vinne.

Når du registrerer en totalsum, må du også merke av hvis den siste pilen traff en dobbel for å fullføre en utgang.

**Steins 5-kamp** spilles av to til fire spillere og summerer poengene fra fem spill: Superscore gir 0, 1, 2, 4 eller 6 poeng per runde ut fra rundesummen; Double Machine gir 2 poeng per dobbel på D16, D13, D3, D20, D11, D5 og D10 i denne rekkefølgen, maksimalt 3 treff per runde; Litt her og litt der gir 3 poeng for trippel, 2 for dobbel og 1 for singel i sektorene 12, 3, 20, 11, 15, 1 og 19, maksimalt 3 treff per sektor; Utgangenes konge starter på 170 med to forsøk på inntil 9 piler, der utgang gir 30, 15 eller 2 poeng etter antall piler; Bullworker gir 2 poeng for bullseye og 1 for ytre bull, maksimalt 3 treff per runde. Resultatene og poengfordelingen lagres i kamparkivet.

Kampen starter med et bullkast. Spilleren som kommer nærmest bull, begynner. I kamper med flere legger starter neste legg med den neste spilleren i rekkefølgen. Hvis en 501-legg ikke er avgjort etter at hver spiller har kastet 42 piler, avgjøres leggen med bull-off: kast mot bull, og trykk på navnet til spilleren som kom nærmest.
