-- Girasole — test pgTAP sulla tabella `quote_iscrizione` (quota di iscrizione
-- annuale per bambino; issue #441; specs/59 - verifica-bonifico-retta.md,
-- scenari ISC-21 e ISC-22; specs/60 - pagamenti-bambino.md, "Regole").
--
-- Comportamento che la migration della tabella deve fissare:
--   * una riga per bambino e anno scolastico: vincolo di unicità
--     `(bambino_id, anno_inizio)` (ISC-21);
--   * `stato` in ('in_attesa', 'corretto', 'importo_diverso'), default
--     'in_attesa'; `importo_atteso` numeric(6,2); `nota` privata al massimo
--     500 caratteri (CHECK, come PAG-21);
--   * RLS attiva con policy solo admin per select, insert e update; nessuna
--     policy di delete;
--   * GRANT minimi (ISC-22): `authenticated` select, insert, update; nessun
--     privilegio per anon, service_role e nessuno per delete;
--   * maestra, assistente, genitore e anonimo non leggono né scrivono nulla;
--   * `bambino_id` con `on delete cascade` (come le altre tabelle dei
--     pagamenti): eliminando il bambino spariscono le sue quote.
--
-- Tutto dentro una transazione chiusa da `rollback`. Dati fittizi. Si esegue
-- con `supabase test db`. Mai sulla produzione.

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

select plan(46);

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

-- Esegue uno statement come p_uid e restituisce lo SQLSTATE dell'errore
-- ('ok' se non ne ha dati; UPDATE/DELETE bloccati dalla sola RLS non danno
-- errore ma zero righe).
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

-- Numero di quote visibili a p_uid (un "permission denied" conta come zero).
create function pg_temp.quote_visibili_as(p_uid uuid) returns integer
language plpgsql as $$
declare
  v_prev text := current_user;
  v_n integer;
begin
  perform pg_temp.impersona(p_uid);
  begin
    select count(*)::integer into v_n from public.quote_iscrizione;
  exception when insufficient_privilege then
    v_n := 0;
  end;
  perform set_config('role', v_prev, true);
  return v_n;
end;
$$;

-- Fixture ------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'pgtap.admin@example.test', '{"ruolo":"admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'pgtap.maestra@example.test', '{"ruolo":"maestra"}'),
  ('a0000000-0000-0000-0000-000000000003', 'pgtap.assistente@example.test', '{"ruolo":"assistente"}'),
  ('a0000000-0000-0000-0000-000000000004', 'pgtap.genitore@example.test', '{"ruolo":"genitore"}');

insert into public.sezioni (id, nome) values
  ('d0000000-0000-0000-0000-000000000001', 'pgTAP S1');

insert into public.bambini (id, nome, cognome, sezione_id) values
  ('c0000000-0000-0000-0000-000000000001', 'PgtapUno', 'Fittizio', 'd0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002', 'PgtapDue', 'Fittizio', 'd0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000003', 'PgtapTre', 'Fittizio', 'd0000000-0000-0000-0000-000000000001');

insert into public.bambini_genitori (bambino_id, genitore_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004');

-- Q1: quota già registrata come corretta (bambino 1, anno 2026), nota riservata.
insert into public.quote_iscrizione
  (id, bambino_id, anno_inizio, stato, importo_atteso, importo_ricevuto, nota, registrata_da_nome, registrata_il)
values
  ('f0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 2026,
   'corretto', 112.00, 112.00, 'Nota riservata', 'pgTAP', '2026-10-05 10:00:00+00');

-- =========================================================================
-- Schema
-- =========================================================================
select has_table('public', 'quote_iscrizione', 'esiste la tabella delle quote di iscrizione');
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and table_name = 'quote_iscrizione'
      and column_name in ('bambino_id', 'anno_inizio', 'stato', 'importo_atteso', 'importo_ricevuto',
                          'nota_bonifico', 'nota', 'registrata_da', 'registrata_da_nome',
                          'registrata_il', 'created_at', 'updated_at')),
  12,
  'ha tutte le colonne previste dalla spec'
);
select is(
  (select format_type(a.atttypid, a.atttypmod) from pg_attribute a
    where a.attrelid = 'public.quote_iscrizione'::regclass and a.attname = 'importo_atteso'),
  'numeric(6,2)',
  'importo_atteso è numeric(6,2)'
);
select ok(
  (select a.attnotnull from pg_attribute a
    where a.attrelid = 'public.quote_iscrizione'::regclass and a.attname = 'bambino_id')
  and (select a.attnotnull from pg_attribute a
        where a.attrelid = 'public.quote_iscrizione'::regclass and a.attname = 'anno_inizio'),
  'bambino_id e anno_inizio sono obbligatori'
);
select ok(
  exists (select 1 from pg_constraint
           where conrelid = 'public.quote_iscrizione'::regclass and contype = 'u'
             and (select array_agg(a.attname::text order by a.attname)
                    from pg_attribute a
                   where a.attrelid = conrelid and a.attnum = any (conkey))
                 = array['anno_inizio', 'bambino_id']),
  'vincolo di unicità su (bambino_id, anno_inizio)'
);

-- =========================================================================
-- RLS e privilegi (ISC-22)
-- =========================================================================
select ok(
  (select relrowsecurity from pg_class where oid = 'public.quote_iscrizione'::regclass),
  'RLS attiva'
);
select is(
  (select array_agg(distinct cmd::text order by cmd::text) from pg_policies
    where schemaname = 'public' and tablename = 'quote_iscrizione'),
  array['INSERT', 'SELECT', 'UPDATE'],
  'le policy sono solo select, insert e update (nessuna delete, nessuna "all")'
);
select ok(
  not exists (select 1 from pg_policies
               where schemaname = 'public' and tablename = 'quote_iscrizione'
                 and 'anon' = any (roles)),
  'nessuna policy per anon'
);
select ok(
  has_table_privilege('authenticated', 'public.quote_iscrizione', 'select')
  and has_table_privilege('authenticated', 'public.quote_iscrizione', 'insert')
  and has_any_column_privilege('authenticated', 'public.quote_iscrizione', 'update')
  and not has_table_privilege('authenticated', 'public.quote_iscrizione', 'update'),
  'authenticated ha select, insert e update solo per colonna (non su tutta la tabella)'
);
select ok(
  not has_table_privilege('authenticated', 'public.quote_iscrizione', 'delete'),
  'authenticated non ha delete'
);
select ok(
  not has_table_privilege('anon', 'public.quote_iscrizione', 'select')
  and not has_table_privilege('anon', 'public.quote_iscrizione', 'insert')
  and not has_table_privilege('anon', 'public.quote_iscrizione', 'update')
  and not has_table_privilege('anon', 'public.quote_iscrizione', 'delete'),
  'anon non ha privilegi'
);
select ok(
  not has_table_privilege('service_role', 'public.quote_iscrizione', 'select')
  and not has_table_privilege('service_role', 'public.quote_iscrizione', 'insert')
  and not has_table_privilege('service_role', 'public.quote_iscrizione', 'update')
  and not has_table_privilege('service_role', 'public.quote_iscrizione', 'delete'),
  'service_role non ha privilegi'
);

-- =========================================================================
-- Non admin e anonimo: nessun dato, nessuna scrittura
-- =========================================================================
select is(pg_temp.quote_visibili_as('a0000000-0000-0000-0000-000000000002'), 0, 'maestra: non vede nessuna quota');
select is(pg_temp.quote_visibili_as('a0000000-0000-0000-0000-000000000003'), 0, 'assistente: non vede nessuna quota');
select is(pg_temp.quote_visibili_as('a0000000-0000-0000-0000-000000000004'), 0,
  'genitore (anche del bambino della quota): non vede nessuna quota');
select is(pg_temp.quote_visibili_as(null), 0, 'anonimo: non vede nessuna quota');

select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000002', 2026)$q$),
  '42501', 'maestra: non può inserire');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000003',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000002', 2026)$q$),
  '42501', 'assistente: non può inserire');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000001', 2027)$q$),
  '42501', 'genitore: non può inserire');
select is(pg_temp.write_as(null,
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000002', 2026)$q$),
  '42501', 'anonimo: non può inserire');

do $do$ begin perform pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
  $q$update public.quote_iscrizione set stato = 'in_attesa', importo_atteso = null, nota = 'manomessa'$q$); end $do$;
do $do$ begin perform pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
  $q$update public.quote_iscrizione set stato = 'in_attesa', importo_atteso = null, nota = 'manomessa'$q$); end $do$;
do $do$ begin perform pg_temp.write_as(null,
  $q$update public.quote_iscrizione set stato = 'in_attesa', importo_atteso = null, nota = 'manomessa'$q$); end $do$;
do $do$ begin perform pg_temp.write_as('a0000000-0000-0000-0000-000000000002', $q$delete from public.quote_iscrizione$q$); end $do$;
do $do$ begin perform pg_temp.write_as('a0000000-0000-0000-0000-000000000004', $q$delete from public.quote_iscrizione$q$); end $do$;
select is(
  (select array[stato, importo_atteso::text, nota] from public.quote_iscrizione
    where id = 'f0000000-0000-0000-0000-000000000001'),
  array['corretto', '112.00', 'Nota riservata'],
  'dopo i tentativi dei non admin (update e delete) la quota è invariata'
);
select is((select count(*)::int from public.quote_iscrizione), 1, 'dopo i tentativi dei non admin c''è ancora una sola quota');

-- =========================================================================
-- Admin: legge, inserisce, modifica; non cancella
-- =========================================================================
select is(pg_temp.quote_visibili_as('a0000000-0000-0000-0000-000000000001'), 1, 'admin: vede la quota');

select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (id, bambino_id, anno_inizio) values ('f0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 2026)$q$),
  'ok', 'admin: inserisce una quota');
select is(
  (select array[stato, coalesce(importo_atteso::text, 'null')] from public.quote_iscrizione
    where id = 'f0000000-0000-0000-0000-000000000002'),
  array['in_attesa', 'null'],
  'una quota nuova è "in_attesa", senza importo atteso'
);
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set stato = 'importo_diverso', importo_atteso = 112, importo_ricevuto = 100, nota_bonifico = 'Incompleto', registrata_il = now() where id = 'f0000000-0000-0000-0000-000000000002'$q$),
  'ok', 'admin: modifica una quota');
select is(
  (select stato from public.quote_iscrizione where id = 'f0000000-0000-0000-0000-000000000002'),
  'importo_diverso', 'la modifica dell''admin è stata scritta');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$delete from public.quote_iscrizione where id = 'f0000000-0000-0000-0000-000000000002'$q$),
  '42501', 'admin: non può cancellare una quota');
select is((select count(*)::int from public.quote_iscrizione), 2, 'dopo il tentativo di cancellazione le quote sono ancora due');

-- =========================================================================
-- Vincoli: unicità (ISC-21), stato, nota, importo
-- =========================================================================
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000001', 2026)$q$),
  '23505', 'una seconda quota per lo stesso bambino e anno è rifiutata (unicità)');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000001', 2027)$q$),
  'ok', 'lo stesso bambino può avere la quota di un altro anno');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000003', 2026)$q$),
  'ok', 'un altro bambino può avere la quota dello stesso anno');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set stato = 'pagato' where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '23514', 'uno stato fuori elenco è rifiutato');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  format($q$update public.quote_iscrizione set nota = %L where id = 'f0000000-0000-0000-0000-000000000001'$q$, repeat('x', 501))),
  '23514', 'una nota di 501 caratteri è rifiutata');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  format($q$update public.quote_iscrizione set nota = %L where id = 'f0000000-0000-0000-0000-000000000001'$q$, repeat('x', 500))),
  'ok', 'una nota di 500 caratteri è ammessa');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set importo_atteso = 10000 where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '22003', 'un importo atteso oltre 9999,99 è rifiutato');

-- Colonne escluse dall'UPDATE e nuovi vincoli (revisione sicurezza)
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set bambino_id = 'c0000000-0000-0000-0000-000000000002' where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '42501', 'admin: non può cambiare bambino_id (UPDATE solo su colonne)');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set anno_inizio = 2025 where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '42501', 'admin: non può cambiare anno_inizio (UPDATE solo su colonne)');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000002', 1999)$q$),
  '23514', 'un anno prima del 2000 è rifiutato');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$insert into public.quote_iscrizione (bambino_id, anno_inizio) values ('c0000000-0000-0000-0000-000000000002', 2101)$q$),
  '23514', 'un anno dopo il 2100 è rifiutato');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set importo_atteso = 0 where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '23514', 'un importo atteso pari a zero è rifiutato');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set importo_ricevuto = -1 where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '23514', 'un importo ricevuto negativo è rifiutato');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  format($q$update public.quote_iscrizione set nota_bonifico = %L where id = 'f0000000-0000-0000-0000-000000000001'$q$, repeat('x', 501))),
  '23514', 'una nota del bonifico di 501 caratteri è rifiutata');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  format($q$update public.quote_iscrizione set nota_bonifico = %L where id = 'f0000000-0000-0000-0000-000000000001'$q$, repeat('x', 500))),
  'ok', 'una nota del bonifico di 500 caratteri è ammessa');
select is(pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
  $q$update public.quote_iscrizione set importo_atteso = null where id = 'f0000000-0000-0000-0000-000000000001'$q$),
  '23514', 'una quota registrata senza importo atteso è rifiutata');

-- =========================================================================
-- Eliminando il bambino spariscono le sue quote
-- =========================================================================
delete from public.bambini where id = 'c0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.quote_iscrizione where bambino_id = 'c0000000-0000-0000-0000-000000000001'),
  0, 'eliminando il bambino spariscono le sue quote (on delete cascade)');

select * from finish();

rollback;
