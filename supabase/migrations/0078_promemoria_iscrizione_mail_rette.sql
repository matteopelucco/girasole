-- Girasole — promemoria della quota di iscrizione nella mail delle rette
-- (specs/56 ISC-23..ISC-31; issue #442). Applicazione: in test con
-- `supabase db push --remote=<ref-test>`; in produzione solo Matteo, a mano,
-- con `--remote=<ref>` esplicito e PRIMA con `--dry-run` (mai SQL Editor, mai
-- automazioni). Non incollare questo file nel SQL Editor.
--
-- Ordine di rilascio: dopo la 0077 (#441).
--
-- Cosa fa:
--   1) `comunicazioni_retta`: due colonne nuove che dicono cosa è stato
--      comunicato: se la mail conteneva il promemoria della quota e con quale
--      importo. Le rette già inviate restano "non incluso", senza importo.
--   2) `impostazioni_email_retta`: colonna del testo del promemoria (col testo
--      predefinito di ISC-23, sia come valore predefinito sia nella riga già
--      salvata).
--   3) Modello email salvato (`corpo`): aggiunge `{{promemoria_iscrizione}}` su
--      una propria riga, con una riga vuota prima, subito dopo la riga del
--      totale (in fondo al corpo se la riga del totale manca). Idempotente:
--      non aggiunge nulla se il segnaposto c'è già.
--   4) Modello predefinito (valore predefinito della colonna `corpo`): stesso
--      testo con il segnaposto in più.
--
-- GRANT: nessuno nuovo. `comunicazioni_retta` ha già select e insert a livello
-- di tabella per authenticated (0036), quindi le colonne nuove si scrivono
-- all'inserimento del log. L'UPDATE resta limitato alle colonne di 0075 e NON
-- comprende le nuove: il dato comunicato non si falsifica (ISC-29). Nessuna
-- policy nuova (tabelle già solo admin).

alter table public.comunicazioni_retta
  add column promemoria_iscrizione_incluso boolean not null default false,
  add column importo_iscrizione_promemoria numeric(6, 2),
  add constraint comunicazioni_retta_promemoria_iscrizione_check check (
    (promemoria_iscrizione_incluso
      and importo_iscrizione_promemoria is not null
      and importo_iscrizione_promemoria between 0 and 9999.99)
    or (not promemoria_iscrizione_incluso and importo_iscrizione_promemoria is null)
  );

alter table public.impostazioni_email_retta
  add column testo_promemoria_iscrizione text not null
    default 'Promemoria iscrizione {{anno_scolastico}}: la quota di iscrizione di € {{importo_iscrizione}} (comprensiva di marca da bollo) non risulta ancora pagata. Va versata con un bonifico singolo, non cumulato con altre rette o pagamenti. Se hai già pagato, ignora questo messaggio.';

-- Modello salvato: dopo la riga del totale (flag 'n': ^ e $ valgono per riga).
update public.impostazioni_email_retta
   set corpo = regexp_replace(
         corpo,
         '^(.*\{\{totale\}\}.*)$',
         '\1' || chr(10) || chr(10) || '{{promemoria_iscrizione}}',
         'n')
 where corpo not like '%{{promemoria_iscrizione}}%'
   and corpo like '%{{totale}}%';

-- Senza riga del totale: in fondo, dopo una riga vuota.
update public.impostazioni_email_retta
   set corpo = corpo || chr(10) || chr(10) || '{{promemoria_iscrizione}}'
 where corpo not like '%{{promemoria_iscrizione}}%';

-- Modello predefinito.
alter table public.impostazioni_email_retta
  alter column corpo set default 'Gentile famiglia,

di seguito il riepilogo della retta di {{mese}} per {{nome}} {{cognome}}:

- Retta mensile: € {{retta_mensile}}
- Costo pasti (stima mese corrente): € {{costo_pasti}}
- Conguaglio pasti (mese precedente): € {{conguaglio_pasti}}
- Gettoni pre-asilo (mese precedente): € {{gettoni_pre_asilo}}
- Gettoni post-asilo (mese precedente): € {{gettoni_post_asilo}}
- Servizio pre-asilo: € {{costo_pre_asilo}}
- Servizio post-asilo: € {{costo_post_asilo}}
- Costi extra: € {{costi_extra}}

Totale da versare: € {{totale}}

{{promemoria_iscrizione}}

Vi ringraziamo per la collaborazione.

Asilo Sartorio';
