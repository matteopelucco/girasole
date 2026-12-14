-- Girasole — test pgTAP su elenco_bambini_pasto_asilo(date),
-- modello_email_rojac_notifica() e sul registro
-- public.invii_mail_giornaliera_rojac (specs/16 - comunicazione-pasti-rojac.md,
-- specs/03 - utenti-e-ruoli.md, issue #457; migration 0080).
--
-- Comportamento fissato:
--   * elenco_bambini_pasto_asilo: security definer, search_path vuoto, stable,
--     EXECUTE a authenticated e non ad anon; ammessi admin (qualunque data) e
--     maestra (solo oggi_roma()); assistente, genitore, anonimo e la maestra
--     su un'altra data respinti con SQLSTATE 42501 (mai un elenco vuoto);
--     elenco dell'intero asilo (anche sezioni non assegnate alla maestra),
--     solo bambini attivi con pasto "si", con classe e nota;
--   * modello_email_rojac_notifica: solo admin e maestra;
--   * invii_mail_giornaliera_rojac: RLS attiva; SELECT per admin e maestra;
--     INSERT per admin (qualunque data) e maestra (solo oggi), sempre a proprio
--     nome; una riga per data; esito tra i quattro valori; nessun UPDATE/DELETE
--     per nessuno; nessun privilegio per anon e service_role.
--
-- Fixture su una data fissa feriale (2030-03-12) e su oggi_roma() (per la
-- maestra, dove gli elenchi sono filtrati sui soli bambini di fixture).
-- Tutto dentro una transazione chiusa da `rollback`. Dati fittizi
-- (email @example.test). Si esegue con `supabase test db` (in CI: job `e2e`,
-- dopo il reset del DB di test). Mai sulla produzione.

begin;

-- ---------------------------------------------------------------------
-- Diagnostica (visibile nel log di `supabase test db`; non può fallire)
-- ---------------------------------------------------------------------
create function pg_temp.diag(p_label text) returns void
language plpgsql as $$
declare
  v_schema text;
  v_funcs text;
begin
  select n.nspname into v_schema
    from pg_extension e join pg_namespace n on n.oid = e.extnamespace
   where e.extname = 'pgtap';
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ')
    into v_funcs
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname = 'plan';
  raise notice 'DIAG[%] current_user=% session_user=% search_path=% pgtap_schema=% usage_on_schema=% member_of_postgres=% plan_funcs=%',
    p_label, current_user, session_user, current_setting('search_path'), v_schema,
    case when v_schema is null then null else has_schema_privilege(current_user, v_schema, 'usage')::text end,
    pg_has_role(current_user, 'postgres', 'member'), v_funcs;
exception when others then
  raise notice 'DIAG[%] fallita: % (%)', p_label, sqlerrm, sqlstate;
end;
$$;

select pg_temp.diag('iniziale');

-- No-op se pgTAP è già installato (è il caso del progetto di test);
-- altrimenti viene creato e poi annullato dal rollback finale.
create extension if not exists pgtap with schema extensions;

-- La CLI remota si collega con un login role temporaneo che può non
-- ereditare i privilegi di `postgres`: si prova a diventare `postgres` per
-- questa sola transazione; se non è permesso si prosegue col ruolo di
-- partenza.
do $$
begin
  set local role postgres;
exception when others then
  raise notice 'set local role postgres non riuscito: % (%)', sqlerrm, sqlstate;
end;
$$;

select pg_temp.diag('dopo set role');

-- Lo schema dove pgTAP è davvero installato si legge dal catalogo (di solito
-- `extensions`) e lo si mette nel search_path solo per questa transazione.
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

select plan(43);

-- Imposta ruolo e claim come farebbe PostgREST con un JWT valido
-- (`authenticated` + `sub` letto da auth.uid()), oppure `anon` se p_uid è
-- null. Va chiamato solo dagli helper qui sotto, che poi ripristinano il
-- ruolo di partenza.
create function pg_temp.impersona(p_uid uuid) returns void
language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', p_uid, 'role', 'authenticated')::text,
      true
    );
    perform set_config('role', 'authenticated', true);
  end if;
end;
$$;

-- Esegue una query come p_uid e restituisce 'ok' oppure lo SQLSTATE
-- dell'errore.
create function pg_temp.esito_as(p_uid uuid, p_sql text) returns text
language plpgsql as $$
declare
  v_prev text := current_user;
  v_state text := 'ok';
begin
  perform pg_temp.impersona(p_uid);
  begin
    execute p_sql;
  exception when others then
    v_state := sqlstate;
  end;
  perform set_config('role', v_prev, true);
  return v_state;
end;
$$;

-- Elenco 'NN|sezione|nota' dei bambini di fixture restituiti a p_uid.
create function pg_temp.elenco_as(p_uid uuid, p_data date) returns text[]
language plpgsql as $$
declare
  v_prev text := current_user;
  v_r text[];
begin
  perform pg_temp.impersona(p_uid);
  select coalesce(array_agg(
           format('%s|%s|%s', right(e.bambino_id::text, 2), coalesce(e.sezione_nome, '-'), coalesce(e.nota, '-'))
           order by e.bambino_id), '{}') into v_r
    from public.elenco_bambini_pasto_asilo(p_data) e
   where e.bambino_id::text like 'c0000000-0000-0000-0000-0000000000%';
  perform set_config('role', v_prev, true);
  return v_r;
end;
$$;

-- Righe del registro visibili a p_uid.
create function pg_temp.righe_as(p_uid uuid) returns int
language plpgsql as $$
declare
  v_prev text := current_user;
  v_n int;
begin
  perform pg_temp.impersona(p_uid);
  select count(*)::int into v_n from public.invii_mail_giornaliera_rojac;
  perform set_config('role', v_prev, true);
  return v_n;
end;
$$;

-- Fixture ---------------------------------------------------------------
--   admin a0..01, maestra a0..02 (S1), assistente a0..03, genitore a0..04
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'pgtap.admin@example.test', '{"ruolo":"admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'pgtap.maestra@example.test', '{"ruolo":"maestra"}'),
  ('a0000000-0000-0000-0000-000000000003', 'pgtap.assistente@example.test', '{"ruolo":"assistente"}'),
  ('a0000000-0000-0000-0000-000000000004', 'pgtap.genitore@example.test', '{"ruolo":"genitore"}');

insert into public.sezioni (id, nome) values
  ('d0000000-0000-0000-0000-000000000001', 'pgTAP S1'),
  ('d0000000-0000-0000-0000-000000000002', 'pgTAP S2');

-- B1 (S1) sì con nota, B2 (S2) sì senza nota, B3 (S2) no, B4 (S2) inattivo sì
insert into public.bambini (id, nome, cognome, sezione_id, attiva) values
  ('c0000000-0000-0000-0000-000000000001', 'PgtapUno', 'Fittizio', 'd0000000-0000-0000-0000-000000000001', true),
  ('c0000000-0000-0000-0000-000000000002', 'PgtapDue', 'Fittizio', 'd0000000-0000-0000-0000-000000000002', true),
  ('c0000000-0000-0000-0000-000000000003', 'PgtapTre', 'Fittizio', 'd0000000-0000-0000-0000-000000000002', true),
  ('c0000000-0000-0000-0000-000000000004', 'PgtapQuattro', 'Fittizio', 'd0000000-0000-0000-0000-000000000002', false);

insert into public.maestre_sezioni (maestra_id, sezione_id) values
  ('a0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001');

-- Eventuali comunicazioni residue bloccherebbero i trigger (solo in questa
-- transazione); i trigger di chiusura e quelli di pasti_comunicati
-- dipendono dal giorno e dagli altri bambini del DB di test: si
-- disattivano per questa transazione (il rollback li ripristina).
delete from public.pasti_comunicati where data in (public.oggi_roma(), date '2030-03-12', date '2030-03-13');
alter table public.pasti disable trigger pasti_blocca_se_chiuso;
alter table public.pasti_comunicati disable trigger user;

do $$
declare
  d date;
begin
  foreach d in array array[date '2030-03-12', public.oggi_roma()] loop
    insert into public.pasti (bambino_id, data, mangiato, note) values
      ('c0000000-0000-0000-0000-000000000001', d, 'si', 'senza glutine'),
      ('c0000000-0000-0000-0000-000000000002', d, 'si', null),
      ('c0000000-0000-0000-0000-000000000003', d, 'no', null),
      ('c0000000-0000-0000-0000-000000000004', d, 'si', 'inattivo');
  end loop;
end;
$$;

insert into public.pasti_comunicati (data, numero_pasti, comunicato_da, comunicato_da_nome) values
  (date '2030-03-12', 2, 'a0000000-0000-0000-0000-000000000001', 'pgTAP Admin'),
  (date '2030-03-13', 0, 'a0000000-0000-0000-0000-000000000001', 'pgTAP Admin'),
  (public.oggi_roma(), 2, 'a0000000-0000-0000-0000-000000000001', 'pgTAP Admin');

-- Proprietà di sicurezza delle funzioni (9) --------------------------------
select ok((select p.prosecdef from pg_proc p where p.oid = 'public.elenco_bambini_pasto_asilo(date)'::regprocedure),
  'elenco_bambini_pasto_asilo: security definer');
select ok((select p.prosecdef from pg_proc p where p.oid = 'public.modello_email_rojac_notifica()'::regprocedure),
  'modello_email_rojac_notifica: security definer');
select ok((select coalesce(p.proconfig, '{}') @> array['search_path=""'] from pg_proc p
    where p.oid = 'public.elenco_bambini_pasto_asilo(date)'::regprocedure),
  'elenco_bambini_pasto_asilo: search_path fisso e vuoto');
select ok((select coalesce(p.proconfig, '{}') @> array['search_path=""'] from pg_proc p
    where p.oid = 'public.modello_email_rojac_notifica()'::regprocedure),
  'modello_email_rojac_notifica: search_path fisso e vuoto');
select is((select p.provolatile::text from pg_proc p where p.oid = 'public.elenco_bambini_pasto_asilo(date)'::regprocedure),
  's', 'elenco_bambini_pasto_asilo: stable (sola lettura)');
select ok(not has_function_privilege('anon', 'public.elenco_bambini_pasto_asilo(date)', 'execute'),
  'elenco_bambini_pasto_asilo: anon non ha EXECUTE');
select ok(not has_function_privilege('anon', 'public.modello_email_rojac_notifica()', 'execute'),
  'modello_email_rojac_notifica: anon non ha EXECUTE');
select ok(has_function_privilege('authenticated', 'public.elenco_bambini_pasto_asilo(date)', 'execute'),
  'elenco_bambini_pasto_asilo: authenticated ha EXECUTE');
select ok(has_function_privilege('authenticated', 'public.modello_email_rojac_notifica()', 'execute'),
  'modello_email_rojac_notifica: authenticated ha EXECUTE');

-- Elenco e modello (11) ---------------------------------------------------------
select is(pg_temp.elenco_as('a0000000-0000-0000-0000-000000000001', date '2030-03-12'),
  array['01|pgTAP S1|senza glutine', '02|pgTAP S2|-'],
  'admin: elenco dell''asilo con classe e nota, senza il pasto "no" e senza l''inattivo');
select is(pg_temp.elenco_as('a0000000-0000-0000-0000-000000000002', public.oggi_roma()),
  array['01|pgTAP S1|senza glutine', '02|pgTAP S2|-'],
  'maestra: elenco di oggi dell''intero asilo (anche la sezione S2 non sua)');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'select * from public.elenco_bambini_pasto_asilo(date ''2030-03-12'')'), '42501',
  'maestra: una data diversa da oggi è respinta');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000003',
    'select * from public.elenco_bambini_pasto_asilo(public.oggi_roma())'), '42501',
  'assistente: respinta');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000004',
    'select * from public.elenco_bambini_pasto_asilo(public.oggi_roma())'), '42501',
  'genitore: respinto');
select is(pg_temp.esito_as(null,
    'select * from public.elenco_bambini_pasto_asilo(public.oggi_roma())'), '42501',
  'anonimo: respinto');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'select * from public.elenco_bambini_pasto_asilo(null)'), '22004',
  'admin: data nulla rifiutata');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'select * from public.modello_email_rojac_notifica()'), 'ok',
  'modello notifica: admin ammesso');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'select * from public.modello_email_rojac_notifica()'), 'ok',
  'modello notifica: maestra ammessa');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000003',
    'select * from public.modello_email_rojac_notifica()'), '42501',
  'modello notifica: assistente respinta');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000004',
    'select * from public.modello_email_rojac_notifica()'), '42501',
  'modello notifica: genitore respinto');

-- Registro: struttura e privilegi (5) ---------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.invii_mail_giornaliera_rojac'::regclass),
  'invii_mail_giornaliera_rojac: RLS attiva');
select ok(not has_table_privilege('anon', 'public.invii_mail_giornaliera_rojac', 'select, insert, update, delete'),
  'invii_mail_giornaliera_rojac: anon senza privilegi');
select ok(not has_table_privilege('service_role', 'public.invii_mail_giornaliera_rojac', 'select, insert, update, delete'),
  'invii_mail_giornaliera_rojac: service_role senza privilegi');
select ok(has_table_privilege('authenticated', 'public.invii_mail_giornaliera_rojac', 'select')
  and has_table_privilege('authenticated', 'public.invii_mail_giornaliera_rojac', 'insert'),
  'invii_mail_giornaliera_rojac: authenticated ha select e insert');
select ok(not has_table_privilege('authenticated', 'public.invii_mail_giornaliera_rojac', 'update')
  and not has_table_privilege('authenticated', 'public.invii_mail_giornaliera_rojac', 'delete'),
  'invii_mail_giornaliera_rojac: authenticated non ha update né delete');

-- Registro: scritture (14) ---------------------------------------------------
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (public.oggi_roma(), ''inviata'', ''a0000000-0000-0000-0000-000000000001'')'),
  '42501', 'maestra: non scrive a nome di un altro');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-12'', ''inviata'', ''a0000000-0000-0000-0000-000000000002'')'),
  '42501', 'maestra: non scrive su una data passata');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (public.oggi_roma(), ''inviata'', ''a0000000-0000-0000-0000-000000000002'')'),
  'ok', 'maestra: registra l''esito di oggi a proprio nome');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-12'', ''data_passata'', ''a0000000-0000-0000-0000-000000000001'')'),
  'ok', 'admin: registra l''esito di una data passata');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-12'', ''fallita'', ''a0000000-0000-0000-0000-000000000001'')'),
  '23505', 'una sola riga per comunicazione');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-13'', ''boh'', ''a0000000-0000-0000-0000-000000000001'')'),
  '23514', 'esito fuori dai quattro valori rifiutato');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-14'', ''inviata'', ''a0000000-0000-0000-0000-000000000001'')'),
  '23503', 'nessun esito senza comunicazione');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000003',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-13'', ''inviata'', ''a0000000-0000-0000-0000-000000000003'')'),
  '42501', 'assistente: non scrive');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000004',
    'insert into public.invii_mail_giornaliera_rojac (data, esito, registrato_da) values (date ''2030-03-13'', ''inviata'', ''a0000000-0000-0000-0000-000000000004'')'),
  '42501', 'genitore: non scrive');
select is(pg_temp.esito_as(null,
    'insert into public.invii_mail_giornaliera_rojac (data, esito) values (date ''2030-03-13'', ''inviata'')'),
  '42501', 'anonimo: non scrive');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'update public.invii_mail_giornaliera_rojac set esito = ''inviata'''),
  '42501', 'admin: nessun UPDATE');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000001',
    'delete from public.invii_mail_giornaliera_rojac'),
  '42501', 'admin: nessun DELETE');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'update public.invii_mail_giornaliera_rojac set esito = ''fallita'''),
  '42501', 'maestra: nessun UPDATE');
select is(pg_temp.esito_as('a0000000-0000-0000-0000-000000000002',
    'delete from public.invii_mail_giornaliera_rojac'),
  '42501', 'maestra: nessun DELETE');

-- Registro: letture (4) -------------------------------------------------------
select cmp_ok(pg_temp.righe_as('a0000000-0000-0000-0000-000000000001'), '>=', 2, 'admin: legge le righe');
select cmp_ok(pg_temp.righe_as('a0000000-0000-0000-0000-000000000002'), '>=', 2, 'maestra: legge le righe');
select is(pg_temp.righe_as('a0000000-0000-0000-0000-000000000003'), 0, 'assistente: non legge');
select is(pg_temp.righe_as('a0000000-0000-0000-0000-000000000004'), 0, 'genitore: non legge');

select * from finish();

rollback;
