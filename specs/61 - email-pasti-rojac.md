# 61 — Mail mensile dei pasti a Rojac e relativi modelli

## Attori
Solo Admin. Maestra, assistente e genitore non vedono né l'invio né il
modello della mail.

## Obiettivo
Rojac (la mensa esterna) fattura all'asilo a fine mese. Dalla sezione
"Report", vista **Mensile**, l'admin invia a Rojac una mail di riepilogo
del mese con due numeri:

- **pasti bambini**: la somma dei pasti comunicati ogni giorno dalle
  maestre (il log "Comunicazione pasti" già mostrato nel report, vedi
  [16 - comunicazione-pasti-rojac.md](16%20-%20comunicazione-pasti-rojac.md)
  e [51 - report.md](51%20-%20report.md));
- **pasti insegnanti**: ogni giorno di scuola l'asilo ne chiede 2 in più,
  per le insegnanti; sono quindi 2 × i giorni di scuola del mese.

La mail ha come destinatario l'indirizzo di Rojac e, in copia (CC),
l'indirizzo dell'asilo. Oggetto e corpo vengono da un modello
modificabile e salvabile da interfaccia, come per le rette
([56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md)).

## Scenario: vedere il riepilogo mensile per Rojac nel report
Dato che sono autenticato come admin e ho aperto "Report" in vista
"Mensile" per il mese corrente o un mese passato
Allora sotto l'elenco "Comunicazione pasti" vedo il riquadro "Mail
mensile a Rojac" con il numero di pasti bambini, il numero di pasti
insegnanti e il totale dei pasti del mese
E vedo il pulsante "Invia a Rojac" e il link "Modelli email Rojac"

## Scenario: i pasti insegnanti sono 2 per ogni giorno di scuola
Dato che sto guardando il riquadro "Mail mensile a Rojac" di un mese
Allora i pasti insegnanti sono 2 × i giorni di scuola del mese: i giorni
che non sono sabato o domenica e non cadono in un giorno di chiusura
([53 - calendario-scolastico.md](53%20-%20calendario-scolastico.md))
E nel mese corrente si contano solo i giorni fino a oggi compreso (il
mese non è ancora finito, come per il report mensile "a tutt'oggi" di
[52 - report-email-automatico.md](52%20-%20report-email-automatico.md))
E un giorno di scuola conta anche se quel giorno nessuna maestra ha
comunicato i pasti

## Scenario: il riquadro non c'è per gli altri ruoli e per le altre viste
Dato che sono autenticato come maestra o assistente, oppure come admin in
vista "Settimanale" o "Giornaliero", oppure su un mese futuro
Allora non vedo il riquadro "Mail mensile a Rojac"

## Scenario: anteprima prima dell'invio
Dato che sto guardando il riquadro "Mail mensile a Rojac"
Quando premo "Invia a Rojac"
Allora si apre un'anteprima con il destinatario (indirizzo di Rojac), la
copia (indirizzo dell'asilo), l'oggetto e il corpo con i segnaposto già
sostituiti
E vedo i pulsanti "Conferma invio" e "Annulla"

## Scenario: annullare l'anteprima non invia nulla
Dato che l'anteprima è aperta
Quando premo "Annulla"
Allora l'anteprima si chiude e nessuna mail parte

## Scenario: Esc chiude l'anteprima senza inviare nulla
Dato che l'anteprima è aperta
Quando premo il tasto Esc
Allora l'anteprima si chiude e nessuna mail parte

## Scenario: l'anteprima trattiene il focus
Dato che l'anteprima è aperta
Quando premo ripetutamente Tab (o Maiusc+Tab)
Allora il focus resta sempre dentro l'anteprima e non raggiunge il report
dietro di essa

## Scenario: chiudendo l'anteprima il focus torna a "Invia a Rojac"
Dato che ho aperto l'anteprima con "Invia a Rojac"
Quando la chiudo con "Annulla" oppure con Esc
Allora il focus torna sul pulsante "Invia a Rojac"

## Scenario: confermare l'invio manda la mail a Rojac con l'asilo in copia
Dato che l'anteprima è aperta, l'indirizzo di Rojac è configurato e il
servizio email è raggiungibile
Quando premo "Conferma invio"
Allora parte una sola mail a Rojac, con l'indirizzo dell'asilo in CC
E nel riquadro compare la conferma "Riepilogo inviato a Rojac"

## Scenario: una risposta di Rojac arriva all'asilo, non al mittente tecnico
Dato che la mail mensile è stata inviata a Rojac
Quando Rojac preme "Rispondi"
Allora la risposta va all'indirizzo dell'asilo
(`destinatarioNotifiche()`, `Reply-To`) e non all'indirizzo mittente
tecnico (`RESEND_MITTENTE`, che non è una casella letta da nessuno)
E Rojac resta in A (TO) e l'asilo in CC, invariati

## Scenario: indirizzo di Rojac non configurato
Dato che l'indirizzo email di Rojac non è configurato
Allora al posto dell'invio il riquadro mi avvisa che l'indirizzo di Rojac
non è configurato e non posso inviare nessuna mail

## Scenario: errore nell'invio
Dato che l'anteprima è aperta
Quando premo "Conferma invio" e il servizio email risponde con un errore
Allora vedo un messaggio d'errore chiaro (specs/05) e nessun invio è
considerato riuscito

## Scenario: un invio riuscito viene registrato
Dato che l'anteprima è aperta e la mail a Rojac parte davvero
Quando premo "Conferma invio"
Allora nel registro degli invii a Rojac viene scritta una riga con il
mese a cui si riferisce, la data e l'ora dell'invio e l'admin che ha
inviato
E nel riquadro compare "Ultimo invio" con quella data e quell'ora

## Scenario: un invio fallito non registra nulla
Dato che l'anteprima è aperta
Quando premo "Conferma invio" e il servizio email risponde con un errore
Allora nel registro degli invii a Rojac non viene scritta nessuna riga
E nel riquadro non compare nessun "Ultimo invio" nuovo

## Scenario: la mail parte ma il registro non si aggiorna
Dato che l'anteprima è aperta e la mail a Rojac parte davvero
Quando premo "Conferma invio" e la scrittura nel registro fallisce
Allora vedo la conferma "Riepilogo inviato a Rojac" (la mail è partita,
non va rimandata)
E vedo un avviso chiaro: l'invio non è stato registrato e il mese
potrebbe risultare non inviato
E la mail non viene rimandata in automatico

## Scenario: vedere l'ultimo invio nel riquadro
Dato che per il mese che sto guardando esiste almeno un invio registrato
Allora nel riquadro "Mail mensile a Rojac" vedo "Ultimo invio:
gg/mm/aaaa hh:mm" (fuso Europe/Rome), con la data e l'ora dell'invio più
recente di quel mese

## Scenario: nessun invio registrato per il mese
Dato che per il mese che sto guardando non esiste nessun invio registrato
Allora nel riquadro "Mail mensile a Rojac" non compare nessuna riga
"Ultimo invio"

## Scenario: il registro è solo dell'admin
Dato che sono autenticato come maestra, assistente o genitore, oppure
non sono autenticato
Quando provo a leggere o a scrivere nel registro degli invii a Rojac
Allora il database me lo impedisce (RLS): solo l'admin legge e inserisce,
e nessuno modifica o cancella le righe

## Scenario: la pagina dei modelli mostra tre modelli
Dato che sono autenticato come admin
Quando apro "Modelli email Rojac" (`/admin/rojac/template`)
Allora vedo tre modelli, ciascuno con oggetto, corpo, i propri segnaposto
documentati e il pulsante "Salva modello": "Mail mensile a Rojac",
"Mail giornaliera a Rojac" e "Notifica all'asilo"

## Scenario: la pagina si raggiunge da Impostazioni e dal report
Dato che sono autenticato come admin
Allora "Modelli email Rojac" è tra le sottosezioni di "Impostazioni"
E il riquadro "Mail mensile a Rojac" del report ha il link "Modelli email
Rojac" che porta alla stessa pagina

## Scenario: modificare il modello della mail mensile
Dato che sono su "Modelli email Rojac"
Quando modifico oggetto e/o corpo del modello mensile, usando i segnaposto
disponibili documentati in pagina, e premo "Salva modello" in quel modello
Allora il nuovo modello viene salvato e usato dalle prossime anteprime e
dai prossimi invii
E vedo la data/ora dell'ultimo salvataggio aggiornarsi sotto il pulsante
"Salva modello" di quel modello (specs/05)

## Scenario: modificare il modello della mail giornaliera a Rojac
Dato che sono su "Modelli email Rojac"
Quando modifico oggetto e corpo del modello giornaliero e premo "Salva
modello" in quel modello
Allora il modello giornaliero viene salvato e vedo "Ultimo salvataggio"
sotto il suo pulsante
E gli altri due modelli restano invariati

## Scenario: modificare il modello della notifica all'asilo
Dato che sono su "Modelli email Rojac"
Quando modifico oggetto e corpo della notifica all'asilo e premo "Salva
modello" in quel modello
Allora la notifica viene salvata e vedo "Ultimo salvataggio" sotto il suo
pulsante
E gli altri due modelli restano invariati

## Scenario: i modelli nuovi partono con un testo di default
Dato che la migration dei modelli è stata applicata
Allora il modello giornaliero e la notifica all'asilo hanno già un oggetto
e un corpo di default (vedi "Regole"), modificabili dall'admin

## Scenario: salvare un modello con oggetto o corpo vuoto
Dato che sono su "Modelli email Rojac"
Quando svuoto l'oggetto o il corpo di un modello e premo "Salva modello"
Allora vedo un messaggio d'errore chiaro (specs/05) e il modello non cambia

## Scenario: i modelli sono leggibili e scrivibili solo dall'admin (RLS)
Dato che sono autenticato come maestra, assistente o genitore, oppure non
sono autenticato
Quando provo a leggere o modificare le tabelle dei modelli giornaliero e
notifica
Allora il database me lo impedisce (RLS e GRANT): solo l'admin legge e
modifica; nessuno inserisce né cancella righe

## Scenario: la maestra legge solo il modello giornaliero tramite funzione
Dato che sono autenticato come maestra (o admin)
Quando chiamo la funzione `modello_email_rojac_giornaliero()`
Allora ricevo soltanto oggetto e corpo del modello giornaliero
E assistente, genitore, utenti senza profilo e anonimo sono respinti con
un errore (SQLSTATE 42501), mai con un risultato vuoto

## Scenario: accesso negato a chi non è admin
Dato che sono autenticato come maestra, assistente o genitore
Quando provo ad aprire `/admin/rojac/template`
Allora vengo reindirizzato alla dashboard

## Regole
- Il mese è quello della vista "Mensile" del report (`?periodo=YYYY-MM`).
  L'invio è possibile solo per il mese corrente e per i mesi passati.
- Pasti bambini = somma di `pasti_comunicati.numero_pasti` delle date del
  mese; pasti insegnanti = `PASTI_INSEGNANTI_AL_GIORNO` (2) × giorni di
  scuola; totale = pasti bambini + pasti insegnanti. Logica pura in
  `lib/emailRojac.ts` (con unit test).
- Segnaposto del modello, sostituiti al momento dell'anteprima e
  dell'invio: `{{mese}}`, `{{pasti_bambini}}`, `{{pasti_insegnanti}}`,
  `{{giorni_scuola}}`, `{{totale_pasti}}`. Un segnaposto sconosciuto resta
  invariato (stessa regola di specs/56).
- Il testo della mail è HTML: il modello viene escapato e gli a capo
  diventano interruzioni di riga.
- Indirizzo di Rojac: variabile d'ambiente `ROJAC_EMAIL_DESTINATARIO`
  (secret applicativo, mai committato; per ora non da interfaccia).
  Indirizzo in copia: l'indirizzo di notifica dell'asilo
  (`destinatarioNotifiche()`, `REPORT_EMAIL_DESTINATARIO`, default
  `info@asilosartorio.it`).
- Il modello è una tabella a riga singola `impostazioni_email_rojac`
  (migration 0060), leggibile e modificabile solo dall'admin (RLS).
- Lo stesso indirizzo dell'asilo è impostato anche come `Reply-To`
  (parametro `rispondiA` di `inviaEmail`, come per le comunicazioni ai
  genitori di specs/56; issue #263): senza, la risposta di Rojac
  tornerebbe al mittente tecnico.
- L'invio usa lo stesso servizio degli altri invii (`lib/email.ts`,
  Resend). Ogni invio richiede un'anteprima e una conferma esplicita.
- Registro degli invii: tabella `invii_rojac` (migration 0062), una riga
  per invio riuscito: `mese` ("YYYY-MM"), `inviato_il` (istante),
  `inviato_da` (admin). RLS e GRANT: solo l'admin con SELECT e INSERT;
  nessun UPDATE né DELETE, nessun accesso per `anon`. La `service_role`
  (usata solo dal cron degli allarmi) ha il solo SELECT, concesso dalla
  migration 0066. Il registro serve anche all'allarme "mail a Rojac non
  inviata" ([07 - allarmi.md](07%20-%20allarmi.md), issue #282).
- La riga si scrive solo dopo che `inviaEmail` è riuscito. Se la scrittura
  fallisce l'azione risponde comunque ok, con un avviso: la mail è partita
  e non si rimanda.
- "Ultimo invio" = l'`inviato_il` più recente del mese, mostrato come
  "gg/mm/aaaa hh:mm" (Europe/Rome). Logica pura in `lib/emailRojac.ts`
  (con unit test). Lo scenario "la mail parte ma il registro non si
  aggiorna" è coperto solo da unit test (l'e2e non può far fallire la
  scrittura sul database di test).
- La stessa migration 0062 aggiunge il valore `rojac_non_inviata` al
  vincolo su `allarmi_inviati.tipo`, usato dall'allarme di specs/07.

- **Modelli della mail giornaliera e della notifica all'asilo** (issue
  #456): due tabelle a riga singola, come `impostazioni_email_rojac`,
  `impostazioni_email_rojac_giornaliera` e
  `impostazioni_email_rojac_notifica` (migration 0079), con RLS e GRANT:
  SELECT e UPDATE solo all'admin, nessun INSERT né DELETE, nessun accesso
  per `anon`. La maestra, che deve comporre l'anteprima della mail
  giornaliera (specs/16, issue #457), non legge la tabella: chiama la
  funzione `security definer` `modello_email_rojac_giornaliero()` (ruolo
  verificato dentro: solo admin e maestra, gli altri ricevono 42501), che
  restituisce solo `oggetto` e `corpo`. La notifica all'asilo non ha
  funzione di lettura: la compone il server.
- Segnaposto del **modello giornaliero**: `{{data}}`, `{{pasti_bambini}}`,
  `{{pasti_insegnanti}}`, `{{totale_pasti}}`, `{{elenco_bambini}}`,
  `{{comunicato_da}}`. Segnaposto della **notifica all'asilo**: `{{data}}`,
  `{{numero_pasti}}`, `{{comunicato_da}}`, `{{esito_mail_rojac}}`.
  `{{esito_mail_rojac}}` è calcolato dopo l'invio a Rojac: "inviata" solo se
  la mail è partita davvero, altrimenti "non inviata" con il motivo tra
  parentesi (invio fallito, data passata, indirizzo di Rojac non
  configurato). Un segnaposto sconosciuto resta invariato.
- `{{elenco_bambini}}` è un unico blocco HTML (elenco puntato: nome del
  bambino e, se c'è, la nota del pasto); nomi e note sono escapati. Il resto
  del modello è escapato e gli a capo diventano `<br>`. Logica pura in
  `lib/emailPastiRojac.ts` (con unit test). L'invio e l'anteprima della mail
  giornaliera sono in specs/16 (issue #457): qui solo i modelli.
- Testi di default (seed della migration 0079, modificabili): giornaliero,
  oggetto `Pasti del {{data}} — Asilo Sartorio`, corpo con saluto, elenco
  dei bambini, pasti bambini e insegnanti, totale, "Comunicato da
  {{comunicato_da}}" e firma; notifica, oggetto `Pasti comunicati a Rojac —
  {{data}}`, corpo "{{comunicato_da}} ha comunicato a Rojac {{numero_pasti}}
  pasti per il {{data}}." più la riga "Mail a Rojac: {{esito_mail_rojac}}".
  Il modello mensile resta invariato.

## Fuori scope
- Invio automatico a fine mese e modifica dell'indirizzo di Rojac da
  interfaccia.
- Blocco del doppio invio dello stesso mese (il registro lo permette, il
  blocco no: ogni invio resta una scelta esplicita dell'admin).
