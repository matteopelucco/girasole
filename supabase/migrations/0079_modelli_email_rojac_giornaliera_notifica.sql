-- Girasole — modelli della mail giornaliera a Rojac e della notifica
-- all'asilo (specs/61, issue #456). Applicazione: in test con
-- `supabase db push --remote=<ref-test>`; in produzione solo Matteo, a
-- mano, con `--remote=<ref>` esplicito (mai SQL Editor, mai automazioni).
-- Non incollare questo file nel SQL Editor.
--
-- Due tabelle a riga singola (stesso schema di impostazioni_email_rojac,
-- migration 0060): chiave primaria booleana forzata a "true", seed coi
-- testi di default, modificabili dall'admin. Leggibili e modificabili solo
-- dall'admin: nessun accesso per maestra, assistente, genitore e anonimo;
-- nessun INSERT né DELETE (la riga esiste già, si fa sempre UPDATE).
--
-- La maestra compone l'anteprima della mail giornaliera ma non legge la
-- tabella: chiama la funzione `modello_email_rojac_giornaliero()`
-- (`security definer`, stesso schema delle migration 0056/0057), che
-- verifica il ruolo dentro (solo admin e maestra, gli altri ricevono
-- SQLSTATE 42501, mai un risultato vuoto) e restituisce soltanto oggetto e
-- corpo. La notifica all'asilo non ha funzione: la compone il server.

-- ---------------------------------------------------------------------
-- Modello della mail giornaliera a Rojac
-- ---------------------------------------------------------------------
create table public.impostazioni_email_rojac_giornaliera (
  id boolean primary key default true check (id),
  oggetto text not null default 'Pasti del {{data}} — Asilo Sartorio',
  corpo text not null default 'Buongiorno,

di seguito i pasti per oggi, {{data}}, per l''Asilo Sartorio.

{{elenco_bambini}}

- Pasti bambini: {{pasti_bambini}}
- Pasti insegnanti: {{pasti_insegnanti}}

Totale pasti: {{totale_pasti}}

Comunicato da {{comunicato_da}}.
Per qualsiasi urgenza potete rispondere a questa mail.

Grazie e cordiali saluti.

Asilo Sartorio',
  updated_at timestamptz not null default now()
);

insert into public.impostazioni_email_rojac_giornaliera (id) values (true);

alter table public.impostazioni_email_rojac_giornaliera enable row level security;

create policy "impostazioni_email_rojac_giornaliera_admin_select" on public.impostazioni_email_rojac_giornaliera
  for select using (public.ruolo_corrente() = 'admin');

create policy "impostazioni_email_rojac_giornaliera_admin_update" on public.impostazioni_email_rojac_giornaliera
  for update using (public.ruolo_corrente() = 'admin')
  with check (public.ruolo_corrente() = 'admin');

revoke all on public.impostazioni_email_rojac_giornaliera from public, anon, authenticated;
grant select, update on public.impostazioni_email_rojac_giornaliera to authenticated;

-- ---------------------------------------------------------------------
-- Modello della notifica all'asilo
-- ---------------------------------------------------------------------
create table public.impostazioni_email_rojac_notifica (
  id boolean primary key default true check (id),
  oggetto text not null default 'Pasti comunicati a Rojac — {{data}}',
  corpo text not null default '{{comunicato_da}} ha comunicato a Rojac {{numero_pasti}} pasti per il {{data}}.

Mail a Rojac: {{esito_mail_rojac}}',
  updated_at timestamptz not null default now()
);

insert into public.impostazioni_email_rojac_notifica (id) values (true);

alter table public.impostazioni_email_rojac_notifica enable row level security;

create policy "impostazioni_email_rojac_notifica_admin_select" on public.impostazioni_email_rojac_notifica
  for select using (public.ruolo_corrente() = 'admin');

create policy "impostazioni_email_rojac_notifica_admin_update" on public.impostazioni_email_rojac_notifica
  for update using (public.ruolo_corrente() = 'admin')
  with check (public.ruolo_corrente() = 'admin');

revoke all on public.impostazioni_email_rojac_notifica from public, anon, authenticated;
grant select, update on public.impostazioni_email_rojac_notifica to authenticated;

-- ---------------------------------------------------------------------
-- Lettura del modello giornaliero per la maestra (solo oggetto e corpo)
-- ---------------------------------------------------------------------
create or replace function public.modello_email_rojac_giornaliero()
returns table (oggetto text, corpo text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ruolo public.ruolo_utente := public.ruolo_corrente();
begin
  if v_ruolo is null or v_ruolo not in ('admin', 'maestra') then
    raise exception 'Accesso negato al modello della mail giornaliera a Rojac.' using errcode = '42501';
  end if;

  return query
    select m.oggetto, m.corpo
    from public.impostazioni_email_rojac_giornaliera m
    where m.id;
end;
$$;

revoke all on function public.modello_email_rojac_giornaliero() from public, anon;
grant execute on function public.modello_email_rojac_giornaliero() to authenticated;
