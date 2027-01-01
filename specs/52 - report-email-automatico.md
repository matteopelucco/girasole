# 52 — Invio automatico notturno dei report

## Attori
Nessun utente umano: un job pianificato (Vercel Cron). Destinatario:
una casella email dello staff (di default `info@asilosartorio.it`), non
un utente dell'app.

## Obiettivo
Ogni notte, subito dopo la mezzanotte (fuso Europe/Rome), inviare via
email allo staff dell'asilo i report di presenze/pasti — giornaliero,
settimanale e mensile — relativi al giorno appena concluso, come
allegati PDF pronti per la stampa, così che l'asilo abbia sempre una
copia cartacea/archiviabile senza dover aprire l'app. La stessa mail
riporta anche, nel corpo, un riepilogo delle ore di lavoro del personale
della settimana in corso, e allega periodicamente un PDF con il
dettaglio mensile delle ore di ciascuna persona abilitata (vedi
[19 - monte-ore.md](19%20-%20monte-ore.md) e
[18 - report-ore-lavoro.md](18%20-%20report-ore-lavoro.md)).

Questo requisito estende e sostituisce lo scenario "riepilogo giornaliero
via email a mezzanotte" descritto in precedenza in
[13 - segna-presenza.md](13%20-%20segna-presenza.md): il contenuto del
report giornaliero resta lo stesso (presenze/assenze/malattie per
classe), ma ora è uno dei tre allegati, non più l'unico, e i dati sono
quelli del report tabellare di [51 - report.md](51%20-%20report.md)
(che include anche pre-asilo/post-asilo e pasti), non più una scheda a
parte.

## Scenario: invio notturno dei tre report
Dato che una giornata è appena terminata nel fuso Europe/Rome
Quando il job pianificato gira (Vercel Cron, una volta per notte)
Allora viene inviata una mail all'indirizzo configurato, con tre allegati
PDF: il report giornaliero del giorno appena concluso, il report
settimanale della settimana che contiene quel giorno (calcolato "a
tutt'oggi", fino a quel giorno incluso) e il report mensile del mese che
contiene quel giorno (calcolato "a tutt'oggi", fino a quel giorno
incluso)
E ogni PDF ha lo stesso contenuto informativo del corrispondente report
a schermo in [51 - report.md](51%20-%20report.md): bambini raggruppati
per classe attiva, con presenze, presenze pre-asilo, presenze post-asilo
e pasti "sì"
E ciascun PDF riporta in intestazione il periodo a cui si riferisce e la
data di generazione, in un formato adatto alla stampa (A4 verticale): ogni
pagina mostra, in alto a destra, la riga "Generato il gg/mm/aaaa
alle hh:mm" (fuso Europe/Rome, istante reale di generazione, non la data
del periodo, che resta com'è); vale per tutti i PDF (giornaliero,
settimanale, mensile e PDF mensile delle ore di lavoro), perché la riga è
disegnata a ogni nuova pagina da un solo primitivo condiviso
(`creaDocumentoPdf`/`creaGestorePagine` in `lib/pdfReport.ts`), anche
sulle pagine create dall'interruzione automatica e dalla pagina per persona
E il corpo stesso dell'email (non solo gli allegati PDF) mostra il
riepilogo del giorno appena concluso in forma tabellare — una tabella
per classe attiva, con le stesse colonne del report giornaliero (vedi lo
scenario "report giornaliero con stato di presenza e nota") — non più un
elenco puntato: così il contenuto è leggibile anche senza aprire un
allegato, sia su client email desktop che mobile

## Scenario: report giornaliero con stato di presenza e nota
Dato che il report giornaliero (allegato PDF e tabella nel corpo
dell'email) riguarda un solo giorno
Quando viene generato
Allora, per ogni bambino della classe, riporta le colonne: Bambino, Presenza
(Presente, Assente, Malattia oppure Non segnato), Pre-asilo (Sì o -),
Post-asilo (Sì o -), Pasto (Sì o -) e Nota
E la colonna Nota riporta la nota libera della presenza di quel giorno
(`presenze.note`, vedi [13 - segna-presenza.md](13%20-%20segna-presenza.md)),
vuota se non c'è: così assenze e malattie si leggono insieme al loro motivo
E il Pasto "Sì" corrisponde allo stato pasto "sì" (vedi
[14 - segna-pasto.md](14%20-%20segna-pasto.md))
E i report settimanale e mensile restano a conteggi (Presenze, Pre-asilo,
Post-asilo, Pasti), come in [51 - report.md](51%20-%20report.md)

## Scenario: corpo della mail con descrizione, data di invio e anomalie
Dato che il job pianificato sta per inviare la mail
Quando genero il corpo
Allora il corpo si apre con una sintesi testuale che riporta, in
quest'ordine: la descrizione della mail (che cos'è e a quale giorno si
riferisce), l'elenco degli allegati inclusi con una riga di spiegazione
ciascuno (report giornaliero; report settimanale se previsto; report
mensile "fino alla data odierna"; report mensile delle ore del personale, con
settimane confermate, monte ore e note), la data e l'ora di invio
(gg/mm/aaaa alle hh:mm, fuso Europe/Rome) e la sezione "Anomalie
riscontrate"
E la sezione anomalie elenca le anomalie trovate, oppure dice
esplicitamente "Nessuna anomalia riscontrata" (mai omessa)
E sotto la sintesi seguono, come prima, la tabella giornaliera e il
riepilogo delle ore di lavoro (se il giornaliero viene inviato quella notte)
E l'oggetto della mail resta quello di sempre, "Report del gg/mm/aaaa",
invariato
E ogni testo libero (nomi, note, anomalie) è escapato nell'HTML

## Scenario: anomalie nei dati
Dato che i dati del giorno appena concluso hanno qualcosa di anomalo
Quando il job genera la mail
Allora la sezione anomalie segnala, con il nome del bambino o della classe:
- nessuna classe attiva;
- una classe senza bambini attivi;
- le inconsistenze tra presenza, pre/post-asilo e pasto (vedi
  [06 - controllo-consistenza.md](06%20-%20controllo-consistenza.md));
- i bambini con presenza non segnata, oppure, se nessuno è stato segnato,
  una sola riga "nessuna presenza registrata per il giorno" (può essere
  una giornata di chiusura)

## Scenario: anomalia nella produzione di un report
Dato che la produzione di uno dei report (o del riepilogo ore nel corpo)
fallisce, per esempio per un errore di lettura dei dati
Quando il job gira
Allora la mail viene comunque inviata con gli altri allegati, e la sezione
anomalie dice quale report non è stato prodotto, senza dettagli tecnici
(che restano nei log del server)
E il report fallito non viene marcato come inviato, così la prossima
esecuzione lo ritenta (vedi "idempotenza per giorno")
E la risposta del job indica l'esito "errore" per quel report e il numero
di anomalie, insieme all'elenco dei nomi file allegati

## Scenario: idempotenza per giorno
Dato che il job è già stato eseguito con successo per il giorno X
Quando il job viene rieseguito per lo stesso giorno X (es. un retry
manuale, o un doppio trigger di Vercel Cron)
Allora non viene inviata una seconda mail per quel giorno
E ciascuno dei tre report (giornaliero/settimanale/mensile) è tracciato
come inviato in modo indipendente: se, per un motivo qualunque, un solo
report fosse fallito mentre gli altri due sono stati inviati, un nuovo
tentativo invia solo quello mancante

## Scenario: modalità "solo a fine periodo" per settimanale e mensile
Dato che la modalità di invio è configurata su "fine periodo" (vedi
Regole)
Quando il job gira per un giorno che NON è l'ultimo giorno della
settimana (domenica) né l'ultimo giorno del mese
Allora quella notte viene inviato solo il PDF giornaliero, non quello
settimanale né quello mensile
E quando il job gira per una domenica, viene inviato anche il PDF
settimanale della settimana appena conclusa
E quando il job gira per l'ultimo giorno di un mese, viene inviato anche
il PDF mensile del mese appena concluso

## Scenario: nessuna classe attiva o nessun dato
Dato che non esiste alcuna classe attiva, oppure nessun bambino ha dati
per il periodo
Quando il job gira
Allora i PDF vengono comunque generati e inviati, con un contenuto che
indica esplicitamente "nessuna classe attiva" o "nessun dato per questo
periodo" (nessun invio silenzioso saltato: l'assenza di dati è
un'informazione utile quanto la presenza)

## Scenario: riepilogo delle ore di lavoro del personale nel corpo dell'email
Dato che il job pianificato gira, e viene inviato il report giornaliero
Quando genero il corpo dell'email
Allora, oltre alla tabella di presenze/pasti, il corpo mostra una
sezione "Ore di lavoro" con una tabella — una riga per ciascuna persona
abilitata al report ore (vedi
[17 - ore-di-lavoro.md](17%20-%20ore-di-lavoro.md)) — con nome, ore
ordinarie e straordinarie registrate nella settimana che contiene il
giorno appena concluso (fino a quel giorno incluso, "a tutt'oggi"), il
totale, e il saldo di monte ore attuale con il segno e l'etichetta che
ne dice il significato, es. "+3h a credito" o "-3h da recuperare" (vedi
[19 - monte-ore.md](19%20-%20monte-ore.md))
E se nessuna persona è abilitata al report ore, la sezione mostra
esplicitamente che non c'è personale abilitato, invece di essere omessa

## Scenario: PDF mensile delle ore del personale in allegato
Dato che quella notte viene inviato anche il report mensile di
presenze/pasti (vedi "modalità solo a fine periodo" sopra: sempre in
modalità "sempre", solo l'ultima notte del mese in modalità
"fine_periodo")
Quando l'email viene inviata
Allora, oltre agli allegati già previsti, è allegato anche un PDF con le
ore di lavoro del personale del mese "a tutt'oggi" (calcolato allo
stesso modo del report mensile di presenze/pasti — vedi Regole)
E il PDF riporta anche la riga "Generato il gg/mm/aaaa alle hh:mm" su
ogni pagina (vedi scenario "invio notturno")
E il PDF contiene una pagina (o più, se serve) per ciascuna persona
abilitata al report ore, con, in quest'ordine:
1. il nome della persona e il mese solare a cui si riferisce, con il
   profilo orario di riferimento assegnato (nome e ore per giorno);
2. il **riepilogo del mese**: ore dovute, ore erogate e differenza
   (in più o in meno, con segno), calcolati come nella vista mensile
   (vedi [18](18%20-%20report-ore-lavoro.md)): contano solo i giorni
   lavorativi già trascorsi;
3. il **prospetto delle settimane del mese**: per ciascuna l'intervallo
   (dal ... al ...) e lo stato, "confermata" oppure "da confermare";
4. l'**elenco dei giorni del mese**, uno per riga: giorno in formato
   corto con il giorno della settimana (es. "lun 23/9/26"), stato, ore
   dovute, ore erogate, differenza oraria e l'eventuale commento
   inserito dal dipendente (motivo della differenza, codice malattia o
   nota di assenza). I giorni di Chiusura, Ferie, malattia e assenza
   riportano lo stato e nessuna ora dovuta né differenza. I giorni di una
   settimana non ancora confermata compaiono comunque, con lo stato
   segnato "da confermare";
5. in fondo alla tabella, il **totale riassuntivo del mese** (ore dovute,
   erogate, differenza);
6. il **prospetto monte ore**: il saldo attuale in ore, con la sua
   descrizione e la legenda del segno (negativo = ore che il dipendente
   deve ancora erogare, positivo = ore già erogate in più, vedi
   [19 - monte-ore.md](19%20-%20monte-ore.md)); è la somma di tutti i
   movimenti, comprese le conferme di mese, senza distinguere il mese di
   competenza
E questo è lo stesso PDF, prodotto dallo stesso codice, che l'admin
scarica da `/admin/ore-lavoro` (tutto il personale) e dalla vista
mensile del singolo dipendente (solo quella persona, vedi
[18](18%20-%20report-ore-lavoro.md)): il layout della pagina di una
persona è identico nei tre casi

## Scenario: testo lungo nelle celle delle tabelle PDF
Dato che una cella di una tabella di un PDF (presenze, pasti, ore di
lavoro) contiene un testo più largo della sua colonna (es. il dettaglio
"Pre-asilo al posto di Lucia (1.5) + 3h SARA: da definire", o un nome
molto lungo)
Quando il PDF viene generato
Allora il testo va a capo entro la larghezza della colonna, su più
righe, e non esce dal margine destro della pagina
E la riga della tabella cresce in altezza quanto serve, e le altre celle
della stessa riga restano allineate in alto
E l'interruzione di pagina tiene conto dell'altezza della riga: una
riga alta non viene mai tagliata a fondo pagina, passa per intero alla
pagina successiva
E una singola parola più larga della colonna viene spezzata invece di
uscire dal margine
E un carattere non codificabile dal font del PDF (es. un'emoji) viene
sostituito da "?" senza far fallire la generazione

## Regole
- Classi e bambini seguono le regole di [51 - report.md](51%20-%20report.md):
  ogni giorno nella classe di quel giorno, anche nella settimana o nel mese del
  passaggio d'anno. Le anomalie riguardano solo classi e bambini dell'anno
  scolastico del giorno riportato, mai quelli in preparazione
  ([65 - anno-scolastico.md](65%20-%20anno-scolastico.md)).
- Destinatario configurabile, non hardcoded: variabile d'ambiente
  `REPORT_EMAIL_DESTINATARIO`, con `info@asilosartorio.it` come valore
  di default se la variabile non è impostata. Accetta un solo indirizzo
  in questa fase (più destinatari è backlog, non richiesto ora).
- Modalità di invio dei report settimanale/mensile configurabile tramite
  variabile d'ambiente `REPORT_EMAIL_MODALITA_PERIODICI`, due valori
  ammessi:
  - `sempre` (**default**) — settimanale e mensile vengono ricalcolati
    e inviati ogni notte insieme al giornaliero, "a tutt'oggi".
  - `fine_periodo` — settimanale inviato solo la notte di domenica
    (settimana appena conclusa), mensile solo l'ultima notte del mese
    (mese appena concluso); il giornaliero è comunque inviato ogni
    notte in entrambe le modalità.
- Il giorno "riepilogato" da ogni esecuzione del job è sempre quello
  appena concluso nel fuso Europe/Rome (stessa logica già in uso, vedi
  `lib/date.ts`), indipendentemente dalla modalità.
- La settimana va da lunedì a domenica, stessa definizione di
  [51 - report.md](51%20-%20report.md).
- Idempotenza tracciata per tipo di report e periodo di riferimento (non
  più una sola tabella `data → inviato`, ma una entry per
  giornaliero/settimanale/mensile): un nuovo report notturno non deve
  sostituire una tabella esistente ma estenderla, per non perdere lo
  storico degli invii già tracciati da
  `supabase/migrations/0009_scrittura_solo_oggi_maestra.sql`
  (`report_giornalieri_inviati`).
- Il job è protetto dallo stesso meccanismo già in uso per il cron
  esistente (header `Authorization: Bearer $CRON_SECRET` inviato in
  automatico da Vercel Cron quando la variabile d'ambiente `CRON_SECRET`
  è configurata, confrontato a tempo costante). Su Vercel (produzione e
  anteprime) senza `CRON_SECRET` la route rifiuta **ogni** chiamata (401,
  messaggio generico); solo in locale e nella CI, senza la variabile,
  resta aperta (issue #300, `lib/autorizzazioneCron.ts`).
- Un errore nell'invio (es. servizio email non raggiungibile) non deve
  marcare il periodo come "inviato": un tentativo successivo deve poter
  ritentare lo stesso periodo (vedi scenario idempotenza).
- Il PDF mensile delle ore di lavoro non ha una propria idempotenza
  separata: è generato e allegato insieme al report mensile di
  presenze/pasti, quindi segue esattamente la stessa condizione di invio
  e lo stesso tracciamento (`report_periodici_inviati`, tipo
  `mensile`) — se il mensile risulta già inviato per quella data, non si
  rigenera nulla, PDF ore lavoro incluso.
- Ogni lancio del job (nome `report-presenze`) è registrato in
  `cron_esecuzioni` con inizio, fine ed esito, visibile all'admin in "Cron
  Job" ([63 - cron-job.md](63%20-%20cron-job.md)): "KO" anche quando un
  report non è stato prodotto. Il registro non tocca le tabelle
  dell'idempotenza (`report_giornalieri_inviati`, `report_periodici_inviati`).

## Note di implementazione
- Il job esiste già per il solo report giornaliero HTML (senza PDF):
  `app/api/cron/report-presenze/route.ts`, `lib/reportPresenze.ts`,
  `vercel.json` (`"0 23 * * *"`, UTC — cade sempre a/dopo mezzanotte
  Europe/Rome sia in ora solare sia legale). Questo requisito estende
  quella route, non ne crea una nuova: stesso orario di esecuzione,
  stesso invio via `lib/email.ts` (Resend), stessa protezione
  `CRON_SECRET`.
- **Generazione PDF: nessuna libreria di generazione PDF è presente nel
  progetto oggi.** `CLAUDE.md` richiede di non introdurre nuove
  dipendenze senza chiederlo prima: la scelta della libreria (es. una
  libreria PDF leggera lato server, oppure il rendering HTML→PDF di una
  pagina già esistente) resta un passaggio da concordare esplicitamente
  in fase di implementazione, non è stata decisa qui.
- Il contenuto dei tre PDF, e quello della tabella nel corpo
  dell'email, riusano la stessa logica di aggregazione già scritta per
  la UI di [51 - report.md](51%20-%20report.md) (`lib/report.ts`), per
  evitare di duplicare il calcolo di presenze/pasti/pre-asilo/
  post-asilo in più posti (vedi `CLAUDE.md`, sezione Analisi statica —
  `jscpd`).
- Il riepilogo ore nel corpo email e il PDF mensile ore lavoro riusano
  allo stesso modo la logica già scritta per
  [18 - report-ore-lavoro.md](18%20-%20report-ore-lavoro.md) e
  [19 - monte-ore.md](19%20-%20monte-ore.md) (`lib/oreLavoro.ts`,
  `lib/monteOre.ts`), tramite un nuovo modulo di aggregazione
  `lib/reportOreLavoro.ts` (pattern identico a `lib/reportPresenze.ts`)
  e un generatore PDF `lib/pdfOreLavoro.ts` che riusa i primitivi di
  disegno già presenti in `lib/pdfReport.ts` (gestione pagina/
  interruzione, disegno riga) invece di duplicarli.
- Lo stesso PDF mensile ore di lavoro è generato anche su richiesta
  dell'admin, scaricato direttamente e senza invio email, da
  `/admin/ore-lavoro` (vedi [18 - report-ore-lavoro.md](18%20-%20report-ore-lavoro.md),
  scenario "l'admin genera e scarica il PDF mensile del personale"):
  `lib/reportOreLavoro.ts:pdfOreLavoroMensile` è l'unica fonte sia per
  l'allegato del cron sia per il download.
