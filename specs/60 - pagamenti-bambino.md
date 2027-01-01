# 60 — Pagamenti bambino

## Attori
Admin.

## Obiettivo
L'admin vuole vedere, per un singolo bambino, quanto è stato chiesto alla
famiglia mese per mese lungo un anno scolastico (da settembre a giugno), con
l'importo scomposto nelle voci che lo compongono. Gli importi sono quelli
comunicati con la mail delle rette
([56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md)),
comprensivi dell'eventuale credito/debito
([58 - crediti-debiti-bambino.md](58%20-%20crediti-debiti-bambino.md)), salvo
correzione esplicita: se un invio contiene un errore, l'admin corregge le voci
del mese con "Modifica importi", lasciando traccia del valore precedente e del
motivo (issue #421). Gli importi si modificano solo da "Modifica importi". In
più, per ogni mese comunicato, l'admin verifica il bonifico
([59 - verifica-bonifico-retta.md](59%20-%20verifica-bonifico-retta.md)) e può
scrivere una nota privata (PAG-16..PAG-22): "Rette" mostra solo lo stato del
bonifico, con un link "Verifica" che porta alla riga giusta di questa pagina.

La pagina separa la consultazione dalle azioni (PAG-24..PAG-27): la tabella è
una panoramica veloce, con le voci fino al "Totale" e uno "Stato" per riga che
riassume comunicazione e bonifico; tutte le azioni del mese (modifica degli
importi e storico, annullo dell'invio, verifica del bonifico, nota privata)
stanno in una finestra che si apre dal pulsante "Gestisci" della riga.

In cima alla tabella, sopra i mesi, c'è la riga della quota di iscrizione
annuale (ISC-07..ISC-15, sezione "Quota di iscrizione" più sotto).

## Scenario: il menu raggruppa "Rette" e "Pagamenti bambino" sotto "Pagamenti"
Dato che sono autenticato come admin
Quando guardo il menu laterale
Allora vedo la voce "Pagamenti" (un'intestazione di gruppo, non una pagina)
con sotto, nell'ordine, "Rette" e "Pagamenti bambino"
E "Rette" non compare più come voce di primo livello
E aprendo "Rette" dal menu vedo la tabella di revisione delle rette
(specs/56), con la voce "Rette" evidenziata

## Scenario: aprire la pagina senza aver scelto un bambino
Dato che sono autenticato come admin
Quando apro "Pagamenti bambino" dal menu
Allora vedo un selettore "Bambino" con l'elenco dei bambini e un pulsante
"Mostra"
E vedo un invito a scegliere un bambino, senza nessuna tabella dei mesi

## Scenario: vedere i mesi dell'anno scolastico di un bambino
Dato che sono sulla pagina "Pagamenti bambino"
Quando scelgo un bambino e premo "Mostra"
Allora vedo il suo nome e l'anno scolastico mostrato (es. "2026/2027")
E vedo una riga per ciascun mese da settembre a giugno, in
quest'ordine, con il mese e l'anno scritti per esteso (es. "settembre
2026")

## Scenario: un mese comunicato mostra le voci che compongono l'importo richiesto
Dato che per il bambino scelto è stata inviata la comunicazione retta di un
mese di quell'anno scolastico
Quando guardo la riga di quel mese
Allora vedo, una per colonna, le voci della comunicazione: retta mensile,
marca da bollo, costo pasti, conguaglio pasti, pre-asilo, post-asilo,
gettoni pre-asilo e gettoni post-asilo (PAG-01), costi extra e
credito/debito, ciascuna in euro con la virgola (es.
"250,00 €")
E vedo le note di costi extra e credito/debito, se presenti, sotto il
rispettivo importo (al massimo due righe: il testo intero si legge passandoci
sopra col mouse e nella finestra "Modifica importi")
E nella colonna "Stato" vedo la data di invio della comunicazione ("Inviata
il gg/mm/aaaa")

## Scenario: il totale di ogni mese è ben visibile ed è quello della mail
Dato che per il bambino scelto è stata inviata la comunicazione di un mese
Quando guardo la riga di quel mese
Allora il totale è in una colonna "Totale" dedicata, in grassetto e con un
carattere più grande delle altre voci
E coincide con il totale registrato nella comunicazione (lo stesso
importo che la famiglia ha ricevuto nella mail, se il mese non è stato
modificato: PAG-07)

## Scenario: i gettoni sono nel dettaglio e nel totale del mese
**ID PAG-01**
Dato che la comunicazione di un mese ha gettoni pre-asilo 21,00 € (3
gettoni) e gettoni post-asilo 16,00 € (2 gettoni)
Quando guardo la riga di quel mese
Allora vedo due colonne con gli importi (21,00 € e 16,00 €), con il
numero di gettoni sotto
E il "Totale" della riga e il "Totale richiesto" dell'anno li includono,
perché sono quelli registrati nella comunicazione
E per i mesi inviati prima dei gettoni vedo 0,00 € e il totale di sempre

## Scenario: un mese senza comunicazione non mostra importi
Dato che per un mese dell'anno scolastico non è stata inviata nessuna
comunicazione retta per il bambino scelto
Quando guardo la riga di quel mese
Allora vedo "Non ancora comunicata" al posto delle voci e del totale
(nessun importo calcolato o stimato)

## Scenario: vedere il totale complessivo dell'anno scolastico
Dato che per il bambino scelto sono state inviate una o più comunicazioni
nell'anno scolastico mostrato
Quando guardo il fondo della tabella
Allora vedo il "Totale richiesto" dell'anno, somma dei totali dei mesi
comunicati e, se c'è, della quota di iscrizione dell'anno (ISC-11), ben
visibile

## Scenario: navigare all'anno scolastico precedente e successivo
Dato che ho scelto un bambino
Quando premo "←" accanto all'anno scolastico
Allora vedo lo stesso bambino sull'anno scolastico precedente, con i suoi
mesi da settembre a giugno
E premendo "→" torno a quello successivo (l'ultimo raggiungibile è l'anno
scolastico di riferimento, o quello successivo se l'admin lo ha già creato:
ANN-15, specs/65)

## Scenario: la tabella è da consultare, le azioni stanno in «Gestisci»
**ID PAG-24**
Dato che sono sulla pagina "Pagamenti bambino" con un bambino scelto
Quando guardo la pagina, a finestra chiusa
Allora nella tabella non trovo nessun campo da compilare, nessuna nota da
scrivere e nessun pulsante di modifica, di verifica del bonifico, di invio o
di annullamento della comunicazione
E i soli controlli della pagina sono il selettore del bambino con "Mostra",
le frecce degli anni scolastici e, per ogni mese comunicato e per la riga
della quota di iscrizione (ISC-07), il pulsante "Gestisci"

## Scenario: ogni mese comunicato ha uno stato del pagamento
**ID PAG-25**
Dato che per il bambino scelto sono stati comunicati alcuni mesi
Quando guardo la colonna "Stato" di ogni riga
Allora leggo in breve la comunicazione: "Inviata il gg/mm/aaaa", oppure
"Modificata il gg/mm/aaaa" se gli importi sono stati corretti dopo l'invio
E leggo lo stato del bonifico: "Da verificare", "Pagato" (bonifico corretto)
oppure "Pagato, importo diverso"
E se il mese ha una nota privata vedo l'indicazione "Nota"
E un mese non comunicato mostra solo "Non ancora comunicata", senza stato del
bonifico e senza "Gestisci"

## Scenario: «Gestisci» apre la finestra con tutte le azioni del mese
**ID PAG-26**
Dato che sono sulla riga di un mese comunicato
Quando premo "Gestisci"
Allora si apre la finestra "Pagamento di <bambino>, <mese>" con, in ordine:
il riepilogo (totale, data e ora di invio e, se modificata, data, autore e
"Totale della mail"), la sezione "Importi" ("Modifica importi" e "Storico
modifiche"), la sezione "Comunicazione" ("Annulla invio", PAG-27), la sezione
"Bonifico" (stato e azioni di specs/59) e la sezione "Nota" (nota privata con
"Salva")
E dopo un'azione (importi salvati, bonifico verificato, nota salvata) la
finestra resta aperta e mostra i dati aggiornati, come la riga della tabella
E con Esc o "Chiudi" la finestra si chiude e il focus torna su "Gestisci";
mentre è aperta il focus resta al suo interno
E su uno schermo stretto (360 pixel) si legge senza scorrere in orizzontale

## Scenario: annullare l'invio dalla finestra, solo per il mese corrente
**ID PAG-27**
Dato che la retta del mese corrente è stata inviata e il suo bonifico è da
verificare
Quando apro "Gestisci" su quel mese, premo "Annulla invio" e confermo
Allora la retta viene cancellata come con "Annulla invio" in "Rette"
(specs/56): sparisce con il suo storico, un credito/debito conteggiato torna
"da conteggiare" e non parte nessuna mail
E la riga torna "Non ancora comunicata"
E prima di annullare la finestra spiega che la nuova mail si invia da
"Rette", con un link alla pagina
E su un mese passato, o con il bonifico già verificato, "Annulla invio" non
c'è e la finestra spiega perché

## Scenario: il pulsante compare solo sui mesi comunicati
**ID PAG-02**
Dato che ho scelto un bambino con settembre comunicato e ottobre non ancora
comunicato
Quando guardo la tabella
Allora sulla riga di settembre vedo il pulsante "Gestisci", e nella sua
finestra il pulsante "Modifica importi"
E sulla riga di ottobre non vedo nessuno dei due
E li vedo anche sui mesi degli anni scolastici passati e sui bambini non più
attivi

## Scenario: la finestra propone tutte le voci con i valori attuali
**ID PAG-03**
Dato che ho aperto "Gestisci" su un mese comunicato, con bonifico da
verificare
Quando premo "Modifica importi"
Allora si apre una finestra con il nome del bambino e il mese nel titolo
E vedo un campo con l'importo attuale per retta mensile, marca da bollo,
pasti, conguaglio pasti, pre-asilo, post-asilo, gettoni pre-asilo, gettoni
post-asilo, costi extra e credito/debito
E vedo le note di costi extra e credito/debito, modificabili
E il numero dei gettoni è scritto sotto il rispettivo importo, come testo
non modificabile
E vedo il campo obbligatorio "Motivo della modifica", vuoto
E vedo l'avviso che la modifica non invia nessuna mail alla famiglia

## Scenario: il totale si aggiorna mentre scrivo
**ID PAG-04**
Dato che la finestra è aperta su un mese con totale 410,00 €
Quando porto i pasti da 108,00 € a 100,00 €
Allora il totale nella finestra diventa 402,00 € senza salvare
E il totale non è un campo: è sempre la somma delle voci
E un conguaglio o un credito negativi riducono il totale

## Scenario: salvare la modifica aggiorna il mese senza inviare mail
**ID PAG-05**
Dato che ho cambiato una o più voci e scritto il motivo
Quando premo "Salva"
Allora la finestra "Modifica importi" si chiude, quella di "Gestisci" resta
aperta con il nuovo totale e la riga mostra le voci nuove
E il totale della riga è ricalcolato dal server come somma delle voci
E il "Totale richiesto" dell'anno è aggiornato
E la data "Inviata il" non cambia
E nessuna mail parte verso la famiglia

## Scenario: dati non validi non salvano nulla
**ID PAG-06**
Dato che la finestra è aperta
Quando provo a salvare senza motivo, oppure con un importo non numerico, con
più di due decimali o troppo grande, oppure con una voce negativa diversa da
conguaglio pasti e credito/debito, oppure senza aver cambiato nessun valore
Allora vedo un messaggio che spiega cosa correggere e la finestra resta aperta
con i dati scritti
E gli importi registrati non cambiano e nello storico non compare nulla

## Scenario: un mese modificato mostra che è stato corretto
**ID PAG-07**
Dato che il mese di settembre è stato modificato da 410,00 € a 402,00 €
Quando guardo la sua riga
Allora nella colonna "Stato" leggo "Modificata il …"
E la colonna "Totale" mostra 402,00 €
E aprendo "Gestisci" leggo, sotto "Inviata il …", "Modificata il … da …" e
"Totale della mail: 410,00 €"
E con più modifiche vedo la data dell'ultima e il totale della mail originale

## Scenario: lo storico delle modifiche resta consultabile
**ID PAG-08**
Dato che un mese è stato modificato due volte
Quando apro "Storico modifiche" nella finestra "Gestisci" di quel mese
Allora vedo le due modifiche, dalla più recente, ciascuna con data, chi l'ha
fatta, motivo e le sole voci cambiate con valore prima e dopo, compreso il
totale
E lo storico non si può modificare né cancellare dall'app
E un mese mai modificato non mostra "Storico modifiche"

## Scenario: con il bonifico verificato non si modifica
**ID PAG-09**
Dato che il bonifico di un mese è "corretto" o "importo diverso" (specs/59)
Quando apro "Gestisci" su quel mese
Allora il pulsante "Modifica importi" è disattivato e vedo la spiegazione:
prima va annullata la verifica del bonifico
E se la richiesta arriva comunque al server (per esempio perché la verifica è
stata fatta in un'altra scheda del browser), viene rifiutata e non cambia nulla
E dopo "Annulla verifica" il pulsante torna attivo

## Scenario: togliere o aggiungere pre/post-asilo avvisa delle conseguenze
**ID PAG-10**
Dato che la finestra è aperta su un mese con pre-asilo 70,00 €
Quando porto il pre-asilo a 0,00 €
Allora prima di salvare vedo l'avviso che i giorni di quel mese non risultano
più coperti dall'abbonamento: cambiano la schermata presenze e i gettoni della
retta successiva, se non è ancora stata inviata
E lo stesso avviso compare passando da 0,00 € a un importo, e per il
post-asilo
E l'avviso non compare se l'importo cambia restando maggiore di zero
E una retta successiva già inviata non cambia

## Scenario: gli altri mesi non vengono ricalcolati
**ID PAG-11**
Dato che ho corretto i pasti di settembre
Quando guardo ottobre, già inviato
Allora i suoi importi e il suo conguaglio pasti sono quelli di prima
E se la correzione deve riflettersi altrove, la faccio io su quel mese

## Scenario: il credito/debito cambia solo nella retta
**ID PAG-12**
Dato che un mese ha un credito/debito già conteggiato di 185,00 € (specs/58)
Quando lo porto a 150,00 € da "Modifica importi"
Allora cambia l'importo della retta di quel mese
E sulla scheda del bambino la sua riga resta "conteggiato" con 185,00 €
E il motivo della modifica nello storico spiega la differenza

## Scenario: anche «Rette» mostra gli importi corretti
**ID PAG-13**
Dato che ho modificato un mese da 410,00 € a 402,00 €
Quando apro quel mese in "Rette" (specs/56)
Allora vedo le voci e il totale corretti
E "Importo atteso" del bonifico (specs/59) è 402,00 €

## Scenario: annullare l'invio di una retta modificata
**ID PAG-14**
Dato che una retta del mese corrente è stata modificata e il suo bonifico è da
verificare
Quando premo "Annulla invio" in "Rette" (specs/56)
Allora la retta e il suo storico spariscono
E il credito/debito torna "da conteggiare" con il suo importo della scheda,
non con quello corretto
E il nuovo invio ricalcola tutti gli importi

## Scenario: la finestra è usabile da tastiera e su telefono
**ID PAG-15**
Dato che ho aperto la finestra con "Modifica importi"
Quando premo Esc o "Annulla"
Allora la finestra si chiude senza salvare, "Gestisci" resta aperta e il focus
torna sul pulsante "Modifica importi"
E mentre è aperta il focus resta al suo interno
E su uno schermo stretto tutte le voci si leggono e si compilano senza scorrere
in orizzontale, con il pulsante "Salva" raggiungibile

## Scenario: la finestra «Gestisci» ha la sezione "Bonifico" con le azioni di verifica
**ID PAG-16**
Dato che per il bambino scelto è stata inviata la comunicazione di un mese
Quando apro "Gestisci" su quel mese
Allora nella sezione "Bonifico" vedo "Bonifico da verificare" con i
pulsanti "Bonifico corretto" e "Importo diverso", che si comportano come in
specs/59 (stessi messaggi, stessa finestra, stessa accessibilità)
E sotto c'è la sezione "Nota" (PAG-19)
E dopo la verifica vedo lo stato registrato e il pulsante "Annulla verifica",
e nella riga lo stato diventa "Pagato"
E un mese senza comunicazione non ha né stato del bonifico né pulsanti

## Scenario: un mese passato è sempre verificabile
**ID PAG-17**
Dato che scelgo un anno scolastico passato con una comunicazione il cui
bonifico è ancora da verificare
Quando apro "Gestisci" su quel mese
Allora trovo "Bonifico corretto" e "Importo diverso" attivi, come per
qualunque altro mese

## Scenario: il link "Verifica" di "Rette" porta alla riga del mese
**ID PAG-18**
Dato che in "Rette" vedo la riga di un bambino con la comunicazione di un mese
Quando premo il link "Verifica"
Allora si apre "Pagamenti bambino" su quel bambino e sull'anno scolastico di
quel mese
E la riga di quel mese è quella indicata dall'indirizzo (`#mese-AAAA-MM`)
E la finestra "Gestisci" di quel mese è già aperta, pronta per la verifica

## Scenario: scrivere e salvare una nota per riga
**ID PAG-19**
Dato che per il bambino scelto è stata inviata la comunicazione di un mese
Quando scrivo un testo nel campo "Nota" della finestra "Gestisci" di quel
mese e premo "Salva"
Allora vedo una conferma visibile ("Nota salvata")
E ricaricando la pagina la nota è ancora lì
E nella riga compare l'indicazione "Nota"
E un mese senza comunicazione non ha il campo nota

## Scenario: modificare e svuotare la nota
**ID PAG-20**
Dato che una riga ha già una nota salvata
Quando cambio il testo e premo "Salva"
Allora vale l'ultimo testo, senza storico delle modifiche
E se svuoto il campo e premo "Salva" la nota viene cancellata e dopo il
ricaricamento il campo è vuoto

## Scenario: la nota ha un limite di 500 caratteri
**ID PAG-21**
Dato che sto scrivendo la nota di una riga
Quando il testo supera i 500 caratteri
Allora il campo mostra il conteggio e non permette di scriverne oltre
E se un testo troppo lungo arriva comunque al server, "Salva" risponde con
un errore chiaro e la nota già salvata non cambia

## Scenario: la nota resta com'è con "Annulla verifica" e "Importo diverso"
**ID PAG-22**
Dato che una riga ha una nota salvata
Quando verifico il bonifico con "Importo diverso" (con la sua nota del
bonifico, specs/59) e poi premo "Annulla verifica"
Allora la nota della riga è identica a prima, e non è mai stata mescolata
con la nota del bonifico

## Scenario: su un desktop largo la tabella sta nella pagina
**ID PAG-23**
Dato che per il bambino scelto sono stati comunicati più mesi, anche con
note lunghe
Quando apro la pagina su uno schermo largo 1440 o 1920 pixel
Allora la tabella e la pagina non scorrono in orizzontale
E nessuna colonna e nessun pulsante "Gestisci" risultano tagliati
E le righe restano basse (al massimo circa quattro righe di testo), anche
con le note lunghe
E le voci a zero sono meno evidenti di quelle con un importo
E su uno schermo stretto (360 pixel) la tabella scorre dentro il suo riquadro e
la pagina resta accessibile

## Quota di iscrizione
Sopra i mesi, nella stessa tabella, una riga per l'anno scolastico mostrato:
"Quota di iscrizione 2026/2027" (issue #441, parte di #444). La quota è un
bonifico singolo, separato dalle rette mensili: per questo non entra mai nel
totale di un mese né nella mail delle rette, ma entra nel totale complessivo
dell'anno. Prezzo e regole generali: ISC-01..ISC-03 in
[62 - parametri-di-funzionamento.md](62%20-%20parametri-di-funzionamento.md);
azioni (corretta, importo diverso, annullo, nota) in
[59 - verifica-bonifico-retta.md](59%20-%20verifica-bonifico-retta.md),
ISC-16..ISC-22; promemoria nella mail e indicatore in "Rette" in
[56 - comunicazione-retta-mensile.md](56%20-%20comunicazione-retta-mensile.md).

## Scenario: la riga della quota compare sopra settembre con importo e stato
**ID ISC-07**
Dato che la quota di iscrizione in "Prezzi" è maggiore di 0 (es. 112,00)
E ho scelto un bambino attivo e l'anno scolastico di riferimento (es. 2026/2027)
E per quel bambino e quell'anno la quota non è mai stata registrata
Quando guardo la tabella
Allora sopra la riga di settembre vedo la riga "Quota di iscrizione 2026/2027"
con l'importo "112,00 €" (il prezzo attuale di "Prezzi") e lo stato "Da
verificare"
E la riga ha il pulsante "Gestisci" (ISC-10) e una breve scritta che dice che è
un bonifico separato, non compreso nelle rette mensili
E la riga non ha le voci dei mesi (retta, pasti, gettoni...), che restano vuote
E la tabella non scorre in orizzontale su desktop e su telefono la riga si
legge dentro il riquadro come le altre (PAG-23)
E la pagina non ha violazioni di accessibilità gravi

## Scenario: con quota 0 la riga non compare e nulla cambia
**ID ISC-08**
Dato che la quota di iscrizione in "Prezzi" è 0
E per il bambino scelto non c'è nessuna quota registrata per quell'anno
Quando apro "Pagamenti bambino"
Allora non vedo la riga della quota e il "Totale richiesto" dell'anno è la sola
somma dei mesi comunicati, come prima di questa funzione
E non vedo nessun avviso né messaggio sulla quota

## Scenario: con la quota non impostata la riga non compare e un avviso rimanda a "Prezzi"
**ID ISC-09**
Dato che la quota di iscrizione in "Prezzi" è mancante (valore nullo o riga
assente, ISC-04 in specs/07) e per il bambino e l'anno non c'è nessuna quota
registrata
Quando apro "Pagamenti bambino"
Allora al posto della riga vedo una breve scritta "Quota di iscrizione non
impostata" con un link alla sezione "Prezzi"
E il totale dell'anno non la include
E se una quota era già stata registrata, la sua riga compare normalmente (ISC-14)

## Scenario: «Gestisci» sulla riga della quota apre la finestra con le azioni
**ID ISC-10**
Dato che sono sulla riga "Quota di iscrizione <anno>"
Quando premo "Gestisci"
Allora si apre la finestra "Quota di iscrizione di <bambino>, <anno>" con, in
ordine: il riepilogo (importo atteso, stato; se registrata: data e ora e
nome di chi l'ha registrata), la sezione "Bonifico" (stato e azioni di
specs/59, ISC-16..ISC-19) e la sezione "Nota" (nota privata, ISC-20)
E non ci sono né "Modifica importi" né "Annulla invio": la quota non ha una
comunicazione propria
E la finestra si comporta come quella dei mesi: dopo un'azione resta aperta e
mostra i dati aggiornati, Esc o "Chiudi" la chiude e il focus torna su
"Gestisci", il focus resta al suo interno, su 360 pixel si legge senza
scorrere in orizzontale (PAG-26)
E nella riga, "Stato" mostra "Da verificare", "Pagato" (bonifico corretto) o
"Pagato, importo diverso", più "Nota" se c'è una nota privata (stesse parole di
PAG-25)

## Scenario: il totale dell'anno include la quota, i totali dei mesi no
**ID ISC-11**
Dato che per il bambino scelto sono comunicati settembre (410,00 €) e ottobre
(400,00 €) e la quota dell'anno vale 112,00 €
Quando guardo il fondo della tabella
Allora il "Totale richiesto" è 922,00 € (410 + 400 + 112) e sotto leggo "di cui
quota di iscrizione 112,00 €"
E il "Totale" di settembre resta 410,00 € e quello di ottobre 400,00 €: nessun
totale mensile include la quota
E il totale della mail inviata e il "Totale della mail" di PAG-07 non la
includono mai
E l'importo contato è: l'importo atteso salvato se la quota è registrata
(corretta o importo diverso), il prezzo attuale di "Prezzi" se è "Da
verificare"; con la quota 0 e nessuna registrazione la quota non conta e il
totale è quello dei soli mesi (ISC-08)
E anche con nessun mese comunicato il totale dell'anno è la sola quota

## Scenario: con "importo diverso" nel totale conta l'importo atteso, non quello ricevuto
**ID ISC-12**
Dato che la quota di un bambino è stata registrata come "importo diverso" con
importo atteso 112,00 € e importo ricevuto 100,00 €
Quando guardo il "Totale richiesto" dell'anno
Allora la quota vi entra per 112,00 € (l'importo atteso)
E l'importo ricevuto (100,00 €) si legge solo nella finestra "Gestisci" e nella
riga, come nota informativa
E il motivo: "Totale richiesto" è quanto è stato chiesto alla famiglia, come
per i mesi (il totale di un mese con "importo diverso" resta quello comunicato,
specs/59); la differenza si gestisce a mano con crediti e debiti (specs/58),
senza nessun collegamento automatico

## Scenario: bambini non attivi, anni diversi dal riferimento e cambio d'anno scolastico
**ID ISC-13**
Dato che esistono quote registrate e quote non registrate
Quando guardo "Pagamenti bambino" in questi casi
Allora per un bambino non più attivo e per un anno scolastico diverso da quello
di riferimento (navigando con le frecce) la riga della quota compare solo se
per quel bambino e quell'anno esiste una registrazione, e vale come sempre
(storico consultabile, stato e azioni invariati)
E senza registrazione quelle righe non compaiono e non entrano nel totale:
l'app non inventa quote "in attesa" per anni passati o per bambini usciti
E fa eccezione l'anno successivo a quello di riferimento, se già creato: la riga
compare per i bambini iscritti a quell'anno, anche in arrivo
([65 - anno-scolastico.md](65%20-%20anno-scolastico.md), ANN-15)
E a luglio e agosto, se il nuovo anno è già stato attivato, l'anno concluso è
trattato come passato: un nuovo iscritto non risulta dover pagare la quota di
un anno che non ha frequentato
E per un bambino attivo senza sezione la riga compare normalmente: la quota non
dipende dalla sezione
E da settembre il nuovo anno scolastico di riferimento ha una nuova riga "Da
verificare" per ogni bambino attivo (la quota è annuale) mentre quella
dell'anno concluso resta com'era

## Scenario: se la quota viene portata a 0 le quote già registrate restano
**ID ISC-14**
Dato che per un bambino la quota è registrata (corretta o importo diverso) e
poi l'admin porta la quota in "Prezzi" a 0
Quando apro "Pagamenti bambino"
Allora la riga di quel bambino compare ancora, con il suo importo salvato e il
suo stato, e il suo importo conta ancora nel totale dell'anno
E per un bambino senza registrazione la riga non compare più (ISC-08)
E anche se la quota è mancante (ISC-09) le registrazioni esistenti restano
visibili e contate

## Scenario: cambiare il prezzo dopo la registrazione non cambia le quote registrate
**ID ISC-15**
Dato che la quota di un bambino è registrata con importo atteso 112,00 € e
poi l'admin porta il prezzo in "Prezzi" a 120,00 €
Quando guardo la sua riga e il totale dell'anno
Allora la riga e il totale usano ancora 112,00 € (l'importo atteso è salvato
alla registrazione)
E un altro bambino non ancora registrato mostra 120,00 € (il prezzo attuale)
E dopo "Annulla verifica" (ISC-19) la riga torna "Da verificare" e mostra il
prezzo attuale (120,00 €): una nuova registrazione salverà quello

## Scenario: nella finestra di un mese si vede se la mail conteneva il promemoria
**ID ISC-37**
Dato che la comunicazione di un mese conteneva il promemoria della quota
(ISC-28, specs/56)
Quando apro "Gestisci" su quel mese
Allora nel riepilogo leggo "La mail conteneva il promemoria dell'iscrizione
(112,00 €)"
E per una comunicazione senza promemoria (o inviata prima di questa funzione)
non leggo nulla su questo punto

## Scenario: accesso negato a chi non è admin
Dato che sono autenticato come maestra, assistente o genitore
Quando guardo il menu
Allora non vedo né "Pagamenti" né "Pagamenti bambino"
E se provo ad aprire `/admin/pagamenti-bambino` vengo reindirizzato alla
dashboard
E se invio comunque una modifica degli importi o provo a leggere lo storico,
vengo respinto e non cambia nulla (controllo sul server e sul DB)

## Regole
- Pagina `/admin/pagamenti-bambino`, Server Component: legge con la sessione
  dell'admin (RLS admin-only su `bambini` e `comunicazioni_retta`), mai con
  chiavi di servizio. Scritture: "Modifica importi", la verifica del
  bonifico (specs/59) e la nota per riga (azioni di
  `app/admin/pagamenti-bambino/actions.ts`, ognuna con `requireAdmin` sul server),
  più "Annulla invio" (azione di `app/admin/rette/actions.ts`, specs/56). Solo un profilo
  `admin` può accedervi (`requireAdmin`, come le altre pagine admin).
- Ogni riga di mese ha l'ancora `id="mese-AAAA-MM"`: il link "Verifica" di
  "Rette" apre `/admin/pagamenti-bambino?bambino=<id>&anno=<anno di inizio>#mese-AAAA-MM`.
- Nota per riga: colonna `nota_pagamento` di `comunicazioni_retta`
  (`supabase/migrations/0073_nota_pagamento_comunicazioni_retta.sql`), testo,
  vuota di default, massimo 500 caratteri (CHECK nel database e controllo
  nell'azione `salvaNotaPagamento`, `lib/pagamentiBambino.ts`). Si scrive
  solo su un mese già comunicato, con "Salva" per riga e conferma visibile.
  Una nota svuotata cancella il testo (diventa vuota), nessuno storico:
  vale l'ultimo testo. È separata da `bonifico_nota` (specs/59), che
  l'azione non tocca mai. È privata: la legge e la scrive solo l'admin (RLS
  già admin-only su `comunicazioni_retta`, nessuna policy o GRANT nuovi) e non
  compare mai nell'email ai genitori né nel PDF della retta. "Annulla
  invio" (specs/56) cancella la riga e quindi anche la nota.
- Bambino e anno scolastico sono nella query string (`?bambino=<id>&anno=
  <anno di inizio>`, es. `anno=2026` per il 2026/2027): la pagina è
  condivisibile e funziona senza JavaScript (il selettore è un normale
  form GET). Un `bambino` non valido o inesistente equivale a nessun
  bambino scelto; un `anno` mancante o non valido equivale all'anno
  scolastico di riferimento.
- L'anno scolastico di riferimento è quello che contiene il mese corrente
  (fuso Europe/Rome): da settembre a dicembre è l'anno che inizia quel
  settembre, da gennaio ad agosto è quello iniziato il settembre
  precedente (a luglio e agosto resta quindi l'anno appena concluso).
  Non dipende da quale anno è attivo (specs/65). Oltre l'anno di riferimento si
  può andare solo a quello successivo, e solo se esiste già in "Sezioni e
  bambini"; indietro sì (il limite è l'anno 2000, per scartare valori assurdi).
- I mesi mostrati sono sempre dieci: settembre → giugno (luglio e agosto
  non hanno retta).
- L'importo richiesto di un mese è letto da `comunicazioni_retta` (stesso
  log da cui la tabella "Rette" mostra le comunicazioni passate, specs/56)
  e non viene mai ricalcolato dai costi del bambino: coincide con quanto
  inviato nella mail, anche se in seguito il bambino cambia costi, finché
  l'admin non lo corregge con "Modifica importi". Le voci
  sono quelle della comunicazione (specs/56): retta mensile, marca da
  bollo, costo pasti, conguaglio pasti, pre-asilo, post-asilo, gettoni
  pre-asilo e post-asilo (importo e numero, #400), costi extra
  (con nota), credito/debito (con nota, specs/58). Il totale di una
  comunicazione è quello registrato (`totale`).
- Sono visibili anche i bambini non più attivi (lo storico dei pagamenti
  resta consultabile).
- "Modifica importi" (issue #421) cambia sul posto la riga di
  `comunicazioni_retta`: voci, note di costi extra e credito/debito e totale.
  Non cambia mai `inviata_il`, `inviata_da`, `email_destinatario`, il
  numero dei gettoni e le colonne del bonifico. Il totale è sempre la somma
  delle dieci voci (la stessa di `calcolaRiepilogoRetta`), ricalcolata dal
  server: quello mostrato mentre si scrive è solo un'anteprima.
- Voci: non negative, salvo conguaglio pasti e credito/debito; due decimali;
  entro i limiti delle colonne (`numeric(8, 2)` per i gettoni). Il totale può
  risultare negativo (un credito grande). Motivo obbligatorio, non vuoto dopo
  aver tolto gli spazi.
- Nuova tabella `modifiche_comunicazioni_retta`, solo in aggiunta: riferimento
  alla comunicazione (`on delete cascade`, così "Annulla invio" cancella anche
  lo storico), valori prima e dopo, motivo, chi e quando (con il nome scritto
  per esteso, come `inviata_da_nome`). RLS: solo l'admin legge; nessuna policy
  né privilegio di update o delete. `GRANT` minimi nella stessa migration.
- Modifica e riga di storico si scrivono nella stessa transazione, con una
  funzione del DB riservata all'admin, che rifiuta anche la modifica se
  `bonifico_stato` non è `in_attesa`: il controllo vale nel momento della
  scrittura, non solo quando si è aperta la pagina. Niente blocco per due
  modifiche contemporanee: vince l'ultima e lo storico le mostra entrambe.
- Il totale della mail è il totale "prima" della modifica più vecchia.
- Tabella (PAG-24, PAG-25): colonne "Mese", le dieci voci, "Totale", "Stato"
  e "Azioni". Lo "Stato" è calcolato da `statoPagamento` (`lib/pagamentiBambino.ts`)
  a partire da `inviata_il`, `modificata_il`, `bonifico_stato` e
  `nota_pagamento`: la comunicazione ("Inviata il …" o, se modificata,
  "Modificata il …", con la data dell'ultima modifica) e il bonifico ("Da
  verificare", "Pagato", "Pagato, importo diverso"), più "Nota" se c'è una
  nota privata. Le note delle voci si fermano a due righe (testo intero
  nell'attributo `title`).
- "Gestisci" (PAG-26) apre una finestra (`components/ui/finestra.tsx`) che
  raccoglie `ModificaImporti`, `StoricoModifiche`, l'annullo dell'invio,
  `VerificaBonifico` e `NotaPagamento`. Le finestre "Modifica importi" e
  "Importo diverso" si aprono sopra a questa; chiudendole, "Gestisci" resta
  aperta. Se l'indirizzo punta alla riga di un mese comunicato
  (`#mese-AAAA-MM`, il link "Verifica" di "Rette"), la sua finestra si apre da
  sola al caricamento.
- "Annulla invio" dalla finestra (PAG-27) è la stessa azione di "Rette"
  (`annullaComunicazioneRetta`, specs/56), con le stesse condizioni: solo
  per il mese corrente e con il bonifico "da verificare". Il server le
  ricontrolla entrambe: una richiesta per un mese passato o con il bonifico
  verificato non cambia nulla. Prima di annullare chiede conferma. Dopo
  l'annullo aggiorna sia "Rette" sia "Pagamenti bambino".
- Quota di iscrizione (issue #441): nuova tabella `quote_iscrizione`, una
  riga per bambino e anno scolastico (anno di inizio, es. 2026), con vincolo di
  unicità `(bambino_id, anno_inizio)`. Colonne: `stato` (`in_attesa` /
  `corretto` / `importo_diverso`, default `in_attesa`), `importo_atteso`
  (`numeric(6,2)`, nullo finché in attesa, salvato a ogni registrazione col
  prezzo di quel momento e azzerato da "Annulla verifica"), `importo_ricevuto`,
  `nota_bonifico` (obbligatoria con "importo diverso"), `nota` privata
  (max 500 caratteri, come PAG-21, non toccata da "Annulla verifica"),
  `registrata_da`, `registrata_da_nome` (nome scritto per esteso, come
  `inviata_da_nome`), `registrata_il`, `created_at`, `updated_at`. La riga si
  crea alla prima azione (registrazione o nota) con un'unica scrittura
  atomica; "Da verificare" è anche l'assenza di riga. Nessuna cancellazione:
  "Annulla verifica" riporta la riga a `in_attesa`. RLS e GRANT nella stessa
  migration, solo admin (`select`, `insert`, `update`; nessun privilegio per
  anon, maestra, assistente, genitore, né `delete`); test pgTAP (ISC-22,
  specs/59). Il cron e le funzioni di sola lettura di altri ruoli non la
  leggono. Verificare in implementazione la regola di cancellazione quando
  si elimina un bambino, in coerenza con le altre tabelle dei pagamenti.
- Quando una quota "conta" per un bambino e un anno (`lib/` puro, con test
  unit): è mostrata se esiste una registrazione, oppure se il prezzo attuale è
  maggiore di 0 e vale uno di questi casi: l'anno è quello di riferimento, non
  è concluso e il bambino è attivo; oppure l'anno è il successivo, già creato,
  e il bambino vi è iscritto (ISC-13, ANN-15). È
  "pagata" se lo stato è `corretto` o `importo_diverso`. Importo da mostrare e
  da sommare: l'importo atteso salvato se pagata, altrimenti il prezzo
  attuale (ISC-11, ISC-12, ISC-15). Il totale mensile e la mail non la usano mai.
- Le azioni della quota (`registraQuotaIscrizione...` e simili) vivono in
  `app/admin/pagamenti-bambino/actions.ts`, ognuna con `requireAdmin`, e usano
  la sessione dell'admin (mai chiavi di servizio). L'anno scolastico di una
  quota è quello della pagina (`anno` nell'indirizzo); il server rifiuta anni
  non validi con le stesse regole di `annoScolasticoRichiesto`.
- Il testo introduttivo della pagina non dice più "sola lettura".
- "Rette" resta raggiungibile da `/admin/rette` e da "Pagamenti › Rette";
  "Pagamenti" non ha una pagina propria, è solo l'intestazione del gruppo
  (`lib/navigazione.ts`).
- Fuori scope: reinviare da qui la stessa mail (il nuovo invio, dopo l'annullo,
  si fa da "Rette"), stimare l'importo di un mese non ancora comunicato (compreso
  il mese corrente, per cui l'anteprima resta in "Rette"), esportazioni, vista aggregata di tutti i bambini, mail
  di rettifica alla famiglia, modificare il numero dei gettoni, creare da qui
  la retta di un mese non comunicato, ricalcolare a catena gli altri mesi.
  note su mesi non comunicati, storico delle modifiche della nota.
