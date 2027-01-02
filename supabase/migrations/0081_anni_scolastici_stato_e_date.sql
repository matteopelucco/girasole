-- Girasole — anni scolastici con stato e date, sezioni legate a un anno
-- (specs/65 - anno-scolastico.md, ANN-01..05, issue #464). Applicazione: in
-- test con `supabase db push --remote=<ref-test>`; in produzione solo Matteo,
-- a mano, con `--remote=<ref>` esplicito (mai SQL Editor, mai automazioni).
-- Non incollare questo file nel SQL Editor.
--
-- Ordine di rilascio: applicarla in produzione subito dopo il merge (--dry-run
-- prima): senza le colonne nuove "Sezioni e bambini" non funziona.
--
-- La migration si ferma, senza cambiare nulla, se trova anni o sezioni che non
-- sa attribuire con certezza: ammessi solo il "2026/2027" e un "2027/2028"
-- senza sezioni. Il controllo è il primo passo, prima di ogni modifica.

-- ---------------------------------------------------------------------
-- 0) Controllo dei dati esistenti
-- ---------------------------------------------------------------------
do $$
declare
  v_altri_anni text;
  v_sezioni text;
begin
  select string_agg('"' || a.nome || '"', ', ' order by a.nome) into v_altri_anni
    from public.anni_scolastici a
   where a.nome not in ('2026/2027', '2027/2028');

  select string_agg('"' || s.nome || '" (' || a.nome || ')', ', ' order by a.nome, s.nome) into v_sezioni
    from public.sezioni s
    join public.anni_scolastici a on a.id = s.anno_scolastico_id
   where a.nome <> '2026/2027';

  if v_sezioni is not null then
    raise exception 'Aggiornamento fermato, nulla è stato cambiato: queste sezioni sono legate a un anno diverso dal 2026/2027: %. Vanno sistemate a mano prima di riprovare.', v_sezioni;
  end if;
  if v_altri_anni is not null then
    raise exception 'Aggiornamento fermato, nulla è stato cambiato: ci sono anni scolastici diversi da 2026/2027 e 2027/2028: %. Vanno eliminati o rinominati a mano prima di riprovare.', v_altri_anni;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1) Nuove colonne (le date diventano obbligatorie dopo averle riempite)
-- ---------------------------------------------------------------------
alter table public.anni_scolastici
  add column stato text not null default 'in_preparazione',
  add column data_inizio date,
  add column data_fine date;

-- ---------------------------------------------------------------------
-- 2) Dati iniziali (ANN-01). Vale anche su un database vuoto.
-- ---------------------------------------------------------------------
insert into public.anni_scolastici (nome, stato, data_inizio, data_fine)
values ('2026/2027', 'attivo', date '2026-09-01', date '2027-06-30')
on conflict (nome) do update
  set stato = excluded.stato, data_inizio = excluded.data_inizio, data_fine = excluded.data_fine;

update public.anni_scolastici
   set data_inizio = date '2027-09-01', data_fine = date '2028-06-30'
 where nome = '2027/2028';

update public.sezioni
   set anno_scolastico_id = (select id from public.anni_scolastici where nome = '2026/2027')
 where anno_scolastico_id is null;

-- ---------------------------------------------------------------------
-- 3) Vincoli
-- ---------------------------------------------------------------------
alter table public.anni_scolastici
  alter column data_inizio set not null,
  alter column data_fine set not null,
  add constraint anni_scolastici_stato_check
    check (stato in ('in_preparazione', 'attivo', 'concluso')),
  -- "AAAA/AAAA" con anni consecutivi. Il `case` evita la conversione a numero
  -- di un testo che non è un anno.
  add constraint anni_scolastici_nome_check
    check (
      case when nome ~ '^[0-9]{4}/[0-9]{4}$'
        then right(nome, 4)::int = left(nome, 4)::int + 1
        else false
      end
    ),
  add constraint anni_scolastici_date_check check (data_fine > data_inizio);

create unique index anni_scolastici_un_solo_attivo
  on public.anni_scolastici (stato) where stato = 'attivo';
create unique index anni_scolastici_un_solo_in_preparazione
  on public.anni_scolastici (stato) where stato = 'in_preparazione';

-- Una sezione ha sempre un anno, e un anno con sezioni non si elimina.
alter table public.sezioni
  alter column anno_scolastico_id set not null,
  drop constraint sezioni_anno_scolastico_id_fkey,
  add constraint sezioni_anno_scolastico_id_fkey
    foreign key (anno_scolastico_id) references public.anni_scolastici(id) on delete restrict;

-- ---------------------------------------------------------------------
-- 4) Regole che un vincolo non sa esprimere
-- ---------------------------------------------------------------------
-- Tutte `security invoker`: leggono con i permessi di chi scrive. Chi non vede
-- gli anni (assistente, genitore) non può comunque scrivere: lo ferma la RLS.

-- L'anno in preparazione segue quello attivo (solo all'inserimento).
create function public.controlla_anno_in_preparazione()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nome text;
  v_fine date;
begin
  select nome, data_fine into v_nome, v_fine
    from public.anni_scolastici where stato = 'attivo';
  if not found then
    return new;
  end if;
  -- Un nome scritto male lo rifiuta il vincolo sul nome.
  if new.nome ~ '^[0-9]{4}/[0-9]{4}$' then
    if left(new.nome, 4)::int <> left(v_nome, 4)::int + 1 then
      raise exception 'L''anno in preparazione deve essere quello che segue l''anno attivo (%).', v_nome
        using errcode = '23514';
    end if;
  end if;
  if new.data_inizio <= v_fine then
    raise exception 'La data di inizio deve essere successiva alla fine dell''anno attivo.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger anni_scolastici_in_preparazione
  before insert on public.anni_scolastici
  for each row when (new.stato = 'in_preparazione')
  execute function public.controlla_anno_in_preparazione();

-- Una sezione creata senza anno finisce nell'anno attivo.
create function public.assegna_anno_attivo_a_sezione()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select id into new.anno_scolastico_id
    from public.anni_scolastici where stato = 'attivo';
  return new;
end;
$$;

create trigger sezioni_anno_predefinito
  before insert on public.sezioni
  for each row when (new.anno_scolastico_id is null)
  execute function public.assegna_anno_attivo_a_sezione();

-- L'anno di una sezione non si cambia (ANN-05).
create function public.blocca_cambio_anno_sezione()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'L''anno scolastico di una sezione non si può cambiare.' using errcode = '23514';
end;
$$;

create trigger sezioni_anno_non_modificabile
  before update of anno_scolastico_id on public.sezioni
  for each row when (old.anno_scolastico_id is distinct from new.anno_scolastico_id)
  execute function public.blocca_cambio_anno_sezione();

-- ---------------------------------------------------------------------
-- 5) Accessi
-- ---------------------------------------------------------------------
-- Anni: lettura invariata (admin e maestra, "anni_scolastici_select_staff");
-- l'admin crea ed elimina solo anni in preparazione; nessun UPDATE diretto
-- (il passaggio d'anno avrà la sua funzione).
drop policy "anni_scolastici_admin_write" on public.anni_scolastici;

create policy "anni_scolastici_admin_insert" on public.anni_scolastici
  for insert to authenticated
  with check (public.ruolo_corrente() = 'admin' and stato = 'in_preparazione');

create policy "anni_scolastici_admin_delete" on public.anni_scolastici
  for delete to authenticated
  using (public.ruolo_corrente() = 'admin' and stato = 'in_preparazione');

revoke all on public.anni_scolastici from public, anon, authenticated;
grant select, insert, delete on public.anni_scolastici to authenticated;

-- Sezioni: le policy esistenti restano; queste sono restrittive (si sommano in
-- AND) e chiudono in scrittura gli anni conclusi.
create policy "sezioni_anno_concluso_insert" on public.sezioni
  as restrictive for insert
  with check (not exists (
    select 1 from public.anni_scolastici a
     where a.id = sezioni.anno_scolastico_id and a.stato = 'concluso'
  ));

create policy "sezioni_anno_concluso_update" on public.sezioni
  as restrictive for update
  using (not exists (
    select 1 from public.anni_scolastici a
     where a.id = sezioni.anno_scolastico_id and a.stato = 'concluso'
  ));

create policy "sezioni_anno_concluso_delete" on public.sezioni
  as restrictive for delete
  using (not exists (
    select 1 from public.anni_scolastici a
     where a.id = sezioni.anno_scolastico_id and a.stato = 'concluso'
  ));
