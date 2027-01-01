-- Girasole — test pgTAP sull'anno scolastico (issue #464;
-- specs/65 - anno-scolastico.md, ANN-01..ANN-05 e "Regole").
--
-- Comportamento da implementare (migration della issue #464):
--   * anni_scolastici: stato ('in_preparazione' | 'attivo' | 'concluso',
--     default 'in_preparazione'), data_inizio, data_fine (dopo l'inizio),
--     tutte NOT NULL; nome unico "AAAA/AAAA" con anni consecutivi;
--   * un solo anno 'attivo', al massimo uno 'in_preparazione'; un anno in
--     preparazione segue quello attivo;
--   * dati iniziali: '2026/2027' attivo, con tutte le sezioni;
--   * sezioni.anno_scolastico_id: obbligatorio (se manca, l'anno attivo), non
--     modificabile, un anno con sezioni non si elimina;
--   * l'admin crea ed elimina solo anni in preparazione, non li modifica, e
--     non tocca le sezioni di un anno concluso. Maestra: sola lettura.
--     Genitore e anonimo: niente.
--
-- Lo stato del database prima dell'aggiornamento (adozione dei dati esistenti,
-- arresto con anni imprevisti) non si può provare qui: la migration è già
-- applicata quando il test parte.
--
-- Tutto dentro una transazione chiusa da `rollback`. Dati fittizi. Si esegue
-- con `supabase test db`. Mai sulla produzione. Stessi helper di
-- sezioni_tipo.test.sql.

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

select no_plan();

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

-- Numero di anni visibili a p_uid (un "permission denied" conta come zero).
create function pg_temp.anni_visibili_as(p_uid uuid) returns integer
language plpgsql as $$
declare
  v_prev text := current_user;
  v_n integer;
begin
  perform pg_temp.impersona(p_uid);
  begin
    select count(*)::integer into v_n from public.anni_scolastici;
  exception when insufficient_privilege then
    v_n := 0;
  end;
  perform set_config('role', v_prev, true);
  return v_n;
end;
$$;

-- Vero se lo statement è rifiutato dal database, con qualunque meccanismo
-- (check, trigger, vincolo). Uno statement sbagliato perché manca una colonna
-- o una tabella NON conta come rifiuto. Lo statement riuscito resta: per
-- questo si usa solo dove ci si aspetta un errore.
create function pg_temp.rifiutato(p_sql text) returns boolean
language plpgsql as $$
begin
  execute p_sql;
  return false;
exception
  when undefined_column or undefined_table or syntax_error then
    raise;
  when others then
    return true;
end;
$$;

-- Fixture ------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'pgtap.admin@example.test', '{"ruolo":"admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'pgtap.maestra@example.test', '{"ruolo":"maestra"}'),
  ('a0000000-0000-0000-0000-000000000004', 'pgtap.genitore@example.test', '{"ruolo":"genitore"}');

-- =========================================================================
-- Struttura
-- =========================================================================
select has_column('public', 'anni_scolastici', 'stato', 'anni_scolastici ha la colonna stato');
select col_type_is('public', 'anni_scolastici', 'stato', 'text', 'stato è testo');
select col_not_null('public', 'anni_scolastici', 'stato', 'stato è obbligatorio');
select col_has_default('public', 'anni_scolastici', 'stato', 'stato ha un default');
select col_type_is('public', 'anni_scolastici', 'data_inizio', 'date', 'data_inizio è una data');
select col_not_null('public', 'anni_scolastici', 'data_inizio', 'data_inizio è obbligatoria');
select col_type_is('public', 'anni_scolastici', 'data_fine', 'date', 'data_fine è una data');
select col_not_null('public', 'anni_scolastici', 'data_fine', 'data_fine è obbligatoria');
select col_is_unique('public', 'anni_scolastici', 'nome', 'il nome di un anno è unico');
select col_not_null('public', 'sezioni', 'anno_scolastico_id', 'ANN-05: una sezione ha sempre un anno');
select is(
  (select confdeltype::text from pg_constraint
    where conrelid = 'public.sezioni'::regclass
      and confrelid = 'public.anni_scolastici'::regclass
      and contype = 'f'),
  'r',
  'la FK sezioni -> anni_scolastici è on delete restrict'
);

-- =========================================================================
-- Dati iniziali (ANN-01)
-- =========================================================================
select results_eq(
  $q$select nome, data_inizio, data_fine from public.anni_scolastici where stato = 'attivo'$q$,
  $q$values ('2026/2027'::text, '2026-09-01'::date, '2027-06-30'::date)$q$,
  'ANN-01: l''anno attivo è il 2026/2027, dal 01/09/2026 al 30/06/2027'
);
select is(
  (select count(*)::int from public.sezioni s
     left join public.anni_scolastici a on a.id = s.anno_scolastico_id
    where a.nome is distinct from '2026/2027'),
  0,
  'ANN-01: tutte le sezioni esistenti sono del 2026/2027'
);

-- Per le prove che seguono serve che non ci sia un anno in preparazione
-- (dentro la transazione: il rollback rimette tutto a posto).
delete from public.sezioni where anno_scolastico_id in
  (select id from public.anni_scolastici where stato = 'in_preparazione');
delete from public.anni_scolastici where stato = 'in_preparazione';

-- =========================================================================
-- Nome e date (ANN-03)
-- =========================================================================
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001', 'concluso', '2001-09-01', '2002-06-30')$q$,
  '23514', null, 'il nome è "AAAA/AAAA": "2001" è rifiutato'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001-2002', 'concluso', '2001-09-01', '2002-06-30')$q$,
  '23514', null, 'il nome è "AAAA/AAAA": "2001-2002" è rifiutato'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001/2003', 'concluso', '2001-09-01', '2002-06-30')$q$,
  '23514', null, 'i due anni del nome sono consecutivi'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001/2002', 'altro', '2001-09-01', '2002-06-30')$q$,
  '23514', null, 'uno stato sconosciuto è rifiutato'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001/2002', 'concluso', '2002-06-30', '2001-09-01')$q$,
  '23514', null, 'la fine prima dell''inizio è rifiutata'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2001/2002', 'concluso', '2001-09-01', '2001-09-01')$q$,
  '23514', null, 'la fine uguale all''inizio è rifiutata'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_fine) values ('2001/2002', 'concluso', '2002-06-30')$q$,
  '23502', null, 'senza data di inizio è rifiutato'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio) values ('2001/2002', 'concluso', '2001-09-01')$q$,
  '23502', null, 'senza data di fine è rifiutato'
);
select throws_ok(
  $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2026/2027', 'concluso', '2026-09-01', '2027-06-30')$q$,
  '23505', null, 'ANN-03: un anno già esistente è rifiutato'
);

-- =========================================================================
-- L'anno in preparazione segue quello attivo (ANN-03)
-- =========================================================================
select ok(
  pg_temp.rifiutato($q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2028/2029', '2028-09-01', '2029-06-30')$q$),
  'ANN-03: un anno che salta il successivo è rifiutato'
);
select ok(
  pg_temp.rifiutato($q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2025/2026', '2027-09-01', '2028-06-30')$q$),
  'ANN-03: un anno precedente a quello attivo non può essere in preparazione'
);
select ok(
  pg_temp.rifiutato($q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2027/2028', '2027-06-30', '2028-06-30')$q$),
  'l''anno successivo inizia dopo la fine di quello attivo, non lo stesso giorno'
);

-- =========================================================================
-- Un solo attivo, al massimo uno in preparazione
-- =========================================================================
select lives_ok(
  $q$insert into public.anni_scolastici (id, nome, data_inizio, data_fine) values ('e0000000-0000-0000-0000-000000000027', '2027/2028', '2027-09-01', '2028-06-30')$q$,
  'ANN-02: si crea l''anno che segue quello attivo'
);
select is(
  (select stato from public.anni_scolastici where nome = '2027/2028'),
  'in_preparazione', 'un anno nuovo nasce in preparazione'
);
select is(
  (select count(*)::int from public.sezioni where anno_scolastico_id = 'e0000000-0000-0000-0000-000000000027'),
  0, 'ANN-02: l''anno nuovo nasce senza classi'
);

insert into public.anni_scolastici (id, nome, stato, data_inizio, data_fine) values
  ('e0000000-0000-0000-0000-000000000001', '2001/2002', 'concluso', '2001-09-01', '2002-06-30');

select throws_ok(
  $q$update public.anni_scolastici set stato = 'attivo' where id = 'e0000000-0000-0000-0000-000000000001'$q$,
  '23505', null, 'il database non ammette due anni attivi'
);
select throws_ok(
  $q$update public.anni_scolastici set stato = 'in_preparazione' where id = 'e0000000-0000-0000-0000-000000000001'$q$,
  '23505', null, 'ANN-03: il database non ammette due anni in preparazione'
);

-- =========================================================================
-- Sezioni e anno (ANN-05)
-- =========================================================================
insert into public.sezioni (id, nome) values
  ('b0000000-0000-0000-0000-000000000001', 'Sezione pgTAP anno');
select is(
  (select a.nome from public.sezioni s join public.anni_scolastici a on a.id = s.anno_scolastico_id
    where s.id = 'b0000000-0000-0000-0000-000000000001'),
  '2026/2027', 'senza anno, la sezione finisce nell''anno attivo'
);
select lives_ok(
  $q$insert into public.sezioni (id, nome, anno_scolastico_id) values ('b0000000-0000-0000-0000-000000000002', 'Sezione pgTAP anno', 'e0000000-0000-0000-0000-000000000027')$q$,
  'ANN-05: lo stesso nome può esistere in anni diversi'
);
select ok(
  pg_temp.rifiutato($q$update public.sezioni set anno_scolastico_id = 'e0000000-0000-0000-0000-000000000027' where id = 'b0000000-0000-0000-0000-000000000001'$q$),
  'ANN-05: l''anno di una sezione non si cambia'
);
select ok(
  pg_temp.rifiutato($q$update public.sezioni set anno_scolastico_id = null where id = 'b0000000-0000-0000-0000-000000000001'$q$),
  'ANN-05: l''anno di una sezione non si toglie'
);
select lives_ok(
  $q$update public.sezioni set nome = 'Sezione pgTAP rinominata' where id = 'b0000000-0000-0000-0000-000000000001'$q$,
  'gli altri dati della sezione si modificano come prima'
);
select throws_ok(
  $q$insert into public.sezioni (nome, anno_scolastico_id) values ('Sezione pgTAP anno inesistente', 'e0000000-0000-0000-0000-0000000000ff')$q$,
  '23503', null, 'un anno inesistente è rifiutato'
);
select ok(
  pg_temp.rifiutato($q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  'un anno con sezioni non si può eliminare'
);

insert into public.sezioni (id, nome, anno_scolastico_id) values
  ('b0000000-0000-0000-0000-000000000003', 'Sezione pgTAP conclusa', 'e0000000-0000-0000-0000-000000000001');

-- =========================================================================
-- Accessi: lettura
-- =========================================================================
select ok(
  pg_temp.anni_visibili_as('a0000000-0000-0000-0000-000000000001') >= 3,
  'admin: vede tutti gli anni'
);
select ok(
  pg_temp.anni_visibili_as('a0000000-0000-0000-0000-000000000002') >= 3,
  'maestra: legge gli anni, come prima'
);
select is(
  pg_temp.anni_visibili_as('a0000000-0000-0000-0000-000000000004'), 0,
  'genitore: non vede gli anni'
);
select is(pg_temp.anni_visibili_as(null), 0, 'anonimo: non vede gli anni');

-- =========================================================================
-- Accessi: anni (scrittura)
-- =========================================================================
select ok(
  has_table_privilege('authenticated', 'public.anni_scolastici', 'SELECT')
  and has_table_privilege('authenticated', 'public.anni_scolastici', 'INSERT')
  and has_table_privilege('authenticated', 'public.anni_scolastici', 'DELETE'),
  'GRANT: authenticated legge, crea ed elimina (sotto RLS)'
);
select ok(
  not has_any_column_privilege('authenticated', 'public.anni_scolastici', 'UPDATE'),
  'GRANT: nessun UPDATE diretto sugli anni per authenticated'
);

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$update public.anni_scolastici set stato = 'concluso' where nome = '2026/2027'$q$),
  '42501', 'admin: non può modificare un anno (il passaggio avrà la sua funzione)'
);
select is(
  (select stato from public.anni_scolastici where nome = '2026/2027'),
  'attivo', 'il 2026/2027 è ancora attivo'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2002/2003', 'concluso', '2002-09-01', '2003-06-30')$q$),
  '42501', 'admin: non può creare un anno concluso'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.anni_scolastici (nome, stato, data_inizio, data_fine) values ('2002/2003', 'attivo', '2002-09-01', '2003-06-30')$q$),
  '42501', 'admin: non può creare un anno attivo'
);

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  '23503', 'admin: non elimina l''anno in preparazione finché ha classi'
);

-- Admin: elimina solo l'anno in preparazione.
delete from public.sezioni where id in
  ('b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003');
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000001'$q$),
  'ok', 'admin: la DELETE di un anno concluso non tocca righe'
);
select is(
  (select count(*)::int from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000001'),
  1, 'admin: un anno concluso non si elimina'
);

-- Maestra e genitore non scrivono.
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  'ok', 'maestra: la DELETE non tocca righe'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  'ok', 'genitore: la DELETE non tocca righe'
);
select is(
  pg_temp.write_as(null,
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  '42501', 'anonimo: DELETE negata'
);
select is(
  (select count(*)::int from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'),
  1, 'maestra, genitore e anonimo non eliminano l''anno in preparazione'
);

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$delete from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'$q$),
  'ok', 'admin: elimina l''anno in preparazione senza classi'
);
select is(
  (select count(*)::int from public.anni_scolastici where id = 'e0000000-0000-0000-0000-000000000027'),
  0, 'l''anno in preparazione è stato eliminato'
);

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
    $q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2027/2028', '2027-09-01', '2028-06-30')$q$),
  '42501', 'maestra: non crea anni'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
    $q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2027/2028', '2027-09-01', '2028-06-30')$q$),
  '42501', 'genitore: non crea anni'
);
select is(
  pg_temp.write_as(null,
    $q$insert into public.anni_scolastici (nome, data_inizio, data_fine) values ('2027/2028', '2027-09-01', '2028-06-30')$q$),
  '42501', 'anonimo: non crea anni'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.anni_scolastici (id, nome, data_inizio, data_fine) values ('e0000000-0000-0000-0000-000000000028', '2027/2028', '2027-09-01', '2028-06-30')$q$),
  'ok', 'ANN-02: admin crea l''anno in preparazione'
);

-- =========================================================================
-- Accessi: sezioni e anni (ANN-04, un anno concluso è in sola lettura)
-- =========================================================================
insert into public.sezioni (id, nome, anno_scolastico_id) values
  ('b0000000-0000-0000-0000-000000000004', 'Sezione pgTAP conclusa', 'e0000000-0000-0000-0000-000000000001');

select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.sezioni (nome, anno_scolastico_id) values ('Sezione pgTAP admin preparazione', 'e0000000-0000-0000-0000-000000000028')$q$),
  'ok', 'admin: crea una sezione nell''anno in preparazione'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.sezioni (nome) values ('Sezione pgTAP admin attivo')$q$),
  'ok', 'admin: crea una sezione nell''anno attivo'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$insert into public.sezioni (nome, anno_scolastico_id) values ('Sezione pgTAP admin conclusa', 'e0000000-0000-0000-0000-000000000001')$q$),
  '42501', 'admin: non aggiunge sezioni a un anno concluso'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$update public.sezioni set nome = 'Modificata', attiva = false where id = 'b0000000-0000-0000-0000-000000000004'$q$),
  'ok', 'admin: l''UPDATE di una sezione di un anno concluso non tocca righe'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000001',
    $q$delete from public.sezioni where id = 'b0000000-0000-0000-0000-000000000004'$q$),
  'ok', 'admin: la DELETE di una sezione di un anno concluso non tocca righe'
);
select results_eq(
  $q$select nome, attiva from public.sezioni where id = 'b0000000-0000-0000-0000-000000000004'$q$,
  $q$values ('Sezione pgTAP conclusa'::text, true)$q$,
  'admin: non modifica né elimina le sezioni di un anno concluso'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000002',
    $q$insert into public.sezioni (nome) values ('Sezione pgTAP maestra')$q$),
  '42501', 'maestra: non crea sezioni'
);
select is(
  pg_temp.write_as('a0000000-0000-0000-0000-000000000004',
    $q$insert into public.sezioni (nome) values ('Sezione pgTAP genitore')$q$),
  '42501', 'genitore: non crea sezioni'
);
select is(
  pg_temp.write_as(null,
    $q$insert into public.sezioni (nome) values ('Sezione pgTAP anonimo')$q$),
  '42501', 'anonimo: non crea sezioni'
);

select * from finish();

rollback;
