# 59 — Verifica del bonifico di una retta

## Attori
Admin.

## Obiettivo
Dopo aver inviato la comunicazione retta di un bambino (specs/56), la
famiglia esegue il bonifico corrispondente. Questo requisito copre la
verifica, da parte dell'admin, che il bonifico ricevuto sul
conto corrente corrisponda all'importo comunicato: se sì, si marca
come corretto; se l'importo ricevuto è diverso, si registra l'importo
realmente ricevuto e una nota, e la differenza viene automaticamente
aggiunta come credito o debito (specs/58) sulla retta di un mese scelto
dall'admin (di norma la prossima). Una verifica presa per errore (click
sbagliato) può essere annullata, riportando il bonifico "da
verificare". La verifica si fa nella pagina "Pagamenti bambino"
([60 - pagamenti-bambino.md](60%20-%20pagamenti-bambino.md)), nella
finestra "Gestisci" di ogni mese comunicato; in "Rette" resta solo lo
stato, in sola lettura, con un link "Verifica" alla riga giusta. Si basa su
[56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md)
e [58 - crediti-debiti-bambino.md](58%20-%20crediti-debiti-bambino.md).

## Scenario: una comunicazione appena inviata è in attesa di verifica
Dato che ho appena inviato (o sto rivedendo) una comunicazione retta
Quando apro "Gestisci" sulla sua riga in "Pagamenti bambino"
Allora vedo, nella sezione "Bonifico", lo stato "Bonifico da verificare"
con due azioni: "Bonifico corretto" e "Importo diverso"

## Scenario: in "Rette" lo stato del bonifico è in sola lettura con un link "Verifica"
Dato che ho inviato la comunicazione retta di un bambino
Quando guardo la sua riga in "Rette"
Allora vedo lo stato del bonifico ("Bonifico da verificare", oppure
"Bonifico ricevuto (importo corretto)" / "(importo diverso)") ma nessuno
dei pulsanti "Bonifico corretto", "Importo diverso", "Annulla verifica"
E vedo un link "Verifica" che apre "Pagamenti bambino" su quel bambino,
sull'anno scolastico di quel mese, già posizionato sulla riga del mese
e con la sua finestra "Gestisci" aperta

## Scenario: marcare un bonifico come corretto
Dato che sono su una comunicazione con bonifico da verificare in
"Pagamenti bambino"
Quando premo "Bonifico corretto" e confermo
Allora lo stato diventa "Bonifico ricevuto (importo corretto)", con
data e chi ha verificato, e nessun credito/debito viene generato

## Scenario: marcare un bonifico con importo diverso da quello atteso
Dato che sono su una comunicazione con bonifico da verificare, il cui
totale comunicato è un certo importo
Quando premo "Importo diverso", scrivo l'importo realmente ricevuto,
una nota obbligatoria che ne spiega il motivo, scelgo il mese su cui
conteggiare la differenza (precompilato con il mese successivo a
quello della comunicazione, modificabile) e confermo
Allora lo stato diventa "Bonifico ricevuto (importo diverso)", con
l'importo ricevuto, l'importo atteso, la nota, data e chi ha
verificato
E viene creato un nuovo credito/debito (specs/58) su quel bambino, con
quella nota, per il mese scelto, pari alla differenza tra atteso e
ricevuto: se ha pagato meno del dovuto, un debito (verrà addebitato
sulla prossima retta); se ha pagato più del dovuto, un credito (verrà
scalato dalla prossima retta)

## Scenario: Esc chiude la finestra "Importo diverso"
Dato che ho aperto la finestra con "Importo diverso"
Quando premo il tasto Esc
Allora la finestra si chiude senza registrare nulla e lo stato resta
"Bonifico da verificare"

## Scenario: la finestra "Importo diverso" trattiene il focus
Dato che ho aperto la finestra con "Importo diverso"
Quando premo ripetutamente Tab (o Maiusc+Tab)
Allora il focus resta sempre dentro la finestra e non raggiunge la
pagina dietro di essa

## Scenario: chiudendo la finestra "Importo diverso" il focus torna al pulsante
Dato che ho aperto la finestra con il pulsante "Importo diverso"
Quando la chiudo con "Annulla" oppure con Esc
Allora il focus torna sul pulsante "Importo diverso"

## Scenario: la finestra "Importo diverso" è leggibile su telefono
Dato che ho aperto la finestra con "Importo diverso" su uno schermo
largo 360 px
Quando guardo il suo contenuto
Allora titolo, etichette e "Importo atteso" vanno a capo e si leggono
per intero, i campi restano dentro il bordo della finestra e non c'è
nessuno scorrimento orizzontale (la finestra non eredita il testo "su
una riga sola" della cella "Inviata il" in cui è scritta)

## Scenario: la nota è obbligatoria per un importo diverso
Dato che sto marcando un bonifico con importo diverso da quello atteso
Quando provo a confermare senza aver scritto una nota
Allora vedo un errore e non viene registrato nulla

## Scenario: un bonifico già verificato mostra solo lo stato e "Annulla verifica"
Dato che il bonifico di una comunicazione è già stato marcato (corretto
o con importo diverso)
Quando apro "Gestisci" sulla sua riga in "Pagamenti bambino"
Allora vedo lo stato registrato, senza più le azioni "Bonifico
corretto"/"Importo diverso" — al loro posto un solo pulsante "Annulla
verifica"
E in "Rette" la stessa riga non offre più "Annulla invio" (resta
disponibile solo con il bonifico "da verificare", specs/56)

## Scenario: annullare la verifica di un bonifico marcato corretto
Dato che il bonifico di una comunicazione è stato marcato "corretto"
Quando premo "Annulla verifica" e confermo
Allora torna "da verificare" (ricompaiono "Bonifico corretto" e
"Importo diverso")
E non serve nessun'altra azione: non era stato generato nessun
credito/debito

## Scenario: annullare la verifica di un bonifico marcato con importo diverso
Dato che il bonifico di una comunicazione è stato marcato "importo
diverso" (con un credito/debito eventualmente generato, specs/58)
Quando premo "Annulla verifica" e confermo
Allora torna "da verificare"
E vedo un avviso che mi invita a ricontrollare i crediti/debiti di
quel bambino, con un link di cortesia alla sua scheda — l'annullo non
tocca in nessun modo l'eventuale credito/debito già generato (resta lì
finché non lo corregge a mano, vedi Regole)

## Scenario: verificare il bonifico anche su un mese passato
Dato che in "Pagamenti bambino" guardo un mese passato, comunicato
tempo fa
Quando apro "Gestisci" su una comunicazione con bonifico ancora da
verificare
Allora trovo comunque "Bonifico corretto"/"Importo diverso" attivi —
verificare un bonifico non è "inviare" né "annullare" una
comunicazione, resta possibile su qualunque mese passato, perché il
bonifico spesso arriva settimane dopo l'invio

## Quota di iscrizione
La quota di iscrizione annuale (issue #441, specs/60 ISC-07..ISC-15) si
verifica con la stessa logica del bonifico di una retta, dalla finestra
"Gestisci" della sua riga, con tre differenze: non c'è una comunicazione
(quindi nessun "Annulla invio"), l'importo atteso è il prezzo della quota
salvato alla registrazione, e un "importo diverso" non crea nessun
credito/debito (si gestisce a mano, specs/58).

## Scenario: segnare la quota come corretta
**ID ISC-16**
Dato che la riga "Quota di iscrizione <anno>" di un bambino è "Da verificare" e
la quota in "Prezzi" è 112,00 €
Quando apro "Gestisci", premo "Bonifico corretto" e confermo
Allora lo stato diventa "Bonifico ricevuto (importo corretto)", con data e ora e
nome di chi ha registrato
E l'importo atteso (112,00 €) e l'importo ricevuto (112,00 €) sono salvati sulla
registrazione
E la quota risulta pagata: il promemoria sparisce dalle prossime mail (ISC-24,
specs/56) e dall'indicatore di "Rette"
E nessun credito/debito viene creato

## Scenario: segnare la quota con importo diverso
**ID ISC-17**
Dato che la quota è "Da verificare" con importo atteso 112,00 €
Quando premo "Importo diverso", scrivo l'importo realmente ricevuto (es. 100,00),
scrivo una nota e confermo
Allora lo stato diventa "Bonifico ricevuto (importo diverso)" con importo
atteso (112,00 €), importo ricevuto (100,00 €), nota e chi/quando
E la quota risulta pagata (il promemoria si spegne come per "corretto")
E la finestra non chiede nessun mese e non crea nessun credito/debito: mostra
un avviso che la differenza va gestita a mano da "Crediti e debiti" nella
scheda del bambino (specs/58), con un link alla scheda
E la finestra "Importo diverso" ha le stesse regole di accessibilità di
quella della retta (Esc, focus trattenuto e restituito, leggibile su 360 px)

## Scenario: importo o nota non validi non registrano nulla
**ID ISC-18**
Dato che sto registrando la quota con "Importo diverso"
Quando confermo senza nota (o solo spazi), oppure con un importo vuoto, non
numerico, uguale o minore di zero, con più di due decimali o oltre 9999,99
Allora vedo un messaggio che spiega cosa correggere, la finestra resta aperta
con i dati scritti e non viene registrato nulla
E un importo ricevuto uguale all'importo atteso è invece ammesso (con la nota
obbligatoria), come per le rette

## Scenario: annullare la verifica della quota
**ID ISC-19**
Dato che la quota è registrata come corretta o con importo diverso
Quando premo "Annulla verifica" e confermo
Allora la riga torna "Da verificare": stato `in_attesa`, importo atteso,
importo ricevuto, nota del bonifico e chi/quando azzerati, e l'importo mostrato
è di nuovo il prezzo attuale di "Prezzi"
E la nota privata (ISC-20) resta com'era
E se lo stato annullato era "importo diverso" vedo l'avviso di ricontrollare a
mano crediti e debiti del bambino, con il link alla scheda (come per le
rette); l'annullo non tocca nulla là
E la quota torna da pagare: il promemoria ricompare nelle mail successive e
nell'indicatore di "Rette"

## Scenario: nota privata sulla quota
**ID ISC-20**
Dato che apro "Gestisci" sulla riga della quota
Quando scrivo un testo nella sezione "Nota" e premo "Salva"
Allora vedo la conferma "Nota salvata", ricaricando la pagina la nota c'è e la
riga mostra "Nota"
E vale tutto quanto in PAG-19..PAG-22: ultimo testo vale, svuotando si cancella,
massimo 500 caratteri con conteggio e rifiuto lato server, non mescolata con la
nota del bonifico, mai nelle mail
E la nota si può scrivere anche su una quota "Da verificare" e ancora senza
registrazione (la riga della quota viene creata in stato "Da verificare");
non si può scrivere se la riga della quota non compare (quota 0 senza
registrazione, ISC-08)

## Scenario: doppio click o due admin insieme non creano due registrazioni
**ID ISC-21**
Dato che per un bambino e un anno scolastico c'è al più una riga in
`quote_iscrizione` (vincolo di unicità)
Quando l'admin preme due volte di fila "Bonifico corretto", oppure due admin
registrano la stessa quota nello stesso momento
Allora esiste una sola registrazione, la prima che arriva, e non resta nessuna
riga doppia
E la seconda richiesta, se la quota risulta già registrata, viene rifiutata con
il messaggio "La quota è già stata registrata da un altro utente: ricarica la
pagina" senza sovrascrivere nulla (la registrazione cambia solo da "Da
verificare"; "Annulla verifica" cambia solo da uno stato registrato)
E lo stesso vale per un doppio click su "Annulla verifica": il secondo non fa
nulla e dice che la quota è già "Da verificare"

## Scenario: la quota si legge e si scrive solo da admin (a livello di database)
**ID ISC-22**
Dato che sono autenticato come maestra, assistente o genitore, oppure non sono
autenticato
Quando provo a leggere o scrivere le quote di iscrizione direttamente
dall'API del database, o a invocare le azioni dal server
Allora non vedo nessun dato e nessuna scrittura va a buon fine
E solo l'admin può leggere, inserire e modificare; nessuno può cancellare righe
E la regola è nella stessa migration della tabella (RLS e `GRANT` minimi) ed è
coperta da test pgTAP

## Regole
- Gli importi di una retta si possono modificare (specs/60, PAG-09) solo con
  bonifico "da verificare": il totale su cui è stata fatta una verifica non
  cambia mai. Per modificarli va prima annullata la verifica. "Importo atteso"
  è il totale registrato al momento, quindi quello corretto se la retta è stata
  modificata (PAG-13).
- `comunicazioni_retta` (specs/56) guadagna le colonne di verifica
  bonifico
  (`supabase/migrations/0043_bonifico_comunicazione_retta.sql`):
  `bonifico_stato text not null default 'in_attesa'` (`in_attesa` /
  `corretto` / `importo_errato`), `bonifico_importo_ricevuto
  numeric(10,2)`, `bonifico_nota text`, `bonifico_verificato_da uuid`,
  `bonifico_verificato_da_nome text`, `bonifico_verificato_il
  timestamptz`. Ogni comunicazione nasce `in_attesa`; solo un admin può
  farla transitare a `corretto` o `importo_errato`, e solo un admin può
  farla tornare `in_attesa` ("Annulla verifica", vedi sotto) — a
  differenza del resto di `comunicazioni_retta` (specs/56, importi e
  log di invio restano immutabili), lo stato di verifica del bonifico
  è pensato per essere corretto sul posto, non solo con un nuovo
  movimento.
- "Bonifico corretto": imposta `bonifico_stato = 'corretto'`,
  `bonifico_importo_ricevuto` = `comunicazioni_retta.totale`,
  `bonifico_nota = null`, verificato da/il. Nessuna riga in
  `crediti_debiti_bambini` (specs/58) viene creata.
- "Importo diverso": richiede `bonifico_importo_ricevuto` (numero) e
  `bonifico_nota` (obbligatoria); calcola `differenza = totale
  comunicato − importo ricevuto` (positiva se ha pagato meno, negativa
  se ha pagato più) e crea un credito/debito (specs/58) con
  `bambino_id`, `mese_competenza` = mese scelto dall'admin (min: il
  mese corrente), `importo = differenza` (coerente con la convenzione
  di specs/58: positivo = debito, negativo = credito), `nota =
  bonifico_nota`, `origine = 'bonifico'`. Se `differenza` è zero
  (importo ricevuto uguale al totale nonostante l'admin abbia scelto
  "Importo diverso" invece di "Bonifico corretto"), non viene creato
  nessun credito/debito: si registra comunque lo stato
  `importo_errato` con la nota scritta, per tracciare il motivo per cui
  l'admin ha comunque voluto lasciare una nota invece di marcarlo
  "corretto".
- Mese proposto di default per il credito/debito: il mese successivo a
  quello della comunicazione (`lib/date.ts`, `meseSuccessivo`) — un
  suggerimento modificabile (specs/58, stesso pattern di "prossima
  retta utile"), non un vincolo: l'admin può scegliere qualunque mese
  dal corrente in poi. Se in quel mese il bambino ha già un
  credito/debito "da conteggiare" (indice unico di specs/58), il
  salvataggio fallisce con un errore che invita l'admin a scegliere un
  altro mese o a intervenire prima su quello esistente.
- Le azioni di verifica (`marcaBonificoCorretto`,
  `marcaBonificoImportoErrato`, `resettaVerificaBonifico`) vivono in
  `app/admin/pagamenti-bambino/actions.ts` e il componente è
  `components/VerificaBonifico.tsx`, usato da "Pagamenti bambino"
  (finestra "Gestisci" di ogni mese comunicato). "Rette" mostra solo lo
  stato (sola lettura) e il link "Verifica"; "Annulla invio" (specs/56)
  resta in "Rette", solo con il bonifico "da verificare". La nota privata
  per riga di "Pagamenti bambino" (specs/60) è un'altra cosa:
  `nota_pagamento` non è `bonifico_nota`, e né "Annulla verifica" né
  "Importo diverso" la toccano.
- "Annulla verifica" (`resettaVerificaBonifico`): riporta `bonifico_stato = 'in_attesa'`
  e azzera `bonifico_importo_ricevuto`/`bonifico_nota`/
  `bonifico_verificato_da(_nome/_il)`, per correggere un click
  sbagliato ("Bonifico corretto" invece di "Importo diverso", o
  viceversa) senza dover passare da "Annulla invio" (che cancella
  l'intera comunicazione, non solo la verifica del bonifico — vedi
  sotto). Non è una transizione "storica" tracciata da nessuna parte
  (a differenza della prima decisione, che resta comunque visibile
  finché non viene annullata): dopo il reset, dell'eventuale verifica
  precedente non resta traccia sulla riga. Non tocca in nessun caso un
  eventuale credito/debito generato da "Importo diverso" (resta "da
  conteggiare" o "conteggiato" così com'era): se lo stato annullato
  era `importo_errato`, la UI (`components/VerificaBonifico.tsx`)
  mostra un avviso che invita l'admin a ricontrollarlo a mano dalla
  scheda del bambino, con un link diretto — è un promemoria, non
  un'azione automatica: correggere o eliminare quel credito/debito
  resta una scelta manuale dell'admin (specs/58).
- Annullare l'invio di una comunicazione (specs/56, "Annulla invio")
  elimina la riga di `comunicazioni_retta`, quindi anche il suo stato
  di verifica bonifico (le colonne vivono sulla stessa riga): non c'è
  più nulla da "riportare in attesa" per quella specifica riga (in
  questo caso non serve "Annulla verifica", la riga sparisce del
  tutto). Un eventuale credito/debito generato da "Importo diverso"
  resta invece intatto (vive come riga indipendente in
  `crediti_debiti_bambini`, con il proprio mese di competenza, spesso
  diverso da quello annullato): fuori scope in questa fase collegarlo
  automaticamente all'annullo della comunicazione originale — è una
  situazione limite da correggere
  a mano (modificare o eliminare quel credito/debito dalla scheda del
  bambino, se ancora "da conteggiare").
- Solo un profilo `admin` può leggere/scrivere lo stato di verifica
  bonifico — stessa `requireAdmin` di specs/56 (ogni azione la ricontrolla
  sul server). Le colonne vivono su
  `comunicazioni_retta`, già protetta in lettura/inserimento/
  eliminazione, ma quella tabella non aveva mai avuto una policy di
  update (pensata come insert/delete soltanto,
  `0038_annulla_comunicazione_retta.sql`): la verifica del bonifico è
  il primo caso reale di update sul posto, quindi serve una nuova
  policy dedicata
  (`supabase/migrations/0046_update_bonifico_comunicazione_retta.sql`).
- Quota di iscrizione (specs/60, ISC-16..ISC-22): stati, azioni e messaggi
  come quelli della retta, ma sulla tabella `quote_iscrizione` (non su
  `comunicazioni_retta`). Registrare "corretto" salva `importo_atteso` = prezzo
  della quota in "Prezzi" in quel momento e `importo_ricevuto` = importo atteso;
  "importo diverso" salva l'importo ricevuto (> 0) e la nota obbligatoria.
  Le scritture sono condizionate allo stato di partenza (una registrazione da
  `in_attesa`, un annullo da uno stato registrato), così il doppio click e due
  admin non si sovrascrivono. Nessuna riga in `crediti_debiti_bambini` viene mai
  creata dalla quota, né dall'annullo (nessun collegamento automatico, specs/58).
- Nessun collegamento con un vero servizio bancario: la verifica resta
  manuale, l'admin guarda l'estratto conto reale e marca di conseguenza
  — coerente con l'obiettivo generale del progetto (fuori scope
  qualunque integrazione con l'home banking).
- Fuori scope in questa fase: promemoria/allarmi per bonifici non
  ancora verificati dopo N giorni (specs/07 resta sui casi già
  previsti), rendicontazione/esportazione dei bonifici verificati,
  gestione di bonifici parziali multipli per la stessa comunicazione
  (un solo bonifico per comunicazione, un solo importo ricevuto).
  Backlog: issue [#96](https://github.com/matteopelucco/girasole/issues/96).
