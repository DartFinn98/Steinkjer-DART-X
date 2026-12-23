# Slik spiller dere 501 på nett

Begge trenger en bekreftet konto, hver sin dartskive og internett. Kamera er ikke nødvendig. Hver spiller fører bare sine egne poeng.

En rød prikk ved **Nettkamp** i menyen varsler om ubesvarte invitasjoner. Menyen sjekker automatisk etter nye invitasjoner.

Pågående nettkamper vises med spillernavn og stilling under **Live**, også for besøkende som ikke er innlogget. Invitasjoner og kontoopplysninger vises ikke.

## Treningskamp

1. Logg inn og åpne **Nettkamp** på begge enhetene.
2. Den ene velger motstanderen under **Inviter til treningskamp**, velger kampformat og sender invitasjonen.
3. Motstanderen åpner invitasjonen under **Dine nettkamper** og trykker **Godta**. Den som inviterte, starter første legg. Deretter bytter dere på å starte.
4. Når det er din tur, skriver du totalsummen og antall piler du brukte. Merk av **Siste pil var dobbel** ved utgang og trykk **Før poeng**. Merk **Registrer bust** dersom turen var bust.
5. Motstanderen ser oppdatert stilling og fører sin tur. Oversikten oppdateres automatisk.

Ved bust beholdes stillingen fra før turen. Du kan angre din siste tur før motstanderen har ført eller bekreftet sluttresultatet. Etter 42 piler hver uten utgang kaster dere mot bull og velger begge spilleren som kom nærmest. Hvis dere velger forskjellig, må valget rettes før dere kan fortsette.

## Turneringskamp

1. Begge må melde på seg selv til samme klubbkveld under **Påmelding**. En administrator trekker turneringen og markerer spillerne som klare.
2. Åpne **Nettkamp**. Under **Påmelding til netturnering** bekrefter hver spiller at påmeldingen gjelder dem selv. Endres navn, dato eller konto på påmeldingen, må den bekreftes på nytt.
3. Når begge har bekreftet, kan en av dere velge kampen under **Inviter til turneringskamp**. Motstanderen godtar invitasjonen under **Dine nettkamper**.
4. Før poengene som i en treningskamp. Ingen av dere kan samtidig spille eller dømme en annen turneringskamp. En nettkamp teller med i grensen på fem samtidige turneringskamper, men opptar ikke en fysisk bane.
5. Når kampen er avgjort, kontrollerer motstanderen sluttstillingen og trykker **Bekreft sluttresultatet**. Først da lagres resultat og statistikk i turneringen. Spilleren som førte den siste turen, kan angre den før bekreftelsen.

En pågående nettkamp kan ikke fortsettes på den vanlige turneringstavlen. Begge spillerne må bruke **Nettkamp**.

## Hvis noe skjer

- **Ingen kamp å invitere til:** Kontroller at turneringen er trukket, at begge har bekreftet riktig påmelding og er markert som klare, og at kampen ikke allerede pågår.
- **Forbindelsen forsvant:** Behold nettkampsiden åpen og vent på oppdatering. Hvis appen ikke vet om en tur ble lagret, kan du sende den samme turen på nytt uten å føre den dobbelt. Hvis du har lukket eller lastet siden på nytt, må dere kontrollere stillingen før du eventuelt fører turen på nytt.
- **Kampen må stoppes:** En av deltakerne kan velge **Avbryt nettkampen**. En avbrutt turneringskamp åpnes for ny start uten resultat.

For å aktivere nettkamper under Live må `supabase/online_501_live.sql` installeres etter `supabase/online_501.sql`.
