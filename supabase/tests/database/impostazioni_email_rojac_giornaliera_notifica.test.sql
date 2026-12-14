-- Girasole — test pgTAP su public.impostazioni_email_rojac_giornaliera,
-- public.impostazioni_email_rojac_notifica e sulla funzione
-- public.modello_email_rojac_giornaliero() (specs/61, issue #456).
--
-- Comportamento fissato (migration 0079): due tabelle a riga singola, "solo
-- admin" in lettura e UPDATE; nessun INSERT né DELETE per authenticated,
-- nessun accesso per anon. La maestra legge il solo modello giornaliero
-- (oggetto e corpo) tramite funzione `security definer`; assistente,
-- genitore e anonimo sono respinti con 42501 (mai un insieme vuoto).
--
-- Tutto dentro una transazione chiusa da `rollback`. Dati fittizi
-- (email @example.test). Si esegue con `supabase test db` (in CI: job
-- `e2e`, dopo il reset del DB di test). Mai sulla produzione.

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

-- La CLI remota si collega con un login role temporaneo (cli_login_postgres)
-- che può non ereditare i privilegi di `postgres` (es. USAGE sullo schema
-- delle estensioni): in tal caso plan() "non esiste". Si prova a diventare
-- `postgres` (stesso ruolo che fa girare le migration) per questa sola
-- transazione; se non è permesso si prosegue col ruolo di partenza.
do $$
begin
  set local role postgres;
exception when others then
  raise notice 'set local role postgres non riuscito: % (%)', sqlerrm, sqlstate;
end;
$$;

select pg_temp.diag('dopo set role');

-- La connessione di pg_prove NON ha lo schema delle estensioni nel
-- search_path, quindi plan()/is()/finish() non si risolvono ("function
-- plan(integer) does not exist"). Lo schema dove pgTAP è davvero installato
-- si legge dal catalogo (di solito `extensions`) e lo si mette nel
-- search_path solo per questa transazione.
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

select plan(48);

-- Helper (temporanei: spariscono con la transazione) ----------------------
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

-- Oggetto del modello visibile a p_uid ('' se non legge nulla; un
-- "permission denied" conta come nessuna riga).
create function pg_temp.oggetto_as(p_uid uuid, p_tab text) returns text
language plpgsql as $$
declare
  v_prev text := current_user;
  v_oggetto text;
begin
  perform pg_temp.impersona(p_uid);
  begin
    execute format('select oggetto from public.%I', p_tab) into v_oggetto;
  exception when insufficient_privilege then
    v_oggetto := null;
  end;
  perform set_config('role', v_prev, true);
  return coalesce(v_oggetto, '');
end;
$$;

-- Esegue uno statement di scrittura come p_uid e restituisce lo SQLSTATE
-- dell'errore ('ok' se non ne ha dati; un UPDATE bloccato dalla RLS non dà
-- errore ma tocca zero righe).
create function pg_temp.write_as(p_uid uuid, p_sql text) returns text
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


-- Chiama la funzione come p_uid: restituisce l'oggetto, oppure lo SQLSTATE
-- dell'errore (mai un valore vuoto per un rifiuto).
create function pg_temp.funzione_as(p_uid uuid) returns text
language plpgsql as $$
declare
  v_prev text := current_user;
  v_out text;
begin
  perform pg_temp.impersona(p_uid);
  begin
    select oggetto into v_out from public.modello_email_rojac_giornaliero();
  exception when others then
    v_out := 'ERR:' || sqlstate;
  end;
  perform set_config('role', v_prev, true);
  return v_out;
end;
$$;

-- Fixture ------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'pgtap.admin@example.test', '{"ruolo":"admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'pgtap.maestra@example.test', '{"ruolo":"maestra"}'),
  ('a0000000-0000-0000-0000-000000000003', 'pgtap.assistente@example.test', '{"ruolo":"assistente"}'),
  ('a0000000-0000-0000-0000-000000000004', 'pgtap.genitore@example.test', '{"ruolo":"genitore"}');

update public.impostazioni_email_rojac_giornaliera set oggetto = 'pgTAP giornaliero base', corpo = 'pgTAP corpo giornaliero';
update public.impostazioni_email_rojac_notifica set oggetto = 'pgTAP notifica base';

-- impostazioni_email_rojac_giornaliera -----------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.impostazioni_email_rojac_giornaliera'::regclass),
  'impostazioni_email_rojac_giornaliera: RLS attiva'
);
select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public' and tablename = 'impostazioni_email_rojac_giornaliera'),
  2,
  'impostazioni_email_rojac_giornaliera: esattamente 2 policy (select e update admin)'
);
select ok(not has_table_privilege('anon', 'public.impostazioni_email_rojac_giornaliera', 'SELECT'), 'impostazioni_email_rojac_giornaliera: anon senza SELECT');
select ok(not has_table_privilege('anon', 'public.impostazioni_email_rojac_giornaliera', 'UPDATE'), 'impostazioni_email_rojac_giornaliera: anon senza UPDATE');
select ok(has_table_privilege('authenticated', 'public.impostazioni_email_rojac_giornaliera', 'SELECT'), 'impostazioni_email_rojac_giornaliera: authenticated ha SELECT');
select ok(has_table_privilege('authenticated', 'public.impostazioni_email_rojac_giornaliera', 'UPDATE'), 'impostazioni_email_rojac_giornaliera: authenticated ha UPDATE');
select ok(not has_table_privilege('authenticated', 'public.impostazioni_email_rojac_giornaliera', 'INSERT'), 'impostazioni_email_rojac_giornaliera: nessun INSERT');
select ok(not has_table_privilege('authenticated', 'public.impostazioni_email_rojac_giornaliera', 'DELETE'), 'impostazioni_email_rojac_giornaliera: nessun DELETE');
select is((select count(*)::int from public.impostazioni_email_rojac_giornaliera), 1, 'impostazioni_email_rojac_giornaliera: una sola riga seminata');

select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000001', 'impostazioni_email_rojac_giornaliera'), 'pgTAP giornaliero base', 'impostazioni_email_rojac_giornaliera: admin legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000002', 'impostazioni_email_rojac_giornaliera'), '', 'impostazioni_email_rojac_giornaliera: maestra non legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000003', 'impostazioni_email_rojac_giornaliera'), '', 'impostazioni_email_rojac_giornaliera: assistente non legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000004', 'impostazioni_email_rojac_giornaliera'), '', 'impostazioni_email_rojac_giornaliera: genitore non legge');
select is(pg_temp.oggetto_as(null, 'impostazioni_email_rojac_giornaliera'), '', 'impostazioni_email_rojac_giornaliera: anonimo non legge');

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
    $q$update public.impostazioni_email_rojac_giornaliera set oggetto = 'manomesso maestra'$q$),
  'ok', 'impostazioni_email_rojac_giornaliera: UPDATE della maestra bloccato dalla RLS (zero righe)');
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
    $q$update public.impostazioni_email_rojac_giornaliera set oggetto = 'manomesso genitore'$q$),
  'ok', 'impostazioni_email_rojac_giornaliera: UPDATE del genitore bloccato dalla RLS (zero righe)');
select is((select oggetto from public.impostazioni_email_rojac_giornaliera), 'pgTAP giornaliero base', 'impostazioni_email_rojac_giornaliera: invariato dopo i tentativi');
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$update public.impostazioni_email_rojac_giornaliera set oggetto = 'admin modifica'$q$),
  'ok', 'impostazioni_email_rojac_giornaliera: UPDATE dell''admin consentito');
select is((select oggetto from public.impostazioni_email_rojac_giornaliera), 'admin modifica', 'impostazioni_email_rojac_giornaliera: cambiato dall''admin');
select isnt(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.impostazioni_email_rojac_giornaliera (id) values (false)$q$),
  'ok', 'impostazioni_email_rojac_giornaliera: nessun INSERT nemmeno per l''admin');

-- impostazioni_email_rojac_notifica -----------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.impostazioni_email_rojac_notifica'::regclass),
  'impostazioni_email_rojac_notifica: RLS attiva'
);
select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public' and tablename = 'impostazioni_email_rojac_notifica'),
  2,
  'impostazioni_email_rojac_notifica: esattamente 2 policy (select e update admin)'
);
select ok(not has_table_privilege('anon', 'public.impostazioni_email_rojac_notifica', 'SELECT'), 'impostazioni_email_rojac_notifica: anon senza SELECT');
select ok(not has_table_privilege('anon', 'public.impostazioni_email_rojac_notifica', 'UPDATE'), 'impostazioni_email_rojac_notifica: anon senza UPDATE');
select ok(has_table_privilege('authenticated', 'public.impostazioni_email_rojac_notifica', 'SELECT'), 'impostazioni_email_rojac_notifica: authenticated ha SELECT');
select ok(has_table_privilege('authenticated', 'public.impostazioni_email_rojac_notifica', 'UPDATE'), 'impostazioni_email_rojac_notifica: authenticated ha UPDATE');
select ok(not has_table_privilege('authenticated', 'public.impostazioni_email_rojac_notifica', 'INSERT'), 'impostazioni_email_rojac_notifica: nessun INSERT');
select ok(not has_table_privilege('authenticated', 'public.impostazioni_email_rojac_notifica', 'DELETE'), 'impostazioni_email_rojac_notifica: nessun DELETE');
select is((select count(*)::int from public.impostazioni_email_rojac_notifica), 1, 'impostazioni_email_rojac_notifica: una sola riga seminata');

select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000001', 'impostazioni_email_rojac_notifica'), 'pgTAP notifica base', 'impostazioni_email_rojac_notifica: admin legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000002', 'impostazioni_email_rojac_notifica'), '', 'impostazioni_email_rojac_notifica: maestra non legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000003', 'impostazioni_email_rojac_notifica'), '', 'impostazioni_email_rojac_notifica: assistente non legge');
select is(pg_temp.oggetto_as('a0000000-0000-0000-0000-000000000004', 'impostazioni_email_rojac_notifica'), '', 'impostazioni_email_rojac_notifica: genitore non legge');
select is(pg_temp.oggetto_as(null, 'impostazioni_email_rojac_notifica'), '', 'impostazioni_email_rojac_notifica: anonimo non legge');

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
    $q$update public.impostazioni_email_rojac_notifica set oggetto = 'manomesso maestra'$q$),
  'ok', 'impostazioni_email_rojac_notifica: UPDATE della maestra bloccato dalla RLS (zero righe)');
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
    $q$update public.impostazioni_email_rojac_notifica set oggetto = 'manomesso genitore'$q$),
  'ok', 'impostazioni_email_rojac_notifica: UPDATE del genitore bloccato dalla RLS (zero righe)');
select is((select oggetto from public.impostazioni_email_rojac_notifica), 'pgTAP notifica base', 'impostazioni_email_rojac_notifica: invariato dopo i tentativi');
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$update public.impostazioni_email_rojac_notifica set oggetto = 'admin modifica'$q$),
  'ok', 'impostazioni_email_rojac_notifica: UPDATE dell''admin consentito');
select is((select oggetto from public.impostazioni_email_rojac_notifica), 'admin modifica', 'impostazioni_email_rojac_notifica: cambiato dall''admin');
select isnt(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.impostazioni_email_rojac_notifica (id) values (false)$q$),
  'ok', 'impostazioni_email_rojac_notifica: nessun INSERT nemmeno per l''admin');

-- Funzione modello_email_rojac_giornaliero ----------------------------------
select ok(has_function_privilege('authenticated', 'public.modello_email_rojac_giornaliero()', 'EXECUTE'),
  'funzione: authenticated può eseguire');
select ok(not has_function_privilege('anon', 'public.modello_email_rojac_giornaliero()', 'EXECUTE'),
  'funzione: anon non può eseguire');
select is(
  (select array_agg(a.attname::text order by a.attnum)
     from pg_proc p, unnest(p.proargnames) with ordinality as a(attname, attnum)
    where p.oid = 'public.modello_email_rojac_giornaliero()'::regprocedure),
  array['oggetto', 'corpo'],
  'funzione: restituisce solo oggetto e corpo'
);
select is(pg_temp.funzione_as('a0000000-0000-0000-0000-000000000002'), 'admin modifica',
  'funzione: la maestra legge il modello giornaliero');
select is(pg_temp.funzione_as('a0000000-0000-0000-0000-000000000001'), 'admin modifica',
  'funzione: l''admin legge il modello giornaliero');
select is(pg_temp.funzione_as('a0000000-0000-0000-0000-000000000003'), 'ERR:42501',
  'funzione: l''assistente è respinta con 42501');
select is(pg_temp.funzione_as('a0000000-0000-0000-0000-000000000004'), 'ERR:42501',
  'funzione: il genitore è respinto con 42501');
select is(pg_temp.funzione_as(null), 'ERR:42501', 'funzione: l''anonimo è respinto (42501)');
select * from finish();

rollback;
