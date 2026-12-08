-- Girasole — test pgTAP sul promemoria della quota di iscrizione nella mail delle rette
-- (issue #442; specs/56 - comunicazione-retta-mensile.md: ISC-23, ISC-28, ISC-29, ISC-31).
--
-- Comportamento atteso dalla migration di questa funzione (numero successivo alla 0077):
--   * `comunicazioni_retta` ha due colonne nuove:
--       promemoria_iscrizione_incluso   boolean not null default false
--       importo_iscrizione_promemoria   numeric(6,2), nullo se non incluso, non nullo e
--                                       tra 0 e 9999,99 se incluso (vincolo CHECK);
--     le righe esistenti restano "non incluso" (ISC-29);
--   * nessun nuovo GRANT: le colonne si scrivono solo all'inserimento del log (privilegio
--     di insert a livello di tabella); l'UPDATE di `authenticated` resta limitato alle colonne
--     di 0075 e NON comprende le colonne nuove: il dato comunicato non si falsifica (ISC-28,
--     ISC-29);
--   * `impostazioni_email_retta` ha la colonna `testo_promemoria_iscrizione` (text not null)
--     col testo predefinito di ISC-23, sia nel valore predefinito della colonna sia nella riga
--     salvata;
--   * il segnaposto `{{promemoria_iscrizione}}` compare UNA volta sola, su una propria riga con
--     una riga vuota prima, subito dopo la riga che contiene `{{totale}}`, nel modello salvato e
--     nel valore predefinito della colonna `corpo`; il resto del testo non cambia (ISC-31);
--   * idempotenza (ISC-31): dopo il reset ogni segnaposto compare una sola volta. Riapplicare la
--     migration, e il ramo "senza riga del totale: in fondo al corpo", non sono automatizzabili in
--     pgTAP: si controllano a mano con `--dry-run` (l'implementer li verifica sulla copia).
--
-- Si esegue con `supabase test db` subito DOPO il reset del DB di test e PRIMA degli e2e (che
-- sovrascrivono il modello salvato). Tutto in una transazione chiusa da `rollback`; dati fittizi.
-- Mai in produzione.

begin;

create extension if not exists pgtap with schema extensions;

do $$
begin
  set local role postgres;
exception when others then
  raise notice 'set local role postgres non riuscito: % (%)', sqlerrm, sqlstate;
end;
$$;

do $$
begin
  execute format(
    'set local search_path to public, %s, pg_temp',
    (select quote_ident(n.nspname)
       from pg_extension e join pg_namespace n on n.oid = e.extnamespace
      where e.extname = 'pgtap')
  );
end;
$$;

select plan(28);

-- Colonne nuove di comunicazioni_retta (ISC-28, ISC-29) ------------------------
select col_type_is('public', 'comunicazioni_retta', 'promemoria_iscrizione_incluso', 'boolean', 'promemoria_iscrizione_incluso e boolean');
select col_not_null('public', 'comunicazioni_retta', 'promemoria_iscrizione_incluso', 'promemoria_iscrizione_incluso not null');
select col_default_is('public', 'comunicazioni_retta', 'promemoria_iscrizione_incluso', 'false', 'promemoria_iscrizione_incluso default false');
select col_type_is('public', 'comunicazioni_retta', 'importo_iscrizione_promemoria', 'numeric(6,2)', 'importo_iscrizione_promemoria e numeric(6,2)');
select col_is_null('public', 'comunicazioni_retta', 'importo_iscrizione_promemoria', 'importo_iscrizione_promemoria ammette null');

-- Una comunicazione inserita senza le colonne nuove (come quelle di prima) e "non incluso" (ISC-29).
insert into public.bambini (id, nome, cognome) values
  ('c0000000-0000-0000-0000-0000000000b1', 'PgtapIscrizione', 'Fittizio');

insert into public.comunicazioni_retta
  (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
   costi_extra, totale, email_destinatario, inviata_da_nome)
values
  ('c0000000-0000-0000-0000-0000000000b1', '2099-01', 100, 0, 0, 0, 0, 0, 100,
   'pgtap.iscrizione@example.test', 'pgTAP');

select is(
  (select promemoria_iscrizione_incluso from public.comunicazioni_retta
    where bambino_id = 'c0000000-0000-0000-0000-0000000000b1' and mese = '2099-01'),
  false,
  'una comunicazione senza le colonne nuove risulta "promemoria non incluso"'
);
select is(
  (select importo_iscrizione_promemoria from public.comunicazioni_retta
    where bambino_id = 'c0000000-0000-0000-0000-0000000000b1' and mese = '2099-01'),
  null,
  'e senza importo'
);

-- Vincolo: nullo se non incluso, non nullo e tra 0 e 9999,99 se incluso.
select throws_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-02', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, null)$$,
  '23514', null, 'incluso senza importo viene rifiutato'
);
select throws_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-03', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', false, 112)$$,
  '23514', null, 'non incluso con un importo viene rifiutato'
);
select throws_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-04', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, -1)$$,
  '23514', null, 'un importo negativo viene rifiutato'
);
select throws_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-05', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, 10000)$$,
  '22003', null, 'un importo sopra 9999,99 viene rifiutato'
);
select lives_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-06', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, 112)$$,
  'incluso con 112,00 e accettato'
);
select lives_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-07', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, 9999.99)$$,
  'incluso con 9999,99 (il massimo) e accettato'
);
select lives_ok(
  $$insert into public.comunicazioni_retta
      (bambino_id, mese, retta_mensile, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo,
       costi_extra, totale, email_destinatario, inviata_da_nome, promemoria_iscrizione_incluso, importo_iscrizione_promemoria)
    values ('c0000000-0000-0000-0000-0000000000b1', '2099-08', 100, 0, 0, 0, 0, 0, 100,
            'pgtap.iscrizione@example.test', 'pgTAP', true, 0)$$,
  'incluso con 0,00 (il minimo) e accettato'
);

-- GRANT (nessuno nuovo): si scrivono solo all'inserimento, mai con un update dell'admin.
select ok(
  has_column_privilege('authenticated', 'public.comunicazioni_retta', 'promemoria_iscrizione_incluso', 'INSERT'),
  'authenticated puo scrivere promemoria_iscrizione_incluso all''inserimento del log'
);
select ok(
  has_column_privilege('authenticated', 'public.comunicazioni_retta', 'importo_iscrizione_promemoria', 'INSERT'),
  'authenticated puo scrivere importo_iscrizione_promemoria all''inserimento del log'
);
select ok(
  not has_column_privilege('authenticated', 'public.comunicazioni_retta', 'promemoria_iscrizione_incluso', 'UPDATE'),
  'authenticated NON puo modificare promemoria_iscrizione_incluso (come 0075: dato storico)'
);
select ok(
  not has_column_privilege('authenticated', 'public.comunicazioni_retta', 'importo_iscrizione_promemoria', 'UPDATE'),
  'authenticated NON puo modificare importo_iscrizione_promemoria (come 0075: dato storico)'
);

-- Testo del promemoria nel modello (ISC-23, ISC-31) ---------------------------
select col_type_is('public', 'impostazioni_email_retta', 'testo_promemoria_iscrizione', 'text', 'testo_promemoria_iscrizione e text');
select col_not_null('public', 'impostazioni_email_retta', 'testo_promemoria_iscrizione', 'testo_promemoria_iscrizione not null');
select is(
  (select testo_promemoria_iscrizione from public.impostazioni_email_retta where id),
  'Promemoria iscrizione {{anno_scolastico}}: la quota di iscrizione di € {{importo_iscrizione}} (comprensiva di marca da bollo) non risulta ancora pagata. Va versata con un bonifico singolo, non cumulato con altre rette o pagamenti. Se hai già pagato, ignora questo messaggio.',
  'modello salvato: testo predefinito del promemoria'
);
select ok(
  (select column_default like '%bonifico singolo, non cumulato con altre rette o pagamenti%'
      and column_default like '%{{anno_scolastico}}%'
      and column_default like '%{{importo_iscrizione}}%'
     from information_schema.columns
    where table_schema = 'public' and table_name = 'impostazioni_email_retta' and column_name = 'testo_promemoria_iscrizione'),
  'valore predefinito della colonna: stesso testo predefinito'
);

-- Segnaposto nel corpo salvato e predefinito (ISC-31) ----------------------------
select is(
  (select (length(corpo) - length(replace(corpo, '{{promemoria_iscrizione}}', ''))) / length('{{promemoria_iscrizione}}')
     from public.impostazioni_email_retta where id),
  1,
  'modello salvato: {{promemoria_iscrizione}} compare una sola volta'
);
select ok(
  (select corpo ~ E'\\{\\{totale\\}\\}[^\\n]*\\n\\n\\{\\{promemoria_iscrizione\\}\\}\\n'
     from public.impostazioni_email_retta where id),
  'modello salvato: segnaposto su una propria riga, con una riga vuota prima, subito dopo la riga del totale'
);
select is(
  (select replace(corpo, E'\n\n{{promemoria_iscrizione}}', '') from public.impostazioni_email_retta where id),
  'Gentile famiglia,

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

Vi ringraziamo per la collaborazione.

Asilo Sartorio',
  'modello salvato: il resto del testo non cambia'
);
select is(
  (select (length(column_default) - length(replace(column_default, '{{promemoria_iscrizione}}', ''))) / length('{{promemoria_iscrizione}}')
     from information_schema.columns
    where table_schema = 'public' and table_name = 'impostazioni_email_retta' and column_name = 'corpo'),
  1,
  'modello predefinito: {{promemoria_iscrizione}} compare una sola volta'
);
select ok(
  (select column_default ~ E'\\{\\{totale\\}\\}[^\\n]*\\n\\n\\{\\{promemoria_iscrizione\\}\\}\\n'
     from information_schema.columns
    where table_schema = 'public' and table_name = 'impostazioni_email_retta' and column_name = 'corpo'),
  'modello predefinito: segnaposto su una propria riga, con una riga vuota prima, subito dopo la riga del totale'
);
select is(
  (select replace(column_default, E'\n\n{{promemoria_iscrizione}}', '')
     from information_schema.columns
    where table_schema = 'public' and table_name = 'impostazioni_email_retta' and column_name = 'corpo'),
  quote_literal('Gentile famiglia,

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

Vi ringraziamo per la collaborazione.

Asilo Sartorio') || '::text',
  'modello predefinito: il resto del testo non cambia'
);

select * from finish();

rollback;
