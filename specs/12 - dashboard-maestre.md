# 12 — Dashboard maestra/admin

## Attori
Maestra, assistente, admin. (Genitore: fuori scope in questa fase.)

## Obiettivo
Un punto d'ingresso unico da cui maestra e admin raggiungono l'attività
quotidiana — "Presenze e pasti", una sola schermata riferita alla data
odierna (vedi [10 - presenze-e-pasti.md](10%20-%20presenze-e-pasti.md))
— e da cui pubblicano avvisi.

## Scenario: aprire la dashboard mostra le attività del giorno
Dato che sono autenticata come maestra (con almeno una sezione assegnata)
o come admin
Quando apro la dashboard
Allora vedo un solo pulsante/scheda "Presenze e pasti", con un'icona
(📋) oltre al testo, riferito alla data odierna
E NON vedo più due schede separate "Presenze" e "Pasti"
E vedo anche il pulsante/scheda "Report" con la sua icona (📊)
E se il mio profilo è abilitato al report ore, vedo anche il
pulsante/scheda "Ore di lavoro" con la sua icona (🕒) — vedi
[17 - ore-di-lavoro.md](17%20-%20ore-di-lavoro.md)
E NON vedo un selettore di data: la dashboard mostra sempre la data
odierna, la scelta di un'altra data avviene dentro "Presenze e pasti"
(vedi [10 - presenze-e-pasti.md](10%20-%20presenze-e-pasti.md))

## Scenario: da "Presenze e pasti" si arriva direttamente ai bambini, raggruppati per classe
Dato che sono sulla dashboard
Quando tappo su "Presenze e pasti"
Allora vedo, in un'unica schermata, un selettore di data (per
consultare/segnare un'altra data) e l'elenco dei bambini di tutte le mie
classi assegnate (tutte le classi attive se sono admin) per la data
odierna, raggruppati visivamente per sezione — un'intestazione "Sezione {nome}"
(solo titolo e riassunto testuale, non una card) sopra i suoi bambini, ordinati per
cognome — per consultare/segnare presenza e pasto di ciascuno senza dover
prima scegliere una classe (dettagli in
[10 - presenze-e-pasti.md](10%20-%20presenze-e-pasti.md),
[13 - segna-presenza.md](13%20-%20segna-presenza.md) e
[14 - segna-pasto.md](14%20-%20segna-pasto.md))
E i bambini senza sezione assegnata (possibile solo per l'admin) sono in
un gruppo a parte, intitolato "Senza sezione"

## Scenario: riepilogo aggregato di tutte le classi in cima alla pagina
Dato che sono su "Presenze e pasti", per una data
Quando guardo la pagina
Allora vedo in cima, sotto il selettore data, una card con titolo
"Riepilogo giornaliero" — diversa dalle intestazioni "Sezione {nome}" che
compaiono sopra ciascun gruppo di bambini, essendo la somma di tutte —
con gli stessi specchietti mostrati per ciascuna sezione, ma con la
somma di **tutte** le classi visibili (tutte le mie sezioni assegnate se
sono maestra o assistente, tutte le classi attive se sono admin):
"Presenti: X/Y" (X = somma dei bambini presenti di tutte le classi, Y =
totale bambini di tutte le classi), "Pre-asilo: P" e "Post-asilo: Q"
(somma su tutte le classi) e, solo per maestra e admin, "Pasti: X/Y" (X =
somma dei pasti "sì" segnati in tutte le classi, Y = totale bambini di
tutte le classi, **senza escludere** chi risulta assente o malato)
E se sono assistente non vedo lo specchietto "Pasti: X/Y"
E se non c'è ancora nessun bambino in nessuna classe visibile, non vedo
alcuno specchietto (solo il messaggio che non ci sono classi/bambini)

## Scenario: l'assistente apre la dashboard
Dato che sono autenticata come assistente (con almeno una sezione
assegnata)
Quando apro la dashboard
Allora vedo il pulsante/scheda "Presenze e pasti" (senza selettore di
data, come per la maestra)
E aprendolo vedo solo la parte presenze: nessuna sezione pasto, nessun
riepilogo pasti, nessun box Rojac (vedi
[10 - presenze-e-pasti.md](10%20-%20presenze-e-pasti.md)) — il registro
pasti non è accessibile al ruolo assistente (vedi
[14 - segna-pasto.md](14%20-%20segna-pasto.md))
E vedo comunque la sezione avvisi, con la possibilità di crearne uno
per le sezioni a cui sono assegnata o per i loro bambini

## Scenario: la maestra non ha sezioni assegnate
Dato che sono autenticata come maestra o assistente ma non ho ancora
nessuna sezione
Quando apro la dashboard
Allora vedo un messaggio che mi invita a chiedere all'admin di assegnarmi
una sezione, e non vedo il pulsante "Presenze e pasti"

## Scenario: l'admin apre la dashboard
Dato che sono autenticato come admin
Quando apro la dashboard
Allora vedo "Presenze e pasti" come una maestra
E vedo comunque la sezione avvisi, con la possibilità di crearne uno
per qualsiasi sezione o bambino
E per le pagine di amministrazione (`/admin`, `/admin/maestre`, ecc.) uso
il menu laterale, che le elenca già: la dashboard non le ripete

## Scenario: la dashboard mostra il riquadro "Prossimi eventi"
Dato che sono autenticata come maestra, assistente o admin
Quando apro la dashboard
Allora vedo, tra le card delle attività e gli avvisi, il riquadro "Prossimi eventi"
con i 3 prossimi eventi del Google Calendar dell'asilo (oppure un messaggio
gentile se non ce ne sono) e il link "Vedi tutto" verso
[la pagina Calendario](64%20-%20calendario-eventi.md)
E il riquadro compare anche se non ho sezioni assegnate
E gli scenari del riquadro (eventi, in corso, testo semplice, stato vuoto) sono in
[64 - calendario-eventi.md](64%20-%20calendario-eventi.md)

## Scenario: un genitore apre la dashboard
Dato che il mio profilo ha ruolo `genitore` (o nessun ruolo riconosciuto)
Quando apro la dashboard
Allora vedo un messaggio che il portale genitori è in arrivo in una fase
successiva, e nessun dato di altri bambini

## Regole
- L'accesso a `/dashboard` richiede autenticazione (vedi
  [11 - login.md](11%20-%20login.md)).
- Il riquadro "Prossimi eventi" legge solo `calendario_eventi` (issue #321,
  [64](64%20-%20calendario-eventi.md)): è separato dai giorni di chiusura
  ([53](53%20-%20calendario-scolastico.md)) e un suo guasto non rompe la dashboard.
- Le classi e i bambini mostrati sono sempre quelli dell'anno scolastico
  attivo ([65 - anno-scolastico.md](65%20-%20anno-scolastico.md)): chi ha classi solo in
  un anno concluso o in preparazione è come se non ne avesse.
- Il contenuto mostrato dipende dal ruolo del profilo (`admin`, `maestra`,
  `assistente`, altro), non dal solo fatto di essere autenticati.
- Il selettore di data, dentro "Presenze e pasti" (non in dashboard),
  permette di consultare presenze/pasti di qualunque data passata o
  futura (per maestra e assistente, non prima del passaggio all'anno
  scolastico attivo: ANN-26); se e quando quei dati sono modificabili dipende dal ruolo e
  dalla data (vedi le Regole in
  [13 - segna-presenza.md](13%20-%20segna-presenza.md) e
  [14 - segna-pasto.md](14%20-%20segna-pasto.md)).
- Priorità a interfaccia rapida, pochi tap, testo leggibile: le maestre
  useranno l'app prevalentemente da smartphone, opzionalmente da tablet e
  desktop in sezione — vedi [01 - ux.md](01%20-%20ux.md).
- Le card/pulsanti "Presenze e pasti"/Report/Ore di lavoro condividono
  un'unica griglia bilanciata a due colonne: quali card compaiono dipende
  da ruolo, sezioni assegnate e abilitazione (vedi
  [17 - ore-di-lavoro.md](17%20-%20ore-di-lavoro.md)), ma quando il
  numero di card visibili è dispari l'ultima occupa l'intera larghezza,
  per non lasciare un buco vuoto in griglia.
- Il denominatore "Y" del riepilogo aggregato "Pasti: X/Y" conta **tutti**
  i bambini attivi di tutte le classi visibili, indipendentemente dal
  loro stato di presenza/assenza/malattia — a differenza del riepilogo
  "Pasti: X/Y" nella card di una singola sezione (vedi
  [14 - segna-pasto.md](14%20-%20segna-pasto.md)), che invece esclude dal
  denominatore chi risulta assente o malato. Scelta esplicita, non un
  refuso: questo specchietto è pensato come vista d'insieme rapida su
  tutte le classi, non come conteggio operativo di "quanti pasti restano
  da segnare".
