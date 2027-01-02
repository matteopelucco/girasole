# 65 — Anno scolastico

## Attori
Admin (prepara e attiva gli anni). Maestra e assistente (lavorano solo
sull'anno attivo). Genitore: fuori scope UI, come altrove.

## Obiettivo
Finora l'anno scolastico era solo un'etichetta sulle sezioni. Da qui in poi è
un vero confine: le maestre lavorano sulle classi dell'anno **attivo**, e lo
stesso vale per presenze, mensa e rette. L'admin prepara il nuovo anno in
anticipo senza disturbare quello in corso, poi lo attiva con un pulsante. I
dati degli anni conclusi restano giusti e consultabili dall'admin.

## Parole usate
- **Anno attivo**: l'anno su cui si lavora. Ce n'è sempre uno solo.
- **Anno in preparazione**: il prossimo anno, visibile solo all'admin. Al
  massimo uno.
- **Anno concluso**: un anno che è stato attivo. Solo consultazione, solo admin.
- **Passaggio d'anno**: l'azione con cui l'admin attiva l'anno in preparazione
  e conclude quello attivo.
- **Iscrizione all'anno**: il legame bambino + anno + classe. Il bambino resta
  uno solo, con una storia di classi. Non va confusa con la **quota di
  iscrizione** (ISC-*, [60 - pagamenti-bambino.md](60%20-%20pagamenti-bambino.md)),
  che è un pagamento: essere iscritti non dipende dall'averla pagata.
- **In arrivo**: un bambino iscritto solo all'anno in preparazione. Fino al
  passaggio non conta in presenze, mensa e rette.

## Anni e classi

## Scenario: dopo l'aggiornamento tutto è nell'anno 2026/2027 e nulla cambia
**ID ANN-01**
Dato che nell'app ci sono sezioni, bambini, presenze e rette già inseriti
Quando viene applicato l'aggiornamento del database
Allora esiste l'anno "2026/2027", ed è quello attivo
E tutte le sezioni esistenti appartengono a quell'anno
E ogni bambino con una sezione risulta iscritto a quell'anno in quella sezione
E maestre, presenze, mensa, rette e report mostrano gli stessi dati di prima

## Scenario: l'admin crea l'anno in preparazione
**ID ANN-02**
Dato che sono autenticato come admin e non c'è un anno in preparazione
Quando in "Sezioni e bambini" (`/admin`) creo il nuovo anno
Allora trovo già proposti l'anno che segue quello attivo (es. "2027/2028"), la
data di inizio (1 settembre) e la data di fine (30 giugno)
E posso cambiare le due date prima di confermare
E l'anno creato compare come "In preparazione", senza classi e senza bambini

## Scenario: non si creano anni doppi o con date sbagliate
**ID ANN-03**
Dato che sono autenticato come admin
Quando provo a creare un anno già esistente, un secondo anno in preparazione,
un anno che non segue quello attivo, oppure con la fine prima dell'inizio
Allora vedo un messaggio che spiega il problema e non viene creato nulla

## Scenario: scegliere l'anno su cui lavorare in "Sezioni e bambini"
**ID ANN-04**
Dato che esistono l'anno attivo e quello in preparazione
Quando l'admin apre "Sezioni e bambini"
Allora vede l'anno attivo, con il suo nome e lo stato ben visibili
E può passare all'anno in preparazione o a uno concluso
E vede solo le classi e i bambini dell'anno scelto
E un anno concluso è in sola lettura: nessun pulsante per modificarlo

## Scenario: ogni sezione appartiene a un anno
**ID ANN-05**
Dato che l'admin sta guardando l'anno attivo o quello in preparazione
Quando crea una sezione
Allora la sezione appartiene all'anno che sta guardando, senza doverlo scegliere
E lo stesso nome può esistere in anni diversi ("Girasoli" del 2026/2027 e
"Girasoli" del 2027/2028 sono due classi distinte)
E l'anno di una sezione non si può cambiare dopo la creazione
E in `/admin/maestre` maestre e assistenti si assegnano solo alle classi
dell'anno attivo, anche forzando la richiesta (fino ad ANN-07, che aggiunge
quelle dell'anno in preparazione)

## Preparare il nuovo anno

## Scenario: copiare le classi dall'anno attivo
**ID ANN-06**
Dato che l'anno in preparazione non ha ancora classi
Quando l'admin sceglie "Copia le classi dall'anno attivo"
Allora vengono create le stesse classi attive, con lo stesso nome e lo stesso
tipo (Materna o Primavera), senza bambini e senza maestre
E l'admin può poi aggiungerne altre
E se l'anno in preparazione ha già almeno una classe il pulsante non c'è

## Scenario: assegnare maestre e assistenti alle classi del nuovo anno
**ID ANN-07**
Dato che l'anno in preparazione ha delle classi
Quando l'admin assegna una maestra a una di queste in `/admin/maestre`
Allora l'elenco delle sezioni distingue quelle dell'anno attivo da quelle
dell'anno in preparazione
E la maestra continua a vedere solo le sue classi dell'anno attivo

## Scenario: le maestre non vedono nulla dell'anno in preparazione
**ID ANN-08**
Dato che l'anno in preparazione ha classi, maestre assegnate e bambini
Quando una maestra o un'assistente usa l'app
Allora non vede le nuove classi, i nuovi abbinamenti né i bambini in arrivo, in
nessuna pagina e in nessun elenco di scelta
E il database rifiuta quei dati anche a una richiesta fatta fuori dalle
schermate

## Scenario: vedere chi ha già una classe per il nuovo anno
**ID ANN-09**
Dato che l'admin sta guardando l'anno in preparazione
Quando guarda la parte dei bambini
Allora vede l'elenco "Da assegnare": i bambini attivi che non hanno ancora una
classe nel nuovo anno, raggruppati per classe attuale
E vede, per ogni nuova classe, i bambini già assegnati, con l'etichetta "In
arrivo" per chi oggi non frequenta
E una frase ricorda che chi resta senza classe sarà disattivato al passaggio

## Scenario: assegnare un bambino a una classe del nuovo anno
**ID ANN-10**
Dato che un bambino attivo è in "Da assegnare"
Quando l'admin gli sceglie una classe del nuovo anno
Allora il bambino compare in quella classe nell'anno in preparazione
E la sua classe di oggi, le presenze, i pasti e i costi non cambiano
E l'admin può cambiargli classe o toglierlo: in quel caso torna in "Da
assegnare"

## Scenario: assegnare insieme tutti i bambini di una classe
**ID ANN-11**
Dato che in "Da assegnare" ci sono più bambini della stessa classe attuale
Quando l'admin sceglie per quel gruppo una classe del nuovo anno
Allora tutti i bambini del gruppo ancora da assegnare passano in quella classe
E chi era già stato assegnato altrove non viene spostato

## Scenario: aggiungere un nuovo iscritto per il nuovo anno
**ID ANN-12**
Dato che l'admin sta guardando l'anno in preparazione
Quando aggiunge un bambino, scegliendo obbligatoriamente una classe del nuovo
anno
Allora il bambino è "In arrivo", e i suoi costi nascono subito con le regole di
AMM-03 e AMM-04 ([50 - amministrazione_base.md](50%20-%20amministrazione_base.md)),
in base al tipo della nuova classe
E l'admin può aprire la sua scheda e completarla (email, costi, allergie)

## Scenario: un bambino in arrivo non conta nell'anno in corso
**ID ANN-13**
Dato che esiste un bambino in arrivo
Quando si usano presenze, pasti, comunicazione a Rojac, rette, report, avvisi e
allarmi
Allora quel bambino non compare e non viene contato
E in particolare la sua presenza mancante non blocca la comunicazione a Rojac
E in "Sezioni e bambini" non compare tra i disattivati dell'anno attivo

## Scenario: un nuovo iscritto rinuncia prima dell'inizio
**ID ANN-14**
Dato che esiste un bambino in arrivo
Quando l'admin lo toglie dal nuovo anno
Allora non è più iscritto e resta tra i bambini disattivati
E i suoi dati, compresa l'eventuale quota di iscrizione registrata, restano
consultabili

## Scenario: registrare in anticipo la quota di iscrizione del nuovo anno
**ID ANN-15**
Dato che siamo a marzo 2027, e il 2027/2028 è in preparazione
E un bambino, già frequentante o in arrivo, è iscritto al 2027/2028
Quando l'admin apre "Pagamenti bambino" e va all'anno 2027/2028
Allora vede la riga "Quota di iscrizione 2027/2028" e può registrarla come le
altre (specs/59)
E i mesi da settembre 2027 in poi sono "Non ancora comunicata"
E la quota del 2026/2027 non cambia
E per un bambino non iscritto al 2027/2028 la riga della quota non compare

## Passaggio d'anno

## Scenario: il riepilogo prima del passaggio
**ID ANN-16**
Dato che esiste un anno in preparazione
Quando l'admin apre il riepilogo del passaggio d'anno
Allora vede da quale anno a quale anno si passa
E vede quanti e quali bambini: restano (con classe attuale e nuova), arrivano,
escono perché senza una classe nel nuovo anno
E vede le nuove classi, ciascuna con il numero di bambini e le maestre
E il riepilogo si può aprire in qualsiasi momento: guardarlo non cambia nulla

## Scenario: il riepilogo segnala cosa controllare
**ID ANN-17**
Dato che nel nuovo anno c'è almeno una di queste situazioni: una classe senza
maestra, una classe senza tipo, una classe senza bambini
Quando l'admin apre il riepilogo
Allora vede un avviso per ciascuna, con il nome della classe
E gli avvisi non impediscono il passaggio

## Scenario: il riepilogo segnala i prezzi da rivedere
**ID ANN-18**
Dato che un bambino che resta o arriva ha almeno un prezzo diverso da quello di
"Prezzi" ([62 - parametri-di-funzionamento.md](62%20-%20parametri-di-funzionamento.md))
per il tipo della nuova classe, oppure non ha ancora i costi salvati
Quando l'admin apre il riepilogo
Allora vede il bambino nell'elenco "Prezzi da rivedere", con il prezzo attuale,
quello predefinito e il link alla sua scheda
E nessun prezzo viene cambiato in automatico, né qui né al passaggio
E una frase ricorda che una modifica ai prezzi vale da subito, quindi conviene
farla dopo aver inviato l'ultima retta dell'anno

## Scenario: il riepilogo segnala i conguagli di giugno non saldati
**ID ANN-19**
Dato che la chiusura di fine giugno (vedi "Fuori scope") ha conguagli ancora da
saldare
Quando l'admin apre il riepilogo
Allora vede un avviso con i bambini interessati, prima quelli che escono
E l'avviso non impedisce il passaggio

## Scenario: quando il passaggio non è possibile
**ID ANN-20**
Dato che è vera almeno una di queste condizioni: non è ancora passata la data di
fine dell'anno attivo; l'anno in preparazione non ha classi; nessun bambino è
iscritto al nuovo anno; oggi è già stata segnata almeno una presenza o un pasto
Quando l'admin apre il riepilogo
Allora il pulsante per attivare non è disponibile, e vede il motivo
E se la causa sono le presenze di oggi, legge che può farlo da domani

## Scenario: l'admin attiva il nuovo anno
**ID ANN-21**
Dato che il passaggio è possibile e l'admin ha davanti il riepilogo
Quando preme "Attiva l'anno 2027/2028" e conferma in una finestra che dice
quanti bambini escono e che l'azione non si può annullare
Allora il 2027/2028 diventa l'anno attivo e il 2026/2027 diventa concluso
E chi resta passa nella nuova classe, chi era in arrivo diventa attivo, chi è
senza una nuova classe viene disattivato
E costi, pagamenti, presenze e pasti già registrati non cambiano
E tutto avviene insieme: se qualcosa fallisce non cambia nulla e l'admin vede
un messaggio d'errore
E chiudendo la finestra senza confermare non cambia nulla

## Scenario: dati cambiati mentre si guarda il riepilogo
**ID ANN-22**
Dato che l'admin ha aperto il riepilogo
E nel frattempo un bambino ha cambiato classe, è stato aggiunto o tolto
Quando l'admin conferma il passaggio
Allora il passaggio non avviene e il riepilogo si aggiorna, chiedendo di
ricontrollarlo
E lo stesso vale per una seconda conferma (doppio clic, due finestre aperte): il
passaggio avviene una volta sola

## Scenario: solo l'admin prepara e attiva gli anni
**ID ANN-23**
Dato che sono autenticata come maestra, assistente o genitore
Quando provo ad aprire il riepilogo, oppure a creare, modificare o attivare un
anno con una richiesta fatta fuori dalle schermate
Allora non posso aprirlo e il database rifiuta la modifica

## Dopo il passaggio

## Scenario: le maestre lavorano sulle nuove classi
**ID ANN-24**
Dato che il 2027/2028 è stato attivato
Quando una maestra apre l'app
Allora vede le classi che le sono state assegnate nel 2027/2028, con i loro
bambini
E non vede più le classi del 2026/2027
E se non ha classi nel nuovo anno vede il messaggio che la invita a chiedere
all'admin (specs/12)

## Scenario: presenze, mensa e rette seguono l'anno attivo
**ID ANN-25**
Dato che il 2027/2028 è stato attivato
Quando si segnano le presenze, si comunicano i pasti a Rojac o si preparano le
rette
Allora contano solo i bambini attivi del 2027/2028, raggruppati nelle nuove
classi
E i bambini usciti non compaiono e non bloccano la comunicazione a Rojac

## Scenario: le maestre non vedono i dati degli anni conclusi
**ID ANN-26**
Dato che un bambino ha presenze e pasti del 2026/2027 e oggi è in una classe
della maestra nel 2027/2028
Quando la maestra apre "Presenze e pasti" o "Report"
Allora non può andare a una data precedente al passaggio d'anno
E il database non le restituisce presenze e pasti di prima del passaggio, nemmeno
con una richiesta fatta fuori dalle schermate
E non vede più gli avvisi pubblicati prima del passaggio per una sezione o per
un bambino, mentre quelli per tutti restano

## Scenario: l'admin consulta un anno concluso
**ID ANN-27**
Dato che il 2026/2027 è concluso
Quando l'admin apre un report o "Presenze e pasti" per una data del 2026/2027
Allora vede i bambini nelle classi che avevano in quei giorni, compresi quelli
usciti
E accanto al nome della classe legge l'anno, se non è quello attivo (es.
"Girasoli 2026/2027")
E può ancora correggere presenze e pasti di quei giorni (specs/13, specs/14)

## Storia delle classi

## Scenario: cambiare classe durante l'anno
**ID ANN-28**
Dato che un bambino è nella classe A dell'anno attivo
Quando l'admin lo sposta oggi nella classe B dello stesso anno
Allora da oggi il bambino è nella classe B, e fino a ieri risulta nella classe A
E un report che comprende il giorno dello spostamento lo mostra in entrambe le
classi, in ciascuna con i soli giorni in cui c'era
E la somma dei due gruppi è uguale al totale del bambino nel periodo

## Scenario: un bambino disattivato resta nei report dei giorni in cui c'era
**ID ANN-29**
Dato che un bambino ha presenze a ottobre ed è stato disattivato a novembre
Quando l'admin apre il report di ottobre
Allora il bambino compare nella sua classe con le sue presenze
E nel report di dicembre non compare

## Scenario: vedere le classi di un bambino negli anni
**ID ANN-30**
Dato che sono autenticato come admin
Quando apro la scheda di un bambino
Allora vedo, in sola lettura, le sue classi dalla più recente, ciascuna con anno
e periodo (es. "Girasoli, 2026/2027, dal 01/09/2026 al 31/08/2027")
E se è iscritto all'anno in preparazione vedo anche la classe prevista

## Allarme

## Scenario: allarme se ci si dimentica di attivare il nuovo anno
**ID ANN-31**
Dato che sono autenticato come admin
E mancano 7 giorni o meno all'inizio del nuovo anno, oppure l'inizio è già
passato, e il nuovo anno non è stato attivato
Quando apro la dashboard o la pagina "Allarmi"
Allora vedo l'allarme "Nuovo anno scolastico da attivare", con la data di inizio
e il link al riepilogo del passaggio
E se non esiste nemmeno un anno in preparazione, l'allarme compare lo stesso
(come inizio vale la data di inizio dell'anno attivo, un anno dopo) e il link
porta a "Sezioni e bambini"
E conta 1 nella campanella, e fa partire l'email giornaliera dei controlli
(specs/07)
E sparisce appena il nuovo anno è attivo
E maestre e assistenti non lo vedono

## Scenario: avviso in "Rette" se il nuovo anno non è stato attivato
**ID ANN-32**
Dato che la data di inizio del nuovo anno è passata e l'anno non è stato attivato
Quando l'admin apre "Rette" per il mese corrente
Allora sopra la tabella legge che i bambini mostrati sono ancora quelli dell'anno
precedente, con il link al riepilogo del passaggio
E l'invio non è bloccato

## Regole
- **Un solo anno attivo, al massimo uno in preparazione**: lo garantisce il
  database, non solo la schermata. L'anno successivo inizia dopo la fine di
  quello attivo.
- **Il confine tra due anni è il giorno del passaggio**, non il 1° settembre:
  così ogni giorno appartiene a un solo anno, anche in luglio e agosto. Il giorno
  del passaggio è già del nuovo anno (per questo ANN-20 chiede che quel giorno
  non ci siano ancora presenze o pasti). Le date di inizio e fine servono a
  proporre l'attivazione (ANN-20) e all'allarme (ANN-31). Per il 2026/2027, il
  primo, il confine iniziale comprende tutti i dati già registrati.
- **Luglio e agosto** restano dell'anno vecchio finché l'admin non attiva il
  nuovo.
- **L'anno di una retta dipende dal mese, non dall'anno attivo** (ISC-36,
  specs/56): settembre 2027 è sempre 2027/2028. L'anno attivo decide quali
  bambini compaiono, mai l'anno di una quota o di una mail.
- **"Attivo" e "classe corrente" continuano a indicare la situazione di oggi**:
  `bambini.attiva` e `bambini.sezione_id` si riferiscono sempre all'anno attivo.
  Un bambino in arrivo ha `attiva = false` e nessuna classe corrente fino al
  passaggio, così tutti i controlli che già contano i bambini attivi restano
  validi. È questa scelta a garantire ANN-13.
- **Un bambino disattivato ma iscritto al nuovo anno** (es. esce a maggio e
  rientra a settembre) viene riattivato dal passaggio. Nel riepilogo è tra chi
  arriva.
- **Storia delle classi**: si usa la tabella già predisposta
  `bambini_sezioni_storico` (`dal`/`al`; per l'anno in preparazione `dal` resta
  vuoto fino al passaggio). Si aggiorna da sola, nel database, a ogni modo di
  cambiare classe, disattivare o riattivare un bambino. Periodi mai sovrapposti
  per lo stesso bambino; al massimo una classe per bambino nell'anno in
  preparazione. Un cambio vale da oggi: la classe vecchia finisce ieri. Una
  disattivazione vale da domani: oggi è l'ultimo giorno. Due cambi nello stesso
  giorno contano come uno solo, l'ultimo.
- **Aggiornamento iniziale (ANN-01)**: per i mesi già passati l'app non sa se un
  bambino ha cambiato classe, quindi vale la classe attuale per tutto il
  2026/2027. Per chi è già disattivato il periodo finisce con la sua ultima
  presenza. Se nel database di produzione ci fossero sezioni legate a un anno
  diverso dal 2026/2027, la migration si ferma con un errore chiaro invece di
  indovinare.
- **Sezioni**: `anno_scolastico_id` diventa obbligatorio, e un anno con sezioni
  non si può eliminare. Il flag `sezioni.attiva` resta e vale dentro l'anno: non
  indica l'anno in corso.
- **Accessi (RLS)**: maestra e assistente leggono e scrivono solo ciò che
  riguarda le proprie classi dell'anno attivo; presenze e pasti solo dal giorno
  del passaggio in poi. Vale anche per `sezioni`, `maestre_sezioni`, storico,
  avvisi e dati dei genitori nell'anagrafica. Le regole esistenti (solo oggi in
  scrittura, niente pasti per l'assistente) restano. L'admin vede tutto. Per il
  genitore non cambia nulla. Le regole sono da provare con test pgTAP, compreso
  il caso di una maestra assegnata sia nell'anno attivo sia in quello in
  preparazione.
- **Passaggio d'anno**: un'unica funzione del database, riservata all'admin, che
  ricontrolla tutte le condizioni di ANN-20 e ANN-22 nel momento in cui scrive, e
  registra chi l'ha fatto e quando. Usa la sessione dell'admin, mai la
  service_role key.
- **Report a cavallo di due anni** (es. la settimana del passaggio): ogni giorno
  sta nella classe che il bambino aveva quel giorno. Vale anche per i PDF via
  email (specs/52).
- **Prezzi**: restano un unico elenco, non uno per anno. Cambiare la quota di
  iscrizione in primavera cambia quindi anche l'importo mostrato per le quote del
  2026/2027 non ancora registrate; quelle registrate restano com'erano (ISC-15).
- **Non cambiano con l'anno**: ore di lavoro, monte ore, profili orari, giorni di
  chiusura, calendario eventi. Seguono le date, non le classi.
- **Test**: il passaggio cambia l'anno per tutto l'asilo, quindi nei test e2e va
  provato senza interferire con gli altri (dati ripristinati alla fine). I casi
  limite del passaggio si provano in pgTAP, dentro una transazione annullata.

## Ordine di realizzazione
Da trasformare in issue quando la spec è approvata. Ogni passo si può pubblicare
da solo.
1. Anni e classi: ANN-01..05.
2. Storia delle classi e report: ANN-28..30.
3. Limite all'anno attivo, schermate e database: ANN-08, ANN-24..27.
4. Preparazione: ANN-06, ANN-07, ANN-09..15.
5. Passaggio e allarme: ANN-16..18, ANN-20..23, ANN-31, ANN-32.
6. ANN-19, insieme alla chiusura di fine giugno.

I passi 1-4 servono prima delle iscrizioni di primavera 2027, il 5 entro fine
giugno 2027.

## Fuori scope
- **Chiusura di fine giugno**: il conguaglio dei pasti pagati a giugno e non
  consumati, che l'admin salda con le famiglie prima dell'estate. Deciso, ma avrà
  una spec sua; qui c'è solo l'avviso nel riepilogo (ANN-19).
- Annullare un passaggio già fatto. Le correzioni si fanno a mano: cambiare
  classe, riattivare o disattivare un bambino.
- Registrare un cambio di classe con una data passata.
- Prezzi diversi per anno e storia dei prezzi.
- Domande di iscrizione inviate dalle famiglie (portale genitori, issue
  [#83](https://github.com/matteopelucco/girasole/issues/83)).
