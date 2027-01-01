# 00 — Overview — Fase 1: uso quotidiano maestre

## Obiettivo
Permettere alle maestre di registrare in pochi tap presenze e pasti
giornalieri dei bambini della propria sezione, e pubblicare
avvisi/comunicazioni per le famiglie.

## Ruoli
- **admin**: accesso completo, gestisce sezioni/bambini/utenti.
- **maestra**: legge/scrive solo sui bambini delle sezioni a cui è assegnata
  (tabella `maestre_sezioni`).
- **assistente**: come la maestra ma di supporto, assegnata a una o più
  sezioni allo stesso modo (tabella `maestre_sezioni`); registra presenze
  ma non pasti — vedi
  [03 - utenti-e-ruoli.md](03%20-%20utenti-e-ruoli.md) per la matrice
  permessi completa.
- **genitore**: sola lettura sui dati del proprio figlio. Fuori dallo scope
  UI di questa fase, ma schema dati e RLS sono già pronti.

## Fuori scope per questa fase
- Rette e pagamenti genitori (Fase 2) — iniziata con i costi per
  bambino (vedi [55 - costi-bambino.md](55%20-%20costi-bambino.md)), la
  comunicazione mensile della retta via email (vedi
  [56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md))
  e la registrazione/verifica dei bonifici ricevuti (vedi
  [59 - verifica-bonifico-retta.md](59%20-%20verifica-bonifico-retta.md)).
  Un saldo complessivo aggregato per bambino resta backlog: issue
  [#84](https://github.com/matteopelucco/girasole/issues/84).
- Portale genitori con interfaccia dedicata (Fase 3): backlog, issue
  [#83](https://github.com/matteopelucco/girasole/issues/83).

## Indice degli scenari
I requisiti dettagliati sono organizzati per scenario in questa cartella.
Numerazione: `0x` requisiti trasversali, `1x` schermata/flusso principale
della maestra, `5x` amministrazione.

- [01 - ux.md](01%20-%20ux.md) — specifiche non funzionali di User
  Experience, trasversali a tutti gli scenari
- [02 - password-recovery.md](02%20-%20password-recovery.md) — recupero
  password dimenticata
- [03 - utenti-e-ruoli.md](03%20-%20utenti-e-ruoli.md) — dati di un
  utente, ruoli disponibili e gestione utenti direttamente dall'app
- [04 - data-types.md](04%20-%20data-types.md) — entità Utente, Classe,
  Anno Scolastico, Alunno e relazioni tra loro
- [05 - feedback.md](05%20-%20feedback.md) — feedback visivo sulle
  azioni (avviata/in corso/riuscita/fallita), trasversale a tutti gli
  scenari che scrivono sul database
- [06 - controllo-consistenza.md](06%20-%20controllo-consistenza.md) —
  warning quando presenza/pasto/pre-asilo/post-asilo di un bambino sono
  incoerenti fra loro, in "Presenze e pasti", Report e report email
- [07 - allarmi.md](07%20-%20allarmi.md) — campanella con pagina "Allarmi", banner in dashboard ed email
  di riepilogo giornaliera di tutti i controlli (appello e pasti dopo le
  10:00, rette ai genitori dal giorno 3, mail mensile dei pasti a Rojac,
  settimane di ore di lavoro) con ora e stato di ciascuno
- [10 - presenze-e-pasti.md](10%20-%20presenze-e-pasti.md) — schermata
  unica "Presenze e pasti": una card per bambino con la presenza a
  sinistra e il pasto a destra (solo presenza per l'assistente),
  disposizione mobile, reindirizzamento delle vecchie pagine Presenze e
  Pasti
- [11 - login.md](11%20-%20login.md) — login e schermata di login
- [12 - dashboard-maestre.md](12%20-%20dashboard-maestre.md) — dashboard
  maestra: punto d'ingresso a "Presenze e pasti", riepilogo aggregato del
  giorno, avvisi
- [13 - segna-presenza.md](13%20-%20segna-presenza.md) — presente /
  assente / malattia, con nota opzionale, incluse le presenze a
  pre-asilo e post-asilo
- [14 - segna-pasto.md](14%20-%20segna-pasto.md) — sì / no ed evidenza delle
  allergie del bambino
- [15 - memo.md](15%20-%20memo.md) — avvisi per tutti, una sezione o
  un bambino
- [16 - comunicazione-pasti-rojac.md](16%20-%20comunicazione-pasti-rojac.md) —
  comunicare i pasti dell'intero asilo a Rojac (mensa esterna), blocco
  successivo delle modifiche ai pasti e di Assente/Malattia sui bambini
  con pasto comunicato, log delle comunicazioni nei report
- [17 - ore-di-lavoro.md](17%20-%20ore-di-lavoro.md) — abilitazione per
  utente (decisa dall'admin) e punto d'ingresso in dashboard per la
  registrazione delle ore di lavoro/assenze del personale retribuito
- [18 - report-ore-lavoro.md](18%20-%20report-ore-lavoro.md) — il
  personale abilitato registra ore ordinarie/straordinarie o
  malattia/assenza per la settimana corrente, e la conferma; navigazione
  libera tra le settimane passate (frecce e selettore di data); un
  salvataggio o una conferma che falliscono aprono un popup bloccante con
  l'elenco delle incongruenze
- [19 - monte-ore.md](19%20-%20monte-ore.md) — contatore di ore per
  persona, gestito completamente a mano dall'admin (movimenti inseriti,
  modificati, eliminati), con segno unico: + ore a credito (già erogate in
  più), − ore da recuperare (ancora da erogare); la scheda ore mostra sempre il calcolo
  completo mese per mese; la conferma della settimana non lo modifica;
  l'admin può confermare con un pulsante la differenza di un mese chiuso
  (movimento con mese di competenza distinto dalla data di registrazione)
- [50 - amministrazione_base.md](50%20-%20amministrazione_base.md) — creazione
  sezioni/bambini e assegnazione maestre/assistenti alle sezioni (admin);
  tipo della sezione (Materna/Primavera) e costi iniziali del bambino
  creato in una sezione con tipo
- [51 - report.md](51%20-%20report.md) — report tabellari di
  presenze/pasti (giornaliero, settimanale, mensile con drill-down) e
  anagrafica classi, incluse le presenze a pre-asilo e post-asilo
- [52 - report-email-automatico.md](52%20-%20report-email-automatico.md) —
  invio automatico notturno dei report (giornaliero/settimanale/mensile)
  in PDF via email
- [53 - calendario-scolastico.md](53%20-%20calendario-scolastico.md) —
  giorni di chiusura scolastica (admin) e blocco di presenze/pasti nei
  giorni chiusi, weekend inclusi
- [54 - profili-orari.md](54%20-%20profili-orari.md) — definizione
  (admin) di profili orari settimanali e loro assegnazione al
  personale, che può consultare il proprio in sola lettura
  (`/dashboard/profilo-orario`)
- [55 - costi-bambino.md](55%20-%20costi-bambino.md) — costi
  sulla scheda bambino (sezioni Retta e pasti, Pre-asilo, Post-asilo,
  Comunicazioni): prezzo retta, buono pasto, abbonamento mensile
  pre-asilo/post-asilo, prezzo dei gettoni, email di promemoria — primo passo di Fase 2
  (rette e pagamenti); prezzi proposti da "Prezzi" (62), valori non validi
  rifiutati, costi già salvati mai toccati da cambi di prezzo/tipo/sezione
- [56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md) —
  voce di menu "Rette": tabella di revisione mensile con gli importi
  calcolati, invio delle email di promemoria ai genitori e template
  configurabile; promemoria della quota di iscrizione nella mail
  (`{{promemoria_iscrizione}}`) e indicatore "Iscrizione da pagare" in "Rette"
  (ISC-23..36)
- [57 - reset-giornata.md](57%20-%20reset-giornata.md) — voce di menu
  "Impostazioni" (pagina indice admin, in fondo al menu, con le sottosezioni sotto) e
  azione "Reset giornata": l'admin elimina tutte le presenze e i pasti di una
  data (anche passata), con doppia conferma e disclaimer sulle
  comunicazioni già inviate
- [58 - crediti-debiti-bambino.md](58%20-%20crediti-debiti-bambino.md) —
  crediti/debiti non derivanti dal calcolo automatico, inseriti dalla
  scheda del bambino con una nota obbligatoria e un mese di competenza,
  applicati automaticamente alla comunicazione retta di quel mese
- [59 - verifica-bonifico-retta.md](59%20-%20verifica-bonifico-retta.md) —
  marcare il bonifico di una comunicazione come corretto o con importo
  diverso, da "Pagamenti bambino" (in "Rette" solo lo stato, con link
  "Verifica"); un importo diverso genera un credito/debito sulla retta di
  un mese scelto; stesse azioni per la quota di iscrizione annuale
  (ISC-16..22), ma senza credito/debito automatico
- [60 - pagamenti-bambino.md](60%20-%20pagamenti-bambino.md) — voce di menu
  "Pagamenti bambino" (gruppo "Pagamenti", insieme a "Rette"): vista admin, per
  bambino, dei mesi dell'anno scolastico (settembre-giugno) con l'importo
  richiesto con la mail delle rette scomposto nelle sue voci, correggibili con
  "Modifica importi" (con storico, senza nuova mail); per ogni mese comunicato,
  verifica del bonifico (59) e nota privata con "Salva" (max 500 caratteri,
  PAG-16..22); in cima, riga della quota di iscrizione annuale (ISC-07..15, 37)
  con totale annuo che la include
- [61 - email-pasti-rojac.md](61%20-%20email-pasti-rojac.md) — nel Report mensile,
  l'admin invia a Rojac (con l'asilo in CC) la mail di riepilogo del mese: pasti
  bambini comunicati + pasti insegnanti (2 per ogni giorno di scuola), con
  modello della mail modificabile da interfaccia
- [62 - parametri-di-funzionamento.md](62%20-%20parametri-di-funzionamento.md) —
  voce di menu "Parametri di funzionamento" sotto "Impostazioni" (solo admin):
  pagina con titolo e breve descrizione, pronta a ospitare le sezioni future;
  prima sezione "Variabili d'ambiente" (sola lettura, valori nascosti finché
  l'admin non reinserisce la propria password); sezione "Calendario Google"
  (indirizzo iCal segreto, vedi 64); sezione "Prezzi" (nove prezzi:
  otto predefiniti usati solo per i bambini nuovi, PRZ-01..11, più la quota di
  iscrizione annuale, ISC-01..03)
- [63 - cron-job.md](63%20-%20cron-job.md) — voce di menu "Azioni" sotto
  "Impostazioni" (solo admin), con due schede: "Cron Job" (lanci dei job pianificati, report notturno e
  riepilogo allarmi, raggruppati per job, con data e ora, esito OK/KO ed
  eventuale messaggio di errore; ultimi 20 e "Carica altri") e "Azioni"
  (azioni lanciabili a mano: oggi "Sincronizza calendario", esito OK/ERRORE, vedi 64)
- [64 - calendario-eventi.md](64%20-%20calendario-eventi.md) — sincronizzazione
  notturna (dentro il cron del report) degli eventi del Google Calendar
  dell'asilo, letti dall'indirizzo iCal segreto che l'admin salva in "Parametri
  di funzionamento"; eventi singoli, di tutto il giorno, ripetuti, spostati e
  annullati salvati nel database; pagina "Calendario attività" (`/dashboard/calendario`,
  nel gruppo di menu "Calendario", per admin, maestra e assistente) a due schede:
  eventi "A calendario" (iniziale) e giorni di chiusura (sola lettura, lista
  condivisa con `/admin/calendario`), due elenchi separati
  riquadro "Prossimi eventi" in dashboard (i 3 eventi più vicini, compreso quello
  in corso, con link alla pagina); sincronizzazione a mano dalla scheda "Azioni"
  di 63 (pulsante "Sincronizza calendario ora", solo admin, esito OK/ERRORE)
- [65 - anno-scolastico.md](65%20-%20anno-scolastico.md) — l'anno scolastico
  come confine vero (ANN-01..32): un solo anno attivo, su cui lavorano maestre,
  presenze, mensa e rette; preparazione del nuovo anno (classi, maestre,
  bambini, nuovi iscritti) senza toccare quello in corso; passaggio d'anno fatto
  dall'admin con un pulsante dopo un riepilogo, con allarme se ci si dimentica;
  storia delle classi di ogni bambino, per avere report giusti sugli anni
  conclusi

Quando si aggiunge un requisito nuovo che non rientra in nessuno scenario
esistente, creare un nuovo file numerato in questa cartella (seguendo la
numerazione sopra) e aggiungerlo all'indice qui sopra.
